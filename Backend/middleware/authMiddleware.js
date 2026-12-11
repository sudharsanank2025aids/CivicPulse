const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const User = require('../models/User')
const {
  clearAuthCookie,
  getJwtSecret,
  JWT_AUDIENCE,
  JWT_ISSUER,
} = require('../utils/auth')

const requireAuth = async (req, res, next) => {
  const token = req.cookies?.civicpulse_token

  if (!token) {
    return res.status(401).json({ message: 'Please sign in to continue.' })
  }

  let payload

  try {
    payload = jwt.verify(token, getJwtSecret(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    })
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      clearAuthCookie(res)
      return res.status(401).json({ message: 'Your session is invalid or expired.' })
    }

    return next(error)
  }

  if (
    typeof payload === 'string' ||
    !payload.sub ||
    !mongoose.isValidObjectId(payload.sub)
  ) {
    clearAuthCookie(res)
    return res.status(401).json({ message: 'Your session is invalid or expired.' })
  }

  const user = await User.findById(payload.sub).select(
    '_id name email role preferredLanguage isActive createdAt +sessionVersion',
  )

  if (!user || user.isActive === false || payload.sessionVersion !== user.sessionVersion) {
    clearAuthCookie(res)
    return res.status(401).json({ message: 'Your session is no longer active.' })
  }

  req.user = user
  return next()
}

module.exports = { requireAuth }
