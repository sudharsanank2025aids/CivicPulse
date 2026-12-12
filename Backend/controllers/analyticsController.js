const Complaint = require('../models/Complaint')
const { createReportPdf, PDF_REPORT_ROW_LIMIT } = require('../services/reportPdf')

const HOUR_MS = 60 * 60 * 1000
const REPORT_ROW_LIMIT = 50000

const getCreatedAtFilter = ({ from, to }) => {
  const createdAt = {}
  if (from) createdAt.$gte = from
  if (to) {
    const inclusiveEnd = new Date(to)
    inclusiveEnd.setUTCHours(23, 59, 59, 999)
    createdAt.$lte = inclusiveEnd
  }
  return Object.keys(createdAt).length ? { createdAt } : {}
}

const getWindowFilter = (filter, windowMs) => {
  const currentRange = filter.createdAt || {}
  const end = currentRange.$lte && currentRange.$lte < new Date()
    ? currentRange.$lte
    : new Date()
  const windowStart = new Date(end.getTime() - windowMs)
  const start = currentRange.$gte && currentRange.$gte > windowStart
    ? currentRange.$gte
    : windowStart
  return {
    ...filter,
    createdAt: {
      ...currentRange,
      $gte: start,
      $lte: end,
    },
  }
}

const getPerformancePipeline = (filter, groupId) => [
  { $match: { ...filter, ...(groupId === 'assignedOfficer' ? { assignedOfficer: { $ne: null } } : {}) } },
  {
    $group: {
      _id: groupId === 'department'
        ? { $cond: [{ $eq: ['$department', ''] }, 'Unspecified', '$department'] }
        : '$assignedOfficer',
      total: { $sum: 1 },
      resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
      slaMet: { $sum: { $cond: [{ $eq: ['$slaStatus', 'met'] }, 1, 0] } },
      slaBreached: { $sum: { $cond: [{ $eq: ['$slaStatus', 'breached'] }, 1, 0] } },
      averageResolutionHours: {
        $avg: {
          $cond: [
            {
              $and: [
                { $eq: ['$status', 'Resolved'] },
                { $ne: ['$resolutionSubmittedAt', null] },
              ],
            },
            {
              $divide: [
                {
                  $subtract: [
                    '$resolutionSubmittedAt',
                    { $ifNull: ['$submittedAt', '$createdAt'] },
                  ],
                },
                HOUR_MS,
              ],
            },
            null,
          ],
        },
      },
    },
  },
  ...(groupId === 'assignedOfficer'
    ? [
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1, isActive: 1, role: 1 } }],
            as: 'officer',
          },
        },
        { $unwind: { path: '$officer', preserveNullAndEmptyArrays: true } },
        { $match: { 'officer.role': 'officer' } },
        {
          $project: {
            _id: 0,
            officerId: '$_id',
            name: '$officer.name',
            isActive: '$officer.isActive',
            total: 1,
            resolved: 1,
            slaMet: 1,
            slaBreached: 1,
            averageResolutionHours: 1,
          },
        },
      ]
    : [{ $project: { name: '$_id', _id: 0, total: 1, resolved: 1, slaMet: 1, slaBreached: 1, averageResolutionHours: 1 } }]),
  { $sort: { total: -1, name: 1 } },
]

