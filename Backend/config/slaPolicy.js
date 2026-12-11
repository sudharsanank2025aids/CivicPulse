const COMPLAINT_CATEGORIES = require('./complaintCategories')

const priorityHours = {
  Low: 336,
  Normal: 336,
  Medium: 168,
  High: 72,
  Critical: 24,
}

const categoryHours = {
  'Road Damage': 168,
  'Water Supply': 72,
  Drainage: 72,
  'Garbage Management': 168,
  'Street Lights': 168,
  Electricity: 72,
  'Public Sanitation': 72,
  'Traffic Problems': 72,
  'Public Property Damage': 168,
  Other: 168,
}

const isValidHoursMap = (value, allowedKeys) =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.entries(value).every(
    ([key, hours]) =>
      allowedKeys.includes(key) &&
      Number.isFinite(hours) &&
      hours > 0 &&
      hours <= 8760,
  )

const parsePolicyOverrides = () => {
  const raw = process.env.SLA_POLICY_JSON
  if (!raw) return {}
  let overrides
  try {
    overrides = JSON.parse(raw)
  } catch {
    throw new Error('SLA_POLICY_JSON must contain valid JSON.')
  }
  if (
    !overrides ||
    typeof overrides !== 'object' ||
    Array.isArray(overrides) ||
    Object.keys(overrides).some((key) => !['categories', 'priorities', 'severities'].includes(key)) ||
    (overrides.categories &&
      !isValidHoursMap(overrides.categories, COMPLAINT_CATEGORIES)) ||
    (overrides.priorities &&
      !isValidHoursMap(overrides.priorities, Object.keys(priorityHours))) ||
    (overrides.severities &&
      !isValidHoursMap(overrides.severities, Object.keys(priorityHours)))
  ) {
    throw new Error('SLA_POLICY_JSON contains unsupported categories or invalid hour values.')
  }
  return overrides
}

const policyOverrides = parsePolicyOverrides()

const getResolutionDeadline = ({ category, priority, severity, submittedAt = new Date() }) => {
  const priorities = { ...priorityHours, ...policyOverrides.priorities }
  const severities = { ...priorityHours, ...policyOverrides.severities }
  const categories = { ...categoryHours, ...policyOverrides.categories }
  const priorityDeadlineHours = priorities[priority] || priorities.Medium
  const severityDeadlineHours = severities[severity] || severities.Medium
  const categoryDeadlineHours = categories[category] || categories.Other
  const deadlineHours = Math.min(
    priorityDeadlineHours,
    severityDeadlineHours,
    categoryDeadlineHours,
  )
  return new Date(new Date(submittedAt).getTime() + deadlineHours * 60 * 60 * 1000)
}

const getInitialSlaStatus = (deadline, now = new Date()) => {
  const remaining = new Date(deadline).getTime() - now.getTime()
  return remaining <= 0 ? 'overdue' : remaining <= 24 * 60 * 60 * 1000 ? 'approaching' : 'active'
}

module.exports = { getInitialSlaStatus, getResolutionDeadline }
