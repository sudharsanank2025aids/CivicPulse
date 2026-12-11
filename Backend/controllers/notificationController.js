const mongoose = require('mongoose')
const Notification = require('../models/Notification')

const listNotifications = async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 20)
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ message: 'Page must be positive and limit must be between 1 and 100.' })
    }

    const filter = { recipient: req.user._id }
    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, readAt: null }),
    ])
    return res.status(200).json({
      notifications,
      unreadCount,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    })
  } catch (error) {
    return next(error)
  }
}

const getUnreadCount = async (req, res, next) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      readAt: null,
    })
    return res.status(200).json({ unreadCount })
  } catch (error) {
    return next(error)
  }
}

const markNotificationRead = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid notification ID.' })
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id, readAt: null },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' },
    )
    if (!notification) {
      const exists = await Notification.exists({
        _id: req.params.id,
        recipient: req.user._id,
      })
      if (!exists) return res.status(404).json({ message: 'Notification not found.' })
      return res.status(200).json({ notification: await Notification.findById(req.params.id) })
    }
    return res.status(200).json({ notification })
  } catch (error) {
    return next(error)
  }
}

const markAllNotificationsRead = async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { recipient: req.user._id, readAt: null },
      { $set: { readAt: new Date() } },
    )
    return res.status(200).json({ markedRead: result.modifiedCount })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
}
