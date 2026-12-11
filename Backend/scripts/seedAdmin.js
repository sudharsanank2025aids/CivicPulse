require('dotenv').config()

const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const connectDB = require('../config/db')
const User = require('../models/User')
const { getJwtSecret } = require('../utils/auth')
const { adminSeedSchema } = require('../validators/authValidators')

const seedAdmin = async () => {
  const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = process.env
  const result = adminSeedSchema.safeParse({
    name: ADMIN_NAME,
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  })

  if (!result.success) {
    throw new Error(
      'Set a valid ADMIN_NAME, ADMIN_EMAIL, and an ADMIN_PASSWORD of at least 16 characters in Backend/.env.',
    )
  }

  getJwtSecret()
  await connectDB()

  const existingAdmin = await User.exists({ role: 'admin' })
  if (existingAdmin) {
    throw new Error('An administrator already exists. The seed script only creates the first admin.')
  }

  const existingEmail = await User.exists({ email: result.data.email })
  if (existingEmail) {
    throw new Error('That email is already in use by another account.')
  }

  const password = await bcrypt.hash(result.data.password, 12)
  const admin = await User.create({
    name: result.data.name,
    email: result.data.email,
    password,
    role: 'admin',
  })

  console.log(`Created initial administrator account for ${admin.email}.`)
}

seedAdmin()
  .catch((error) => {
    console.error(`Admin seed failed: ${error.message}`)
    process.exitCode = 1
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
    }
  })
