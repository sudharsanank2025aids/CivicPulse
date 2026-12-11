const express = require('express')
const {
  appendComplaintImages,
  createComplaint,
  getComplaintById,
  listMyComplaints,
  uploadResolutionImages,
} = require('../controllers/complaintController')
const authorizeRoles = require('../middleware/authorizeRoles')
const { requireAuth } = require('../middleware/authMiddleware')
const requireDatabase = require('../middleware/requireDatabase')
const validateQuery = require('../middleware/validateQuery')
const validateRequest = require('../middleware/validateRequest')
const { complaintImageUpload } = require('../middleware/complaintImageUpload')
const createAiRateLimit = require('../middleware/aiRateLimit')
const { verifyOwnComplaint } = require('../controllers/verificationController')
const {
  complaintListQuerySchema,
  createComplaintSchema,
  resolutionVerificationSchema,
} = require('../validators/complaintValidators')

const router = express.Router()
const requireCitizen = authorizeRoles('citizen')
const complaintAnalysisLimit = createAiRateLimit(10)

router.post(
  '/',
  requireDatabase,
  requireAuth,
  requireCitizen,
  complaintAnalysisLimit,
  complaintImageUpload,
  validateRequest(createComplaintSchema),
  createComplaint,
)
router.post(
  '/:id/images',
  requireDatabase,
  requireAuth,
  requireCitizen,
  complaintImageUpload,
  appendComplaintImages,
)
router.post(
  '/:id/resolution-images',
  requireDatabase,
  requireAuth,
  authorizeRoles('officer'),
  complaintImageUpload,
  uploadResolutionImages,
)
router.get(
  '/',
  requireDatabase,
  requireAuth,
  requireCitizen,
  validateQuery(complaintListQuerySchema),
  listMyComplaints,
)
router.patch(
  '/:id/verification',
  requireDatabase,
  requireAuth,
  requireCitizen,
  validateRequest(resolutionVerificationSchema),
  verifyOwnComplaint,
)
router.get(
  '/my',
  requireDatabase,
  requireAuth,
  requireCitizen,
  validateQuery(complaintListQuerySchema),
  listMyComplaints,
)
router.get(
  '/:id',
  requireDatabase,
  requireAuth,
  authorizeRoles('citizen', 'officer'),
  getComplaintById,
)

module.exports = router
