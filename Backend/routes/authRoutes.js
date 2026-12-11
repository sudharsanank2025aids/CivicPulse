const express = require('express')
const rateLimit = require('express-rate-limit')
const {
  getCurrentUser,
  login,
  logout,
  registerCitizen,
  updatePreferredLanguage,
} = require('../controllers/authController')
const { requireAuth } = require('../middleware/authMiddleware')
const requireDatabase = require('../middleware/requireDatabase')
const validateRequest = require('../middleware/validateRequest')
const {
  citizenRegistrationSchema,
  loginSchema,
  preferredLanguageSchema,
} = require('../validators/authValidators')

const router = express.Router()
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Try again later.' },
})

router.post(
  '/register',
  authRateLimit,
  requireDatabase,
  validateRequest(citizenRegistrationSchema),
  registerCitizen,
)
router.post('/login', authRateLimit, requireDatabase, validateRequest(loginSchema), login)
router.post('/logout', requireDatabase, requireAuth, logout)
router.get('/me', requireDatabase, requireAuth, getCurrentUser)
router.patch(
  '/language',
  requireDatabase,
  requireAuth,
  validateRequest(preferredLanguageSchema),
  updatePreferredLanguage,
)

module.exports = router
