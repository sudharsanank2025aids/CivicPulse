const Complaint = require('../models/Complaint')
const { refreshSlaStatuses } = require('../services/slaMonitor')

const getSlaDashboard = async (req, res, next) => {
  try {
    await refreshSlaStatuses()
    const now = new Date()
    const [counts, active, byDepartment, byOfficer] = await Promise.all([
      Complaint.aggregate([
        {
          $group: {
            _id: '$slaStatus',
            count: { $sum: 1 },
          },
        },
      ]),
      Complaint.find({
        slaStatus: { $in: ['active', 'approaching', 'overdue'] },
      })
        .select('complaintId title status priority department assignedOfficer resolutionDeadline slaStatus')
        .populate('assignedOfficer', 'name')
        .sort({ resolutionDeadline: 1 })
        .limit(50)
        .lean(),
      Complaint.aggregate([
        { $match: { slaStatus: { $in: ['met', 'breached'] } } },
        {
          $group: {
            _id: { $ifNull: ['$department', 'Unassigned'] },
            completed: { $sum: 1 },
            withinSla: { $sum: { $cond: [{ $eq: ['$slaStatus', 'met'] }, 1, 0] } },
            breached: { $sum: { $cond: [{ $eq: ['$slaStatus', 'breached'] }, 1, 0] } },
          },
        },
        { $sort: { completed: -1, _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: { slaStatus: { $in: ['met', 'breached'] }, assignedOfficer: { $ne: null } } },
        {
          $group: {
            _id: '$assignedOfficer',
            completed: { $sum: 1 },
            withinSla: { $sum: { $cond: [{ $eq: ['$slaStatus', 'met'] }, 1, 0] } },
            breached: { $sum: { $cond: [{ $eq: ['$slaStatus', 'breached'] }, 1, 0] } },
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'officer',
          },
        },
        { $unwind: { path: '$officer', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            officer: { $ifNull: ['$officer.name', 'Unknown officer'] },
            completed: 1,
            withinSla: 1,
            breached: 1,
          },
        },
        { $sort: { completed: -1, officer: 1 } },
      ]),
    ])
    const byStatus = Object.fromEntries(counts.map(({ _id, count }) => [_id, count]))
    return res.status(200).json({
      generatedAt: now,
      stats: {
        active: byStatus.active || 0,
        approaching: byStatus.approaching || 0,
        overdue: byStatus.overdue || 0,
        resolvedWithinSla: byStatus.met || 0,
        breached: byStatus.breached || 0,
      },
      activeComplaints: active.map((complaint) => ({
        ...complaint,
        timeRemainingMs: complaint.resolutionDeadline
          ? new Date(complaint.resolutionDeadline).getTime() - now.getTime()
          : null,
      })),
      byDepartment,
      byOfficer,
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = { getSlaDashboard }
