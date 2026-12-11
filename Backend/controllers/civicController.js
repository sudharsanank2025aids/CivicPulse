const mongoose = require('mongoose')
const Complaint = require('../models/Complaint')
const PublicAnnouncement = require('../models/PublicAnnouncement')
const { generateCivicAnswer } = require('../services/civicChat')

const sendCivicChat = async (req, res, next) => {
  try {
    const answer = await generateCivicAnswer(req.body)
    return res.status(200).json({ answer })
  } catch (error) {
    return next(error)
  }
}

const getCitizenComplaintTracking = async (req, res, next) => {
  try {
    const complaintId = req.params.complaintId
    if (!/^CP-\d{4}-\d{6,}$/.test(complaintId)) {
      return res.status(400).json({ message: 'Invalid complaint reference.' })
    }

    const complaint = await Complaint.findOne({
      complaintId,
      citizen: req.user._id,
    })
      .select(
        'complaintId status submittedAt createdAt department resolutionSubmittedAt verifiedAt verificationDecision verificationNotes timeline',
      )
      .lean()
    if (!complaint) return res.status(404).json({ message: 'Complaint not found.' })

    const latestUpdate = complaint.timeline.at(-1)
    return res.status(200).json({
      complaint: {
        complaintId: complaint.complaintId,
        status: complaint.status,
        submittedAt: complaint.submittedAt || complaint.createdAt,
        department: complaint.department || '',
        latestUpdate: latestUpdate
          ? {
              status: latestUpdate.newStatus,
              timestamp: latestUpdate.timestamp,
              notes: latestUpdate.notes || '',
            }
          : null,
        resolution: {
          submittedAt: complaint.resolutionSubmittedAt,
          verifiedAt: complaint.verifiedAt,
          verificationDecision: complaint.verificationDecision,
          notes: complaint.verificationNotes || '',
        },
      },
    })
  } catch (error) {
    return next(error)
  }
}

const getPublicSummary = async (req, res, next) => {
  try {
    const periodStart = new Date()
    periodStart.setUTCDate(1)
    periodStart.setUTCMonth(periodStart.getUTCMonth() - 5)
    periodStart.setUTCHours(0, 0, 0, 0)

    const [total, resolved, categories, statuses, monthly] = await Promise.all([
      Complaint.countDocuments(),
      Complaint.countDocuments({ status: 'Resolved' }),
      Complaint.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      Complaint.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Complaint.aggregate([
        { $match: { createdAt: { $gte: periodStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ])

    return res.status(200).json({
      stats: {
        total,
        resolved,
        resolutionRate: total === 0 ? 0 : Math.round((resolved / total) * 100),
      },
      categories: categories.map(({ _id, count }) => ({ category: _id, count })),
      statuses: statuses.map(({ _id, count }) => ({ status: _id, count })),
      monthly: monthly.map(({ _id, count }) => ({ month: _id, count })),
    })
  } catch (error) {
    return next(error)
  }
}

const listPublicAnnouncements = async (req, res, next) => {
  try {
    const announcements = await PublicAnnouncement.find({ isPublished: true })
      .select('title message language publishedAt')
      .sort({ publishedAt: -1 })
      .limit(20)
      .lean()
    return res.status(200).json({ announcements })
  } catch (error) {
    return next(error)
  }
}

const listAdminPublicAnnouncements = async (req, res, next) => {
  try {
    const announcements = await PublicAnnouncement.find()
      .select('title message language isPublished publishedAt createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
    return res.status(200).json({ announcements })
  } catch (error) {
    return next(error)
  }
}

const createPublicAnnouncement = async (req, res, next) => {
  try {
    const announcement = await PublicAnnouncement.create({
      ...req.body,
      createdBy: req.user._id,
      publishedAt: req.body.isPublished ? new Date() : null,
    })
    return res.status(201).json({
      message: 'Public announcement created.',
      announcement: {
        id: announcement._id,
        title: announcement.title,
        message: announcement.message,
        language: announcement.language,
        isPublished: announcement.isPublished,
        publishedAt: announcement.publishedAt,
      },
    })
  } catch (error) {
    return next(error)
  }
}

const updatePublicAnnouncement = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID.' })
    }
    const announcement = await PublicAnnouncement.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          isPublished: req.body.isPublished,
          publishedAt: req.body.isPublished ? new Date() : null,
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
      .select('title message language isPublished publishedAt')
      .lean()
    if (!announcement) return res.status(404).json({ message: 'Announcement not found.' })
    return res.status(200).json({ announcement })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  createPublicAnnouncement,
  getCitizenComplaintTracking,
  getPublicSummary,
  listAdminPublicAnnouncements,
  listPublicAnnouncements,
  sendCivicChat,
  updatePublicAnnouncement,
}
