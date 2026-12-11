const express = require('express')
const {
  addProgressNote,
  getOfficerDashboard,
  listAssignedComplaints,
  updateAssignedComplaintStatus,
} = require('../controllers/officerController')
const authorizeRoles = require('../middleware/authorizeRoles')
const { requireAuth } = require('../middleware/authMiddleware')
const requireDatabase = require('../middleware/requireDatabase')
const validateQuery = require('../middleware/validateQuery')
const validateRequest = require('../middleware/validateRequest')
const {
  complaintListQuerySchema,
  complaintNoteSchema,
  officerStatusSchema,
} = require('../validators/complaintValidators')

const router = express.Router()
router.use(requireDatabase, requireAuth, authorizeRoles('officer'))

router.get('/dashboard', getOfficerDashboard)
router.get('/complaints', validateQuery(complaintListQuerySchema), listAssignedComplaints)
router.patch(
  '/complaints/:id/status',
  validateRequest(officerStatusSchema),
  updateAssignedComplaintStatus,
)
router.post(
  '/complaints/:id/notes',
  validateRequest(complaintNoteSchema),
  addProgressNote,
)

module.exports = router
