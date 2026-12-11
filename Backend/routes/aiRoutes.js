const express = require('express')
const rateLimit = require('express-rate-limit')
const {
  getCitizenComplaintTracking,
  sendCivicChat,
} = require('../controllers/civicController')
const { assistCitizenWithComplaint } = require('../controllers/aiController')
const createAiRateLimit = require('../middleware/aiRateLimit')
const authorizeRoles = require('../middleware/authorizeRoles')
const { requireAuth } = require('../middleware/authMiddleware')
const requireDatabase = require('../middleware/requireDatabase')
const validateRequest = require('../middleware/validateRequest')
const { aiAssistSchema } = require('../validators/complaintValidators')
const { civicChatSchema } = require('../validators/civicValidators')

const router = express.Router()
const civicChatRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'AI chat limit reached. Please try again later.' },
})

router.post(
  '/chat',
  requireDatabase,
  civicChatRateLimit,
  validateRequest(civicChatSchema),
  sendCivicChat,
)
router.get(
  '/track/:complaintId',
  requireDatabase,
  requireAuth,
  authorizeRoles('citizen'),
  getCitizenComplaintTracking,
)

router.post(
  '/assist',
  requireDatabase,
  requireAuth,
  authorizeRoles('citizen'),
  createAiRateLimit(8),
  validateRequest(aiAssistSchema),
  assistCitizenWithComplaint,
)

module.exports = router
