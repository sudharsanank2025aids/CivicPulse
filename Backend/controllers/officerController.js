const Complaint = require('../models/Complaint')
const { COMPLAINT_STATUSES, OFFICER_STATUS_TRANSITIONS } = require('../config/complaintStatuses')
const {
  getComplaintIdentifierFilter,
  getComplaintPage,
} = require('../services/complaintQueries')
const { emitComplaintEvent } = require('../services/realtime')
const { notifyComplaintStatus } = require('../services/notifications')
const { getInitialSlaStatus, getResolutionDeadline } = require('../config/slaPolicy')

const getOfficerDashboard = async (req, res, next) => {
  try {
    const filter = { assignedOfficer: req.user._id }
    const [groups, recent] = await Promise.all([
      Complaint.aggregate([
        { $match: { assignedOfficer: req.user._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.find(filter)
        .select('complaintId title category status priority area city updatedAt')
        .sort({ updatedAt: -1 })
        .limit(8)
        .lean(),
    ])
    const byStatus = Object.fromEntries(COMPLAINT_STATUSES.map((status) => [status, 0]))
    for (const group of groups) byStatus[group._id] = group.count

    return res.status(200).json({
      stats: {
        total: Object.values(byStatus).reduce((sum, count) => sum + count, 0),
        pending: byStatus.Assigned + byStatus.Reopened,
        inProgress: byStatus['In Progress'],
        awaitingVerification: byStatus['Awaiting Verification'],
        disputed: byStatus['Resolution Disputed'],
        resolved: byStatus.Resolved,
        byStatus,
      },
      recent,
    })
  } catch (error) {
    return next(error)
  }
}

const listAssignedComplaints = async (req, res, next) => {
  try {
    const result = await getComplaintPage(req.validatedQuery, {
      assignedOfficer: req.user._id,
    })
    return res.status(200).json(result)
  } catch (error) {
    return next(error)
  }
}

const updateAssignedComplaintStatus = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) return res.status(400).json({ message: 'Invalid complaint ID.' })

    const complaint = await Complaint.findOne(filter).select(
      '_id complaintId status category priority submittedAt createdAt resolutionDeadline slaStatus aiAnalysis.severity',
    )
    if (!complaint) return res.status(404).json({ message: 'Complaint not found.' })

    const nextStatus =
      req.body.status === 'Resolved' ? 'Awaiting Verification' : req.body.status
    if (!(OFFICER_STATUS_TRANSITIONS[complaint.status] || []).includes(nextStatus)) {
      return res.status(409).json({
        message: `A complaint cannot move from ${complaint.status} to ${nextStatus}.`,
      })
    }

    const now = new Date()
    const resolutionDeadline =
      complaint.resolutionDeadline ||
      getResolutionDeadline({
        category: complaint.category,
        priority: complaint.priority,
        severity: complaint.aiAnalysis?.severity || complaint.priority,
        submittedAt: complaint.submittedAt || complaint.createdAt,
      })
    const isResolutionSubmission = nextStatus === 'Awaiting Verification'
    const updatedComplaint = await Complaint.findOneAndUpdate(
      {
        _id: complaint._id,
        assignedOfficer: req.user._id,
        status: complaint.status,
      },
      {
        $set: {
          status: nextStatus,
          resolutionDeadline,
          ...(isResolutionSubmission
            ? {
                resolutionSubmittedAt: now,
                slaStatus:
                  resolutionDeadline <= now
                    ? 'breached'
                    : 'met',
                verificationDecision: 'pending',
                verificationSubmittedAt: null,
                verifiedAt: null,
                verifiedBy: null,
                verificationNotes: '',
              }
            : {}),
        },
        $push: {
          timeline: {
            action: isResolutionSubmission ? 'resolution_submitted' : 'status_changed',
            previousStatus: complaint.status,
            newStatus: nextStatus,
            updatedBy: req.user._id,
            notes: req.body.notes,
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
      .populate('citizen', 'name email')
      .populate('assignedOfficer', 'name email role')
      .populate('timeline.updatedBy', 'name role')
      .populate('timeline.assignedOfficer', 'name role')

    if (!updatedComplaint) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }
    await notifyComplaintStatus(updatedComplaint, req.user._id)
    emitComplaintEvent('complaint:updated', updatedComplaint)
    return res.status(200).json({
      message: 'Complaint status updated successfully.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

const addProgressNote = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) return res.status(400).json({ message: 'Invalid complaint ID.' })

    const currentComplaint = await Complaint.findOne(filter).select('_id status')
    if (!currentComplaint) return res.status(404).json({ message: 'Complaint not found.' })

    const updatedComplaint = await Complaint.findOneAndUpdate(
      {
        _id: currentComplaint._id,
        assignedOfficer: req.user._id,
        status: currentComplaint.status,
      },
      {
        $push: {
          timeline: {
            action: 'note_added',
            newStatus: currentComplaint.status,
            updatedBy: req.user._id,
            notes: req.body.notes,
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    )

    if (!updatedComplaint) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    await updatedComplaint.populate([
      { path: 'citizen', select: 'name email' },
      { path: 'assignedOfficer', select: 'name email role' },
      { path: 'timeline.updatedBy', select: 'name role' },
      { path: 'timeline.assignedOfficer', select: 'name role' },
    ])

    emitComplaintEvent('complaint:updated', updatedComplaint)
    return res.status(200).json({
      message: 'Progress note added successfully.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  addProgressNote,
  getOfficerDashboard,
  listAssignedComplaints,
  updateAssignedComplaintStatus,
}
