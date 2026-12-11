const bcrypt = require('bcryptjs')
const User = require('../models/User')
const {
  clearAuthCookie,
  createAuthToken,
  serializeUser,
  setAuthCookie,
} = require('../utils/auth')
const { disconnectUser } = require('../services/realtime')

const BCRYPT_ROUNDS = 12

const registerCitizen = async (req, res, next) => {
  try {
    const password = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS)
    const user = await User.create({
      name: req.body.name,
      email: req.body.email,
      password,
      role: 'citizen',
    })
    const token = createAuthToken(user)

    setAuthCookie(res, token)
    return res.status(201).json({
      message: 'Citizen account created successfully.',
      user: serializeUser(user),
    })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account with that email already exists.' })
    }

    return next(error)
  }
}

const login = async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email }).select(
      '+password +sessionVersion',
    )
    const passwordMatches =
      user &&
      user.isActive !== false &&
      (await bcrypt.compare(req.body.password, user.password))

    if (!passwordMatches) {
      return res.status(401).json({ message: 'Email or password is incorrect.' })
    }

    const token = createAuthToken(user)
    setAuthCookie(res, token)

    return res.status(200).json({
      message: 'Signed in successfully.',
      user: serializeUser(user),
    })
  } catch (error) {
    return next(error)
  }
}

const logout = async (req, res, next) => {
  try {
    await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } })
    disconnectUser(req.user._id)
    clearAuthCookie(res)
    return res.status(200).json({ message: 'Signed out successfully.' })
  } catch (error) {
    return next(error)
  }
}

const getCurrentUser = (req, res) =>
  res.status(200).json({ user: serializeUser(req.user) })

const updatePreferredLanguage = async (req, res, next) => {
  try {
    req.user.preferredLanguage = req.body.language
    await req.user.save()
    return res.status(200).json({
      message: 'Language preference saved.',
      user: serializeUser(req.user),
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  getCurrentUser,
  login,
  logout,
  registerCitizen,
  updatePreferredLanguage,
}
