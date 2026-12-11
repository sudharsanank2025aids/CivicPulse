const Complaint = require('../models/Complaint')
const User = require('../models/User')
const { ADMIN_REVIEW_TRANSITIONS, COMPLAINT_STATUSES } = require('../config/complaintStatuses')
const {
  getComplaintIdentifierFilter,
  getComplaintPage,
} = require('../services/complaintQueries')
const { emitComplaintEvent } = require('../services/realtime')
const {
  notifyComplaintAssigned,
  notifyComplaintStatus,
} = require('../services/notifications')

const getComplaintStats = async () => {
  const groupedCounts = await Complaint.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ])
  const byStatus = Object.fromEntries(COMPLAINT_STATUSES.map((status) => [status, 0]))

  for (const result of groupedCounts) {
    byStatus[result._id] = result.count
  }

  return {
    total: Object.values(byStatus).reduce((total, count) => total + count, 0),
    byStatus,
  }
}

const getAllComplaints = async (req, res, next) => {
  try {
    const [result, stats] = await Promise.all([
      getComplaintPage(req.validatedQuery, {}, true),
      getComplaintStats(),
    ])
    return res.status(200).json({ ...result, stats })
  } catch (error) {
    return next(error)
  }
}

const getComplaintDetails = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) {
      return res.status(400).json({ message: 'Invalid complaint ID.' })
    }

    const complaint = await Complaint.findOne(filter)
      .populate('citizen', 'name email')
      .populate('assignedOfficer', 'name email role')
      .populate('aiAnalysis.reviewedBy', 'name role')
      .populate('timeline.updatedBy', 'name role')
      .populate('timeline.assignedOfficer', 'name role')

    if (!complaint) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    return res.status(200).json({ complaint })
  } catch (error) {
    return next(error)
  }
}

const reviewComplaint = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) {
      return res.status(400).json({ message: 'Invalid complaint ID.' })
    }

    const complaint = await Complaint.findOne(filter).select('_id complaintId status')
    if (!complaint) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    const nextStatus = req.body.status
    if (!(ADMIN_REVIEW_TRANSITIONS[complaint.status] || []).includes(nextStatus)) {
      return res.status(409).json({
        message: `A complaint cannot move from ${complaint.status} to ${nextStatus} during this phase.`,
      })
    }

    const updatedComplaint = await Complaint.findOneAndUpdate(
      { _id: complaint._id, status: complaint.status },
      {
        $set: {
          status: nextStatus,
          ...(nextStatus === 'Rejected' ? { slaStatus: 'not_applicable' } : {}),
        },
        $push: {
          timeline: {
            action: 'status_changed',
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
      .populate('timeline.updatedBy', 'name role')

    if (!updatedComplaint) {
      return res.status(409).json({
        message: 'The complaint changed while you were reviewing it. Refresh and try again.',
      })
    }

    await notifyComplaintStatus(updatedComplaint, req.user._id)
    emitComplaintEvent('complaint:updated', updatedComplaint)
    return res.status(200).json({
      message: 'Complaint review updated successfully.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

const assignComplaint = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) return res.status(400).json({ message: 'Invalid complaint ID.' })

    const officer = await User.findOne({
      _id: req.body.officerId,
      role: 'officer',
      isActive: { $ne: false },
    }).select('_id')
    if (!officer) {
      return res.status(400).json({ message: 'Select an active officer account.' })
    }

    const current = await Complaint.findOne(filter).select(
      '_id complaintId status assignedOfficer',
    )
    if (!current) return res.status(404).json({ message: 'Complaint not found.' })
    if (['Resolved', 'Rejected', 'Awaiting Verification', 'Resolution Disputed'].includes(current.status)) {
      return res.status(409).json({ message: 'This complaint cannot be assigned in its current state.' })
    }

    const nextStatus =
      current.status === 'Submitted' || current.status === 'Under Review'
        ? 'Assigned'
        : current.status
    const updatedComplaint = await Complaint.findOneAndUpdate(
      { _id: current._id, status: current.status, assignedOfficer: current.assignedOfficer },
      {
        $set: {
          assignedOfficer: officer._id,
          department: req.body.department,
          status: nextStatus,
          assignedAt: new Date(),
        },
        $push: {
          timeline: {
            action: 'assigned',
            previousStatus: current.status,
            newStatus: nextStatus,
            updatedBy: req.user._id,
            assignedOfficer: officer._id,
            notes: req.body.notes || 'Complaint assigned to an officer.',
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
      .populate('citizen', 'name email')
      .populate('assignedOfficer', 'name email role isActive')
      .populate('timeline.updatedBy', 'name role')
      .populate('timeline.assignedOfficer', 'name role')

    if (!updatedComplaint) {
      return res.status(409).json({
        message: 'The complaint changed while it was being assigned. Refresh and try again.',
      })
    }
    await notifyComplaintAssigned(updatedComplaint, current.assignedOfficer, req.user._id)
    emitComplaintEvent('complaint:assigned', updatedComplaint, [current.assignedOfficer])
    return res.status(200).json({
      message: 'Complaint assigned successfully.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  assignComplaint,
  getAllComplaints,
  getComplaintDetails,
  getComplaintStats,
  reviewComplaint,
}
