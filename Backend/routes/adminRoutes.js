const express = require('express')
const { createAnnouncement } = require('../controllers/announcementController')
const {
  createOfficer,
  getDashboard,
  listCitizens,
  listOfficers,
  updateCitizenStatus,
  updateOfficer,
} = require('../controllers/adminController')
const { getAiInsights } = require('../controllers/aiController')
const authorizeRoles = require('../middleware/authorizeRoles')
const { requireAuth } = require('../middleware/authMiddleware')
const requireDatabase = require('../middleware/requireDatabase')
const validateRequest = require('../middleware/validateRequest')
const validateQuery = require('../middleware/validateQuery')
const {
  accountListQuerySchema,
  accountStatusSchema,
  officerCreationSchema,
  officerUpdateSchema,
} = require('../validators/authValidators')
const { announcementSchema } = require('../validators/notificationValidators')
const { getSlaDashboard } = require('../controllers/slaController')
const {
  createPublicAnnouncement,
  listAdminPublicAnnouncements,
  updatePublicAnnouncement,
} = require('../controllers/civicController')
const {
  publicAnnouncementSchema,
  updatePublicAnnouncementSchema,
} = require('../validators/civicValidators')
const { downloadAdminReport, getAdminAnalytics } = require('../controllers/analyticsController')
const { analyticsDateRangeSchema } = require('../validators/analyticsValidators')

const router = express.Router()
router.use(requireDatabase, requireAuth, authorizeRoles('admin'))

router.get('/dashboard', getDashboard)
router.get('/sla', getSlaDashboard)
router.get('/analytics', validateQuery(analyticsDateRangeSchema), getAdminAnalytics)
router.get('/reports/:type', validateQuery(analyticsDateRangeSchema), downloadAdminReport)
router.post('/announcements', validateRequest(announcementSchema), createAnnouncement)
router.post(
  '/public-announcements',
  validateRequest(publicAnnouncementSchema),
  createPublicAnnouncement,
)
router.get('/public-announcements', listAdminPublicAnnouncements)
router.patch(
  '/public-announcements/:id',
  validateRequest(updatePublicAnnouncementSchema),
  updatePublicAnnouncement,
)
router.get('/ai/insights', getAiInsights)
router.get('/officers', listOfficers)
router.post('/officers', validateRequest(officerCreationSchema), createOfficer)
router.patch('/officers/:id', validateRequest(officerUpdateSchema), updateOfficer)
router.get('/citizens', validateQuery(accountListQuerySchema), listCitizens)
router.patch(
  '/citizens/:id/status',
  validateRequest(accountStatusSchema),
  updateCitizenStatus,
)

module.exports = router
