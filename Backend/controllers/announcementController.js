const { notifyAnnouncement } = require('../services/notifications')

const createAnnouncement = async (req, res, next) => {
  try {
    const notifications = await notifyAnnouncement({
      ...req.body,
      actorId: req.user._id,
    })
    return res.status(201).json({
      message: 'Announcement sent successfully.',
      recipients: notifications.length,
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = { createAnnouncement }