const getAdminAnalytics = async (req, res, next) => {
  try {
    const filter = getCreatedAtFilter(req.validatedQuery)
    const now = new Date()
    const [
      totals,
      statuses,
      categories,
      priorities,
      severities,
      daily,
      weekly,
      monthly,
      departments,
      officers,
      sla,
      verification,
    ] = await Promise.all([
      Complaint.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
            disputed: { $sum: { $cond: [{ $eq: ['$status', 'Resolution Disputed'] }, 1, 0] } },
            averageResolutionHours: {
              $avg: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'Resolved'] },
                      { $ne: ['$resolutionSubmittedAt', null] },
                    ],
                  },
                  {
                    $divide: [
                      {
                        $subtract: [
                          '$resolutionSubmittedAt',
                          { $ifNull: ['$submittedAt', '$createdAt'] },
                        ],
                      },
                      HOUR_MS,
                    ],
                  },
                  null,
                ],
              },
            },
            citizenVerified: {
              $sum: { $cond: [{ $eq: ['$verificationDecision', 'confirmed'] }, 1, 0] },
            },
            adminApproved: {
              $sum: { $cond: [{ $eq: ['$verificationDecision', 'approved'] }, 1, 0] },
            },
            citizenDisputed: {
              $sum: { $cond: [{ $eq: ['$verificationDecision', 'disputed'] }, 1, 0] },
            },
          },
        },
      ]),
      Complaint.aggregate([
        { $match: filter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: filter },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: filter },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: filter },
        { $group: { _id: '$aiAnalysis.severity', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: getWindowFilter(filter, 30 * 24 * HOUR_MS) },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: getWindowFilter(filter, 12 * 7 * 24 * HOUR_MS) },
        {
          $group: {
            _id: { $dateToString: { format: '%G-W%V', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Complaint.aggregate([
        { $match: getWindowFilter(filter, 12 * 30 * 24 * HOUR_MS) },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Complaint.aggregate(getPerformancePipeline(filter, 'department')),
      Complaint.aggregate(getPerformancePipeline(filter, 'assignedOfficer')),
      Complaint.aggregate([
        { $match: filter },
        { $group: { _id: '$slaStatus', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Complaint.aggregate([
        {
          $match: {
            ...filter,
            status: {
              $in: ['Awaiting Verification', 'Resolution Disputed', 'Resolved', 'Reopened'],
            },
          },
        },
        { $group: { _id: '$verificationDecision', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
    ])

    const totalsRow = totals[0] || {
      total: 0,
      resolved: 0,
      disputed: 0,
      averageResolutionHours: null,
      citizenVerified: 0,
      adminApproved: 0,
      citizenDisputed: 0,
    }
    const slaGroups = Object.fromEntries(sla.map(({ _id, count }) => [_id, count]))
    const statusGroups = Object.fromEntries(statuses.map(({ _id, count }) => [_id, count]))
    const completedSlaCount = (statusGroups.Resolved || 0) + (statusGroups['Awaiting Verification'] || 0)
    const withinSlaCount = (slaGroups.met || 0)

    return res.status(200).json({
      dateRange: {
        from: req.validatedQuery.from || null,
        to: req.validatedQuery.to || null,
        generatedAt: now,
      },
      stats: {
        ...totalsRow,
        resolutionRate: totalsRow.total
          ? Math.round((totalsRow.resolved / totalsRow.total) * 100)
          : 0,
        slaComplianceRate: completedSlaCount
          ? Math.round((withinSlaCount / completedSlaCount) * 100)
          : 0,
        overdue: slaGroups.overdue || 0,
        breached: slaGroups.breached || 0,
      },
      statuses,
      categories,
      priorities,
      severities,
      daily,
      weekly,
      monthly,
      departments,
      officers,
      sla,
      verification,
    })
  } catch (error) {
    return next(error)
  }
}

const csvCell = (value) => {
  let text = value instanceof Date ? value.toISOString() : String(value ?? '')
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

const toCsv = (headers, rows) =>
  [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')

const getReportRows = async (type, filter) => {
  if (type === 'complaints') {
    const complaints = await Complaint.find(filter)
      .select('complaintId title category priority status department assignedOfficer createdAt submittedAt assignedAt resolutionDeadline resolutionSubmittedAt verifiedAt slaStatus verificationDecision')
      .populate('assignedOfficer', 'name')
      .sort({ createdAt: -1 })
      .limit(REPORT_ROW_LIMIT + 1)
      .lean()
    return {
      headers: ['complaintId', 'title', 'category', 'priority', 'status', 'department', 'officer', 'submittedAt', 'assignedAt', 'resolutionDeadline', 'resolutionSubmittedAt', 'verifiedAt', 'slaStatus', 'verificationDecision'],
      rows: complaints.slice(0, REPORT_ROW_LIMIT).map((complaint) => [
        complaint.complaintId,
        complaint.title,
        complaint.category,
        complaint.priority,
        complaint.status,
        complaint.department,
        complaint.assignedOfficer?.name,
        complaint.submittedAt || complaint.createdAt,
        complaint.assignedAt,
        complaint.resolutionDeadline,
        complaint.resolutionSubmittedAt,
        complaint.verifiedAt,
        complaint.slaStatus,
        complaint.verificationDecision,
      ]),
      truncated: complaints.length > REPORT_ROW_LIMIT,
    }
  }

  if (type === 'departments' || type === 'officers') {
    const performance = await Complaint.aggregate(
      getPerformancePipeline(filter, type === 'departments' ? 'department' : 'assignedOfficer'),
    )
    return {
      headers: type === 'departments'
        ? ['department', 'total', 'resolved', 'slaMet', 'slaBreached', 'averageResolutionHours']
        : ['officerId', 'officer', 'active', 'total', 'resolved', 'slaMet', 'slaBreached', 'averageResolutionHours'],
      rows: performance.map((item) =>
        type === 'departments'
          ? [item.name, item.total, item.resolved, item.slaMet, item.slaBreached, item.averageResolutionHours]
          : [item.officerId, item.name, item.isActive, item.total, item.resolved, item.slaMet, item.slaBreached, item.averageResolutionHours],
      ),
      truncated: false,
    }
  }

  if (type === 'sla') {
    const rows = await Complaint.aggregate([
      { $match: filter },
      {
        $group: {
          _id: { status: '$slaStatus', priority: '$priority' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.status': 1, '_id.priority': 1 } },
      { $limit: REPORT_ROW_LIMIT + 1 },
    ])
    return {
      headers: ['slaStatus', 'priority', 'complaints'],
      rows: rows.slice(0, REPORT_ROW_LIMIT).map(({ _id, count }) => [_id.status, _id.priority, count]),
      truncated: rows.length > REPORT_ROW_LIMIT,
    }
  }

  if (type === 'resolutions') {
    const resolutions = await Complaint.find({
      ...filter,
      status: { $in: ['Awaiting Verification', 'Resolution Disputed', 'Resolved', 'Reopened'] },
    })
      .select('complaintId status department assignedOfficer submittedAt resolutionSubmittedAt verifiedAt verificationDecision verificationNotes')
      .populate('assignedOfficer', 'name')
      .sort({ updatedAt: -1 })
      .limit(REPORT_ROW_LIMIT + 1)
      .lean()
    return {
      headers: ['complaintId', 'status', 'department', 'officer', 'submittedAt', 'resolutionSubmittedAt', 'verifiedAt', 'verificationDecision', 'verificationNotes'],
      rows: resolutions.slice(0, REPORT_ROW_LIMIT).map((item) => [
        item.complaintId,
        item.status,
        item.department,
        item.assignedOfficer?.name,
        item.submittedAt,
        item.resolutionSubmittedAt,
        item.verifiedAt,
        item.verificationDecision,
        item.verificationNotes,
      ]),
      truncated: resolutions.length > REPORT_ROW_LIMIT,
    }
  }
  return null
}

const downloadAdminReport = async (req, res, next) => {
  try {
    const report = await getReportRows(req.params.type, getCreatedAtFilter(req.validatedQuery))
    if (!report) return res.status(400).json({ message: 'Unsupported report type.' })

    if (req.validatedQuery.format === 'pdf') {
      const pdfRows = report.rows.slice(0, PDF_REPORT_ROW_LIMIT)
      const pdf = await createReportPdf({
        type: req.params.type,
        headers: report.headers,
        rows: pdfRows,
        dateRange: req.validatedQuery,
        generatedAt: new Date(),
      })
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="civicpulse-${req.params.type}-report.pdf"`,
      )
      if (report.truncated || report.rows.length > PDF_REPORT_ROW_LIMIT) {
        res.setHeader('X-Report-Truncated', 'true')
      }
      return res.status(200).send(pdf)
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="civicpulse-${req.params.type}-report.csv"`,
    )
    if (report.truncated) res.setHeader('X-Report-Truncated', 'true')
    return res.status(200).send(toCsv(report.headers, report.rows))
  } catch (error) {
    return next(error)
  }
}

module.exports = { downloadAdminReport, getAdminAnalytics }
