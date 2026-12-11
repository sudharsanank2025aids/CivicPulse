const mongoose = require('mongoose')

const requireDatabase = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: 'MongoDB is unavailable. Configure and connect the database first.',
    })
  }

  return next()
}

module.exports = requireDatabase
