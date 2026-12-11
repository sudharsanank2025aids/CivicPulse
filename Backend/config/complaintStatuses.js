const COMPLAINT_STATUSES = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Awaiting Verification',
  'Resolution Disputed',
  'Resolved',
  'Rejected',
  'Reopened',
]

const ADMIN_REVIEW_TRANSITIONS = {
  Submitted: ['Under Review', 'Rejected'],
  'Under Review': ['Rejected'],
}

const OFFICER_STATUS_TRANSITIONS = {
  Assigned: ['In Progress'],
  'In Progress': ['Awaiting Verification', 'Resolved'],
  Reopened: ['In Progress'],
}

module.exports = {
  ADMIN_REVIEW_TRANSITIONS,
  COMPLAINT_STATUSES,
  OFFICER_STATUS_TRANSITIONS,
}
