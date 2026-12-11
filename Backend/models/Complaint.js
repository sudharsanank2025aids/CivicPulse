const mongoose = require('mongoose')
const COMPLAINT_CATEGORIES = require('../config/complaintCategories')
const { COMPLAINT_STATUSES } = require('../config/complaintStatuses')

const timelineEntrySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        'submitted',
        'status_changed',
        'assigned',
        'note_added',
        'ai_reviewed',
        'resolution_submitted',
        'verification_confirmed',
        'resolution_disputed',
        'verification_reviewed',
      ],
      required: true,
    },
    previousStatus: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: null,
    },
    newStatus: {
      type: String,
      enum: COMPLAINT_STATUSES,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedOfficer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  { _id: false },
)

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, immutable: true },
    publicId: { type: String, required: true, immutable: true },
  },
  { _id: false },
)

const aiImageAnalysisSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['not_requested', 'completed', 'failed'],
      default: 'not_requested',
      required: true,
    },
    description: { type: String, trim: true, maxlength: 1200, default: '' },
    observedIssues: { type: [String], default: [] },
    matchesComplaint: { type: Boolean, default: null },
    mismatchReason: { type: String, trim: true, maxlength: 500, default: '' },
    confidence: {
      type: String,
      enum: ['low', 'medium', 'high', null],
      default: null,
    },
    analyzedImages: { type: Number, min: 0, default: 0 },
    failureCode: { type: String, maxlength: 80, default: '' },
  },
  { _id: false },
)

const aiAnalysisSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['not_requested', 'pending', 'completed', 'failed'],
      default: 'not_requested',
      required: true,
    },
    summary: { type: String, trim: true, maxlength: 500, default: '' },
    suggestedCategory: { type: String, enum: [...COMPLAINT_CATEGORIES, null], default: null },
    suggestedDepartment: { type: String, trim: true, maxlength: 100, default: '' },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical', null],
      default: null,
    },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical', null],
      default: null,
    },
    urgency: {
      type: String,
      enum: ['Routine', 'Within 7 days', 'Within 24 hours', 'Immediate', null],
      default: null,
    },
    keywords: { type: [String], default: [] },
    recommendedAction: { type: String, trim: true, maxlength: 1000, default: '' },
    imageAnalysis: { type: aiImageAnalysisSchema, default: () => ({}) },
    generatedAt: { type: Date, default: null },
    failureCode: { type: String, maxlength: 80, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, trim: true, maxlength: 500, default: '' },
    reviewedCategory: { type: String, enum: [...COMPLAINT_CATEGORIES, null], default: null },
    reviewedPriority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical', null],
      default: null,
    },
    reviewedDepartment: { type: String, trim: true, maxlength: 100, default: '' },
  },
  { _id: false },
)

const complaintSchema = new mongoose.Schema(
  {
    complaintId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      match: /^CP-\d{4}-\d{6,}$/,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 5000,
    },
    category: {
      type: String,
      required: true,
      enum: COMPLAINT_CATEGORIES,
    },
    priority: {
      type: String,
      enum: ['Low', 'Normal', 'Medium', 'High', 'Critical'],
      default: 'Medium',
      required: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 250,
    },
    area: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    district: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    state: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    pincode: {
      type: String,
      required: true,
      match: /^\d{6}$/,
    },
    language: {
      type: String,
      enum: ['en', 'ta'],
      default: 'en',
      required: true,
    },
    citizen: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: 'Submitted',
      required: true,
    },
    submittedAt: { type: Date, default: Date.now },
    assignedAt: { type: Date, default: null },
    resolutionDeadline: { type: Date, default: null },
    slaStatus: {
      type: String,
      enum: ['active', 'approaching', 'overdue', 'met', 'breached', 'not_applicable'],
      default: 'active',
      required: true,
    },
    resolutionSubmittedAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    verificationDecision: {
      type: String,
      enum: ['pending', 'confirmed', 'disputed', 'approved', 'reopened'],
      default: 'pending',
      required: true,
    },
    verificationSubmittedAt: { type: Date, default: null },
    verificationNotes: { type: String, trim: true, maxlength: 500, default: '' },
    assignedOfficer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    aiAnalysis: {
      type: aiAnalysisSchema,
      default: () => ({}),
    },
    images: {
      type: [imageSchema],
      default: [],
    },
    resolutionImages: {
      type: [imageSchema],
      default: [],
    },
    timeline: {
      type: [timelineEntrySchema],
      default: [],
    },
  },
  { timestamps: true },
)

complaintSchema.index({ citizen: 1, createdAt: -1 })
complaintSchema.index({ status: 1, createdAt: -1 })
complaintSchema.index({ category: 1, status: 1, createdAt: -1 })
complaintSchema.index({ assignedOfficer: 1, status: 1, createdAt: -1 })
complaintSchema.index({ slaStatus: 1, resolutionDeadline: 1 })
complaintSchema.index({ createdAt: -1 })

module.exports = mongoose.model('Complaint', complaintSchema)
