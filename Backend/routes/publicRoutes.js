const express = require('express')
const {
  getPublicSummary,
  listPublicAnnouncements,
} = require('../controllers/civicController')
const requireDatabase = require('../middleware/requireDatabase')

const router = express.Router()

router.get('/summary', requireDatabase, getPublicSummary)
router.get('/announcements', requireDatabase, listPublicAnnouncements)

module.exports = router
