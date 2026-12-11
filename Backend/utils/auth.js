const jwt = require('jsonwebtoken')

const COOKIE_NAME = 'civicpulse_token'
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000
const JWT_ISSUER = 'civicpulse-api'
const JWT_AUDIENCE = 'civicpulse-web'

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET

  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.')
  }

  return secret
}

const createAuthToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      sessionVersion: user.sessionVersion || 0,
    },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    },
  )

const getCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production'

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
  }
}

const setAuthCookie = (res, token) => {
  res.cookie(COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: COOKIE_MAX_AGE,
  })
}

const clearAuthCookie = (res) => {
  res.clearCookie(COOKIE_NAME, getCookieOptions())
}

const serializeUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  preferredLanguage: user.preferredLanguage || 'en',
  isActive: user.isActive !== false,
  createdAt: user.createdAt,
})

module.exports = {
  COOKIE_NAME,
  JWT_AUDIENCE,
  JWT_ISSUER,
  clearAuthCookie,
  createAuthToken,
  getCookieOptions,
  getJwtSecret,
  serializeUser,
  setAuthCookie,
}
