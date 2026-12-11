const Complaint = require('../models/Complaint')
const { emitComplaintEvent } = require('./realtime')
const { getInitialSlaStatus, getResolutionDeadline } = require('../config/slaPolicy')

const fillMissingDeadlines = async () => {
  const complaints = await Complaint.find({
    $or: [
      { resolutionDeadline: null },
      { resolutionDeadline: { $exists: false } },
      { assignedOfficer: { $ne: null }, assignedAt: null },
      { assignedOfficer: { $ne: null }, assignedAt: { $exists: false } },
    ],
  })
    .select('_id createdAt submittedAt status category priority resolutionDeadline assignedAt aiAnalysis.severity assignedOfficer timeline')
    .lean()
  for (const complaint of complaints) {
    const submittedAt = complaint.submittedAt || complaint.createdAt
    const needsDeadline = !complaint.resolutionDeadline
    const resolutionDeadline = complaint.resolutionDeadline || getResolutionDeadline({
      category: complaint.category,
      priority: complaint.priority,
      severity: complaint.aiAnalysis?.severity || complaint.priority,
      submittedAt,
    })
    const latestAssignment = [...(complaint.timeline || [])]
      .reverse()
      .find((entry) => entry.action === 'assigned')
    const resolutionEntry = [...(complaint.timeline || [])]
      .reverse()
      .find((entry) => ['Resolved', 'Awaiting Verification'].includes(entry.newStatus))
    const slaStatus =
      complaint.status === 'Rejected'
        ? 'not_applicable'
        : complaint.status === 'Resolved'
          ? resolutionEntry?.timestamp && resolutionEntry.timestamp <= resolutionDeadline
            ? 'met'
            : 'breached'
          : getInitialSlaStatus(resolutionDeadline)
    await Complaint.updateOne(
      {
        _id: complaint._id,
        $or: [
          { resolutionDeadline: null },
          { resolutionDeadline: { $exists: false } },
          { assignedOfficer: { $ne: null }, assignedAt: null },
          { assignedOfficer: { $ne: null }, assignedAt: { $exists: false } },
        ],
      },
      {
        $set: {
          ...(needsDeadline ? { submittedAt, resolutionDeadline, slaStatus } : {}),
          ...(complaint.assignedOfficer
            ? { assignedAt: latestAssignment?.timestamp || complaint.createdAt }
            : {}),
          ...(complaint.status === 'Resolved' && resolutionEntry
            ? { resolutionSubmittedAt: resolutionEntry.timestamp }
            : {}),
        },
      },
    )
  }
}

const refreshSlaStatuses = async (now = new Date()) => {
  await fillMissingDeadlines()
  const terminalStatuses = ['Awaiting Verification', 'Resolved', 'Rejected']
  const dueFilter = {
    resolutionDeadline: { $lte: now },
    slaStatus: { $in: ['active', 'approaching'] },
    status: { $nin: terminalStatuses },
  }
  const dueComplaints = await Complaint.find(dueFilter)
    .select('complaintId status updatedAt citizen assignedOfficer')
    .lean()
  if (dueComplaints.length) {
    await Complaint.updateMany(dueFilter, { $set: { slaStatus: 'overdue' } })
    for (const complaint of dueComplaints) {
      emitComplaintEvent('complaint:updated', complaint)
    }
  }

  const approachingCutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const approachingFilter = {
    resolutionDeadline: { $gt: now, $lte: approachingCutoff },
    slaStatus: 'active',
    status: { $nin: terminalStatuses },
  }
  const approachingComplaints = await Complaint.find(approachingFilter)
    .select('complaintId status updatedAt citizen assignedOfficer')
    .lean()
  if (approachingComplaints.length) {
    await Complaint.updateMany(approachingFilter, { $set: { slaStatus: 'approaching' } })
    for (const complaint of approachingComplaints) {
      emitComplaintEvent('complaint:updated', complaint)
    }
  }

  return { overdue: dueComplaints.length, approaching: approachingComplaints.length }
}

const startSlaMonitor = (intervalMs = 60 * 1000) => {
  const run = () => {
    refreshSlaStatuses().catch((error) => {
      console.error('SLA monitor failed:', error.message)
    })
  }
  run()
  const timer = setInterval(run, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}

module.exports = { refreshSlaStatuses, startSlaMonitor }
