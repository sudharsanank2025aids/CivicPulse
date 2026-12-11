const Complaint = require('../models/Complaint')
const { getComplaintIdentifierFilter } = require('../services/complaintQueries')
const { emitComplaintEvent } = require('../services/realtime')
const { notifyComplaintStatus } = require('../services/notifications')
const { getInitialSlaStatus } = require('../config/slaPolicy')

const verifyOwnComplaint = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) return res.status(400).json({ message: 'Invalid complaint ID.' })
    const current = await Complaint.findOne(filter).select(
      '_id complaintId citizen status resolutionDeadline',
    )
    if (!current || current.citizen.toString() !== req.user._id.toString()) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }
    if (current.status !== 'Awaiting Verification') {
      return res.status(409).json({
        message: 'This complaint is not waiting for resolution verification.',
      })
    }

    const now = new Date()
    const confirmed = req.body.action === 'confirm'
    const nextStatus = confirmed ? 'Resolved' : 'Resolution Disputed'
    const updatedComplaint = await Complaint.findOneAndUpdate(
      { _id: current._id, citizen: req.user._id, status: current.status },
      {
        $set: {
          status: nextStatus,
          verificationDecision: confirmed ? 'confirmed' : 'disputed',
          verificationSubmittedAt: now,
          verificationNotes: req.body.notes,
          ...(confirmed ? { verifiedAt: now, verifiedBy: req.user._id } : {}),
          ...(!confirmed
            ? {
                verifiedAt: null,
                verifiedBy: null,
                slaStatus: current.resolutionDeadline
                  ? getInitialSlaStatus(current.resolutionDeadline, now)
                  : 'overdue',
              }
            : {}),
        },
        $push: {
          timeline: {
            action: confirmed ? 'verification_confirmed' : 'resolution_disputed',
            previousStatus: current.status,
            newStatus: nextStatus,
            updatedBy: req.user._id,
            notes: req.body.notes || (confirmed ? 'Citizen confirmed the resolution.' : ''),
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedComplaint) {
      return res.status(409).json({ message: 'The complaint changed. Refresh and try again.' })
    }
    await notifyComplaintStatus(updatedComplaint, req.user._id)
    emitComplaintEvent('complaint:updated', updatedComplaint)
    return res.status(200).json({
      message: confirmed ? 'Resolution confirmed.' : 'Resolution dispute submitted for review.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

const reviewDisputedResolution = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) return res.status(400).json({ message: 'Invalid complaint ID.' })
    const current = await Complaint.findOne(filter).select(
      '_id complaintId status resolutionDeadline',
    )
    if (!current) return res.status(404).json({ message: 'Complaint not found.' })
    if (current.status !== 'Resolution Disputed') {
      return res.status(409).json({ message: 'Only disputed resolutions can be reviewed.' })
    }

    const now = new Date()
    const approved = req.body.action === 'approve'
    const nextStatus = approved ? 'Resolved' : 'Reopened'
    const updatedComplaint = await Complaint.findOneAndUpdate(
      { _id: current._id, status: current.status },
      {
        $set: {
          status: nextStatus,
          verificationDecision: approved ? 'approved' : 'reopened',
          verificationSubmittedAt: now,
          verificationNotes: req.body.notes,
          verifiedAt: approved ? now : null,
          verifiedBy: approved ? req.user._id : null,
          ...(approved
            ? {}
            : {
                slaStatus: current.resolutionDeadline
                  ? getInitialSlaStatus(current.resolutionDeadline, now)
                  : 'overdue',
              }),
        },
        $push: {
          timeline: {
            action: 'verification_reviewed',
            previousStatus: current.status,
            newStatus: nextStatus,
            updatedBy: req.user._id,
            notes: req.body.notes || (approved ? 'Administrator approved the resolution.' : 'Administrator reopened the complaint.'),
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedComplaint) {
      return res.status(409).json({ message: 'The complaint changed. Refresh and try again.' })
    }
    await notifyComplaintStatus(updatedComplaint, req.user._id)
    emitComplaintEvent('complaint:updated', updatedComplaint)
    return res.status(200).json({
      message: approved ? 'Resolution approved.' : 'Complaint reopened.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = { reviewDisputedResolution, verifyOwnComplaint }
