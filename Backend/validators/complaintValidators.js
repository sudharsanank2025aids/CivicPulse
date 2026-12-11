const { z } = require('zod')
const COMPLAINT_CATEGORIES = require('../config/complaintCategories')
const { COMPLAINT_STATUSES } = require('../config/complaintStatuses')

const textField = (min, max) => z.string().trim().min(min).max(max)

const createComplaintSchema = z
  .object({
    title: textField(5, 120),
    description: textField(20, 5000),
    category: z.enum(COMPLAINT_CATEGORIES),
    address: textField(5, 250),
    area: textField(2, 100),
    city: textField(2, 100),
    district: textField(2, 100),
    state: textField(2, 100),
    pincode: z.string().regex(/^\d{6}$/, 'Pincode must contain exactly 6 digits.'),
    language: z.enum(['en', 'ta']).default('en'),
  })
  .strict()

const complaintListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    category: z.enum(COMPLAINT_CATEGORIES).optional(),
    status: z.enum(COMPLAINT_STATUSES).optional(),
    sort: z.enum(['newest', 'oldest', 'updated', 'status']).default('newest'),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .strict()
  .superRefine((query, context) => {
    if (query.from && query.to && query.from > query.to) {
      context.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'Start date must be before or equal to end date.',
      })
    }
  })

const reviewComplaintSchema = z
  .object({
    status: z.enum(['Under Review', 'Rejected']),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .strict()

const assignComplaintSchema = z
  .object({
    officerId: z.string().regex(/^[a-f\d]{24}$/i, 'Select a valid officer.'),
    department: z.string().trim().max(100).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .strict()

const officerStatusSchema = z
  .object({
    status: z.enum(['In Progress', 'Awaiting Verification', 'Resolved']),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .strict()
  .superRefine((value, context) => {
    if (['Awaiting Verification', 'Resolved'].includes(value.status) && value.notes.length < 5) {
      context.addIssue({
        code: 'custom',
        path: ['notes'],
        message: 'Resolution notes must contain at least 5 characters.',
      })
    }
  })

const resolutionVerificationSchema = z
  .object({
    action: z.enum(['confirm', 'dispute']),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.action === 'dispute' && value.notes.length < 5) {
      context.addIssue({
        code: 'custom',
        path: ['notes'],
        message: 'Please describe why the reported issue is not resolved.',
      })
    }
  })

const disputedResolutionReviewSchema = z
  .object({
    action: z.enum(['approve', 'reopen']),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .strict()

const complaintNoteSchema = z
  .object({
    notes: z.string().trim().min(1).max(500),
  })
  .strict()

const aiReviewSchema = z
  .object({
    category: z.enum(COMPLAINT_CATEGORIES),
    priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
    department: z.string().trim().min(2).max(100),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .strict()

const aiAssistSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().min(20).max(5000),
    category: z.enum(COMPLAINT_CATEGORIES).optional(),
    language: z.enum(['en', 'ta']).default('en'),
  })
  .strict()

module.exports = {
  aiAssistSchema,
  aiReviewSchema,
  assignComplaintSchema,
  complaintNoteSchema,
  complaintListQuerySchema,
  createComplaintSchema,
  disputedResolutionReviewSchema,
  officerStatusSchema,
  resolutionVerificationSchema,
  reviewComplaintSchema,
}
