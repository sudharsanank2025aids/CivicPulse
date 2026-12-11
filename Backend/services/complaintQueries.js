const mongoose = require('mongoose')
const Complaint = require('../models/Complaint')

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const buildComplaintFilter = (query, baseFilter = {}) => {
  const filters = []

  if (Object.keys(baseFilter).length > 0) {
    filters.push(baseFilter)
  }
  if (query.category) {
    filters.push({ category: query.category })
  }
  if (query.status) {
    filters.push({ status: query.status })
  }

  if (query.from || query.to) {
    const createdAt = {}
    if (query.from) createdAt.$gte = query.from
    if (query.to) {
      const endOfDay = new Date(query.to)
      endOfDay.setUTCHours(23, 59, 59, 999)
      createdAt.$lte = endOfDay
    }
    filters.push({ createdAt })
  }

  if (query.search) {
    const search = new RegExp(escapeRegex(query.search), 'i')
    filters.push({
      $or: [
        { complaintId: search },
        { title: search },
        { description: search },
        { address: search },
        { area: search },
        { city: search },
        { district: search },
        { pincode: search },
      ],
    })
  }

  if (filters.length === 0) return {}
  if (filters.length === 1) return filters[0]
  return { $and: filters }
}

const getComplaintPage = async (query, baseFilter = {}, includeCitizen = false) => {
  const filter = buildComplaintFilter(query, baseFilter)
  const { page, limit } = query
  const sortOptions = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    updated: { updatedAt: -1 },
    status: { status: 1, updatedAt: -1 },
  }
  let complaintQuery = Complaint.find(filter)
    .select(
      'complaintId title category status priority area city district citizen assignedOfficer createdAt updatedAt',
    )
    .sort(sortOptions[query.sort] || sortOptions.newest)
    .skip((page - 1) * limit)
    .limit(limit)

  if (includeCitizen) {
    complaintQuery = complaintQuery.populate('citizen', 'name email')
    complaintQuery = complaintQuery.populate('assignedOfficer', 'name email isActive')
  }

  const [complaints, total] = await Promise.all([
    complaintQuery,
    Complaint.countDocuments(filter),
  ])

  return {
    complaints,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

const getComplaintIdentifierFilter = (id) => {
  if (/^CP-\d{4}-\d{6,}$/.test(id)) {
    return { complaintId: id }
  }
  if (mongoose.isValidObjectId(id)) {
    return { _id: id }
  }
  return null
}

module.exports = {
  buildComplaintFilter,
  getComplaintIdentifierFilter,
  getComplaintPage,
}
