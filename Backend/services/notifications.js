const Notification = require('../models/Notification')
const User = require('../models/User')
const { emitUserNotification } = require('./realtime')

const notificationTypesByStatus = {
  'In Progress': 'complaint_accepted',
  'Awaiting Verification': 'complaint_awaiting_verification',
  Resolved: 'complaint_resolved',
  Rejected: 'complaint_rejected',
  Reopened: 'complaint_reopened',
}

const idOf = (value) => value?._id?.toString() || value?.toString()

const saveNotifications = async (userIds, notification) => {
  const recipients = [...new Set(userIds.filter(Boolean).map(idOf))]
  if (!recipients.length) return []

  const records = await Notification.insertMany(
    recipients.map((recipient) => ({ ...notification, recipient })),
  )
  for (const record of records) emitUserNotification(record)
  return records
}

const notifyComplaintSubmitted = async (complaint, actorId) => {
  const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id').lean()
  return saveNotifications(
    admins.map((admin) => admin._id),
    {
      type: 'complaint_submitted',
      title: 'New complaint submitted',
      message: `${complaint.complaintId}: ${complaint.title}`,
      complaint: complaint._id,
      complaintId: complaint.complaintId,
      status: complaint.status,
      actor: actorId,
    },
  )
}

const notifyComplaintAssigned = async (complaint, previousOfficerId, actorId) =>
  saveNotifications(
    [complaint.citizen, complaint.assignedOfficer, previousOfficerId],
    {
      type: 'complaint_assigned',
      title: 'Complaint assignment updated',
      message: `${complaint.complaintId} was assigned to an officer.`,
      complaint: complaint._id,
      complaintId: complaint.complaintId,
      status: complaint.status,
      actor: actorId,
    },
  )

const notifyComplaintStatus = async (complaint, actorId) => {
  const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id').lean()
  const type = notificationTypesByStatus[complaint.status] || 'complaint_status_updated'
  return saveNotifications(
    [complaint.citizen, complaint.assignedOfficer, ...admins.map((admin) => admin._id)],
    {
      type,
      title:
        type === 'complaint_resolved'
          ? 'Complaint marked resolved'
          : type === 'complaint_rejected'
            ? 'Complaint rejected'
            : type === 'complaint_reopened'
              ? 'Complaint reopened'
              : type === 'complaint_accepted'
                ? 'Officer started work'
                : type === 'complaint_awaiting_verification'
                  ? 'Resolution awaiting your review'
                : 'Complaint status updated',
      message: `${complaint.complaintId} is now ${complaint.status}.`,
      complaint: complaint._id,
      complaintId: complaint.complaintId,
      status: complaint.status,
      actor: actorId,
    },
  )
}

const notifyAnnouncement = async ({ title, message, audience, actorId }) => {
  const roles = audience === 'all' ? ['citizen', 'officer', 'admin'] : [audience]
  const users = await User.find({
    role: { $in: roles },
    isActive: { $ne: false },
  }).select('_id').lean()
  return saveNotifications(
    users.map((user) => user._id),
    { type: 'admin_announcement', title, message, actor: actorId },
  )
}

module.exports = {
  notifyAnnouncement,
  notifyComplaintAssigned,
  notifyComplaintStatus,
  notifyComplaintSubmitted,
}
