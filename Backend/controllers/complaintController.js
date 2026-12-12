const Complaint = require('../models/Complaint')
const { getNextComplaintId } = require('../services/complaintIds')
const {
  cleanupCloudinaryImages,
  uploadImagesToCloudinary,
} = require('../services/cloudinaryImages')
const {
  getComplaintIdentifierFilter,
  getComplaintPage,
} = require('../services/complaintQueries')
const { emitComplaintEvent } = require('../services/realtime')
const { runComplaintAnalysis } = require('../services/complaintAiWorkflow')
const { notifyComplaintSubmitted } = require('../services/notifications')
const { getInitialSlaStatus, getResolutionDeadline } = require('../config/slaPolicy')

const MAX_COMPLAINT_IMAGES = 5

const isComplaintIdConflict = (error) =>
  error.code === 11000 &&
  (error.keyPattern?.complaintId || error.keyValue?.complaintId)

const appendUploadedImages = async (complaint, files, field, folder, accessFilter) => {
  const uploadedImages = await uploadImagesToCloudinary(files, folder)
  try {
    const updatedComplaint = await Complaint.findOneAndUpdate(
      {
        _id: complaint._id,
        ...accessFilter,
        $expr: {
          $lte: [
            { $size: { $ifNull: [`$${field}`, []] } },
            MAX_COMPLAINT_IMAGES - uploadedImages.length,
          ],
        },
      },
      { $push: { [field]: { $each: uploadedImages } } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedComplaint) await cleanupCloudinaryImages(uploadedImages)
    return updatedComplaint
  } catch (error) {
    await cleanupCloudinaryImages(uploadedImages)
    throw error
  }
}

const createComplaint = async (req, res, next) => {
  try {
    let complaint
    const submittedAt = new Date()
    const resolutionDeadline = getResolutionDeadline({
      category: req.body.category,
      priority: 'Medium',
      severity: 'Medium',
      submittedAt,
    })

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const complaintId = await getNextComplaintId()
      let uploadedImages = []
      try {
        uploadedImages = await uploadImagesToCloudinary(
          req.files || [],
          `civicpulse/complaints/${complaintId}/reported`,
        )
        complaint = await Complaint.create({
          ...req.body,
          complaintId,
          citizen: req.user._id,
          status: 'Submitted',
          priority: 'Medium',
          submittedAt,
          resolutionDeadline,
          slaStatus: getInitialSlaStatus(resolutionDeadline, submittedAt),
          images: uploadedImages,
          resolutionImages: [],
          aiAnalysis: { status: 'pending' },
          timeline: [
            {
              action: 'submitted',
              previousStatus: null,
              newStatus: 'Submitted',
              updatedBy: req.user._id,
              notes: 'Complaint submitted.',
            },
          ],
        })
        break
      } catch (error) {
        await cleanupCloudinaryImages(uploadedImages)
        if (!isComplaintIdConflict(error) || attempt === 2) throw error
      }
    }

    await runComplaintAnalysis(complaint)
    await notifyComplaintSubmitted(complaint, req.user._id)
    emitComplaintEvent('complaint:updated', complaint)
    return res.status(201).json({
      message: 'Complaint submitted successfully.',
      complaint,
    })
  } catch (error) {
    return next(error)
  }
}

const appendComplaintImages = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) {
      return res.status(400).json({ message: 'Invalid complaint ID.' })
    }

    const complaint = await Complaint.findOne(filter).select('_id complaintId citizen images')
    if (!complaint || complaint.citizen.toString() !== req.user._id.toString()) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    const files = req.files || []
    if (!files.length) {
      return res.status(400).json({ message: 'Select at least one image to upload.' })
    }
    if (complaint.images.length + files.length > MAX_COMPLAINT_IMAGES) {
      return res.status(400).json({ message: 'A complaint can contain no more than 5 images.' })
    }

    const updatedComplaint = await appendUploadedImages(
      complaint,
      files,
      'images',
      `civicpulse/complaints/${complaint.complaintId}/reported`,
      { citizen: req.user._id },
    )
    if (!updatedComplaint) {
      return res.status(409).json({
        message: 'The complaint image limit was reached. Refresh and try again.',
      })
    }

    emitComplaintEvent('complaint:updated', updatedComplaint)
    return res.status(200).json({
      message: 'Complaint images uploaded successfully.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

const uploadResolutionImages = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) {
      return res.status(400).json({ message: 'Invalid complaint ID.' })
    }

    const complaint = await Complaint.findOne(filter).select(
      '_id complaintId assignedOfficer resolutionImages',
    )
    if (
      !complaint ||
      complaint.assignedOfficer?.toString() !== req.user._id.toString()
    ) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    const files = req.files || []
    if (!files.length) {
      return res.status(400).json({ message: 'Select at least one resolution image to upload.' })
    }
    if (complaint.resolutionImages.length + files.length > MAX_COMPLAINT_IMAGES) {
      return res
        .status(400)
        .json({ message: 'A complaint can contain no more than 5 resolution images.' })
    }

    const updatedComplaint = await appendUploadedImages(
      complaint,
      files,
      'resolutionImages',
      `civicpulse/complaints/${complaint.complaintId}/resolution`,
      { assignedOfficer: req.user._id },
    )
    if (!updatedComplaint) {
      return res.status(409).json({
        message: 'The resolution image limit was reached. Refresh and try again.',
      })
    }

    emitComplaintEvent('complaint:updated', updatedComplaint)
    return res.status(200).json({
      message: 'Resolution images uploaded successfully.',
      complaint: updatedComplaint,
    })
  } catch (error) {
    return next(error)
  }
}

const listMyComplaints = async (req, res, next) => {
  try {
    const result = await getComplaintPage(req.validatedQuery, {
      citizen: req.user._id,
    })
    return res.status(200).json(result)
  } catch (error) {
    return next(error)
  }
}

const getComplaintById = async (req, res, next) => {
  try {
    const filter = getComplaintIdentifierFilter(req.params.id)
    if (!filter) {
      return res.status(400).json({ message: 'Invalid complaint ID.' })
    }

    const complaint = await Complaint.findOne(filter)
      .populate('citizen', 'name email')
      .populate('assignedOfficer', 'name email role')
      .populate('timeline.updatedBy', 'name role')
      .populate('timeline.assignedOfficer', 'name role')

    if (!complaint) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    const citizenId = complaint.citizen._id || complaint.citizen
    if (
      req.user.role === 'citizen' &&
      citizenId.toString() !== req.user._id.toString()
    ) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    if (
      req.user.role === 'officer' &&
      complaint.assignedOfficer?.toString() !== req.user._id.toString()
    ) {
      return res.status(404).json({ message: 'Complaint not found.' })
    }

    return res.status(200).json({ complaint })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  appendComplaintImages,
  createComplaint,
  getComplaintById,
  listMyComplaints,
  uploadResolutionImages,
}
