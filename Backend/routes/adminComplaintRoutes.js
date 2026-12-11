const express = require('express')
const {
  assignComplaint,
  getAllComplaints,
  getComplaintDetails,
  reviewComplaint,
} = require('../controllers/adminComplaintController')
const {
  analyzeComplaintForAdmin,
  reviewAiAnalysis,
} = require('../controllers/aiController')
const authorizeRoles = require('../middleware/authorizeRoles')
const { requireAuth } = require('../middleware/authMiddleware')
const requireDatabase = require('../middleware/requireDatabase')
const validateQuery = require('../middleware/validateQuery')
const validateRequest = require('../middleware/validateRequest')
const {
  aiReviewSchema,
  complaintListQuerySchema,
  reviewComplaintSchema,
  assignComplaintSchema,
  disputedResolutionReviewSchema,
} = require('../validators/complaintValidators')
const createAiRateLimit = require('../middleware/aiRateLimit')
const { reviewDisputedResolution } = require('../controllers/verificationController')

const router = express.Router()
const aiAnalysisLimit = createAiRateLimit(10)
router.use(requireDatabase, requireAuth, authorizeRoles('admin'))

router.get('/', validateQuery(complaintListQuerySchema), getAllComplaints)
router.get('/:id', getComplaintDetails)
router.patch('/:id/assign', validateRequest(assignComplaintSchema), assignComplaint)
router.post('/:id/analyze', aiAnalysisLimit, analyzeComplaintForAdmin)
router.patch('/:id/ai-review', validateRequest(aiReviewSchema), reviewAiAnalysis)
router.patch('/:id/status', validateRequest(reviewComplaintSchema), reviewComplaint)
router.patch(
  '/:id/verification',
  validateRequest(disputedResolutionReviewSchema),
  reviewDisputedResolution,
)

module.exports = router
