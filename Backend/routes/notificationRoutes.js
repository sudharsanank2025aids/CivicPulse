const express = require('express')
const {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} = require('../controllers/notificationController')
const { requireAuth } = require('../middleware/authMiddleware')
const requireDatabase = require('../middleware/requireDatabase')

const router = express.Router()
router.use(requireDatabase, requireAuth)
router.get('/', listNotifications)
router.get('/unread-count', getUnreadCount)
router.patch('/read-all', markAllNotificationsRead)
router.patch('/:id/read', markNotificationRead)

module.exports = router
