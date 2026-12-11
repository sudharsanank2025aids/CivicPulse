const Complaint = require('../models/Complaint')
const { getComplaintIdentifierFilter } = require('../services/complaintQueries')
const { emitComplaintEvent } = require('../services/realtime')
const { runComplaintAnalysis } = require('../services/complaintAiWorkflow')
const { assistCitizen } = require('../services/complaintAnalysis')
const { GeminiServiceError } = require('../services/geminiClient')
const { getInitialSlaStatus, getResolutionDeadline } = require('../config/slaPolicy')

const getAiInsights = async (req, res, next) => {
  try {
    const [
      statusCounts,
      categories,
      departments,
      critical,
      criticalCount,
      mismatches,
      mismatchCount,
      recentlyAnalyzed,
      recommendations,
      highPriority,
    ] =
      await Promise.all([
        Complaint.aggregate([
          { $group: { _id: '$aiAnalysis.status', count: { $sum: 1 } } },
        ]),
        Complaint.aggregate([
          {
            $match: {
              'aiAnalysis.status': 'completed',
              'aiAnalysis.suggestedCategory': { $ne: null },
            },
          },
          {
            $group: {
              _id: '$aiAnalysis.suggestedCategory',
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1, _id: 1 } },
        ]),
        Complaint.aggregate([
          {
            $match: {
              'aiAnalysis.status': 'completed',
              'aiAnalysis.suggestedDepartment': { $ne: '' },
            },
          },
          {
            $group: {
              _id: '$aiAnalysis.suggestedDepartment',
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1, _id: 1 } },
          { $limit: 8 },
        ]),
        Complaint.find({
          'aiAnalysis.status': 'completed',
          $or: [
            { 'aiAnalysis.severity': 'Critical' },
            { 'aiAnalysis.priority': 'Critical' },
          ],
        })
          .select('complaintId title status category priority aiAnalysis.severity aiAnalysis.summary aiAnalysis.suggestedDepartment updatedAt')
          .sort({ updatedAt: -1 })
          .limit(10)
          .lean(),
        Complaint.countDocuments({
          'aiAnalysis.status': 'completed',
          $or: [
            { 'aiAnalysis.severity': 'Critical' },
            { 'aiAnalysis.priority': 'Critical' },
          ],
        }),
        Complaint.find({
          'aiAnalysis.imageAnalysis.status': 'completed',
          'aiAnalysis.imageAnalysis.matchesComplaint': false,
        })
          .select('complaintId title status aiAnalysis.summary aiAnalysis.imageAnalysis.description aiAnalysis.imageAnalysis.mismatchReason updatedAt')
          .sort({ updatedAt: -1 })
          .limit(10)
          .lean(),
        Complaint.countDocuments({
          'aiAnalysis.imageAnalysis.status': 'completed',
          'aiAnalysis.imageAnalysis.matchesComplaint': false,
        }),
        Complaint.find({ 'aiAnalysis.status': 'completed' })
          .select('complaintId title status category priority updatedAt aiAnalysis.summary aiAnalysis.suggestedCategory aiAnalysis.suggestedDepartment aiAnalysis.severity aiAnalysis.reviewedAt')
          .sort({ 'aiAnalysis.generatedAt': -1 })
          .limit(10)
          .lean(),
        Complaint.find({
          'aiAnalysis.status': 'completed',
          'aiAnalysis.recommendedAction': { $ne: '' },
        })
          .select('complaintId title status priority aiAnalysis.severity aiAnalysis.suggestedCategory aiAnalysis.suggestedDepartment aiAnalysis.recommendedAction updatedAt')
          .sort({ updatedAt: -1 })
          .limit(12)
          .lean(),
        Complaint.countDocuments({
          'aiAnalysis.status': 'completed',
          'aiAnalysis.priority': { $in: ['High', 'Critical'] },
        }),
      ])

    const analyzed = statusCounts.find((item) => item._id === 'completed')?.count || 0
    const failed = statusCounts.find((item) => item._id === 'failed')?.count || 0
    const pending = statusCounts.find((item) => item._id === 'pending')?.count || 0
    return res.status(200).json({
      stats: {
        analyzed,
        failed,
        pending,
        highPriority,
        critical: criticalCount,
        imageMismatches: mismatchCount,
      },
      categories: categories.map((item) => ({ category: item._id, count: item.count })),
      departments: departments.map((item) => ({ department: item._id, count: item.count })),
      critical,
      mismatches,
      recentlyAnalyzed,
      recommendations,
    })
  } catch (error) {
    return next(error)
  }
}

const analyzeComplaintForAdmin = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) return res.status(400).json({ message: 'Invalid complaint ID.' })

    const complaint = await Complaint.findOne(filter)
    if (!complaint) return res.status(404).json({ message: 'Complaint not found.' })

    await runComplaintAnalysis(complaint)
    emitComplaintEvent('complaint:updated', complaint)
    if (complaint.aiAnalysis.status !== 'completed') {
      if (complaint.aiAnalysis.failureCode === 'GEMINI_NOT_CONFIGURED') {
        throw new GeminiServiceError(
          'AI features are unavailable. Configure GEMINI_API_KEY on the server.',
          503,
          'GEMINI_NOT_CONFIGURED',
        )
      }
      if (complaint.aiAnalysis.failureCode === 'GEMINI_MODEL_NOT_CONFIGURED') {
        throw new GeminiServiceError(
          'AI features are unavailable. Configure GEMINI_MODEL on the server.',
          503,
          'GEMINI_MODEL_NOT_CONFIGURED',
        )
      }
      return res.status(502).json({
        message: 'AI analysis could not be completed. Check the analysis status and retry later.',
        complaint,
      })
    }
    return res.status(200).json({ complaint })
  } catch (error) {
    return next(error)
  }
}

const reviewAiAnalysis = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) return res.status(400).json({ message: 'Invalid complaint ID.' })

    const complaint = await Complaint.findOne(filter)
    if (!complaint) return res.status(404).json({ message: 'Complaint not found.' })
    if (complaint.aiAnalysis.status !== 'completed') {
      return res.status(409).json({
        message: 'Only completed AI analyses can be reviewed. Analyze this complaint first.',
      })
    }

    complaint.category = req.body.category
    complaint.priority = req.body.priority
    complaint.department = req.body.department
    if (complaint.resolutionDeadline) {
      complaint.resolutionDeadline = getResolutionDeadline({
        category: complaint.category,
        priority: complaint.priority,
        severity: complaint.aiAnalysis.severity || complaint.priority,
        submittedAt: complaint.submittedAt || complaint.createdAt,
      })
      if (!['Resolved', 'Rejected', 'Awaiting Verification'].includes(complaint.status)) {
        complaint.slaStatus = getInitialSlaStatus(complaint.resolutionDeadline)
      }
    }
    complaint.aiAnalysis.reviewedCategory = req.body.category
    complaint.aiAnalysis.reviewedPriority = req.body.priority
    complaint.aiAnalysis.reviewedDepartment = req.body.department
    complaint.aiAnalysis.reviewedBy = req.user._id
    complaint.aiAnalysis.reviewedAt = new Date()
    complaint.aiAnalysis.reviewNotes = req.body.notes
    complaint.timeline.push({
      action: 'ai_reviewed',
      previousStatus: complaint.status,
      newStatus: complaint.status,
      updatedBy: req.user._id,
      notes: req.body.notes || 'Administrator reviewed AI classification.',
    })
    await complaint.save()
    await complaint.populate([
      { path: 'aiAnalysis.reviewedBy', select: 'name role' },
      { path: 'timeline.updatedBy', select: 'name role' },
    ])
    emitComplaintEvent('complaint:updated', complaint)
    return res.status(200).json({
      message: 'AI classification reviewed and complaint fields updated.',
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

const assistCitizenWithComplaint = async (req, res, next) => {
  try {
    const assistance = await assistCitizen(req.body)
    return res.status(200).json({
      assistance,
      notice: 'AI suggestions are optional. Review and edit them before submitting your complaint.',
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  analyzeComplaintForAdmin,
  assistCitizenWithComplaint,
  getAiInsights,
  reviewAiAnalysis,
}
