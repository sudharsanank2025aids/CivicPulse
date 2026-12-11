require('dotenv').config()

const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { randomBytes, randomUUID } = require('node:crypto')
const { after, before, describe, it } = require('node:test')
const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../app')
const Complaint = require('../models/Complaint')
const Notification = require('../models/Notification')
const User = require('../models/User')

const previousJwtSecret = process.env.JWT_SECRET
const previousGeminiKey = process.env.GEMINI_API_KEY
const previousGeminiModel = process.env.GEMINI_MODEL
process.env.JWT_SECRET = randomBytes(32).toString('hex')

const testMongoUri =
  process.env.CIVICPULSE_PHASE9_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase9_test'
const testPassword = 'CivicPulse-phase9-test-2026!'
const emailPrefix = `phase9-test-${randomUUID()}`
const accountIds = []
const complaintIds = []
const email = () => `${emailPrefix}-${randomUUID()}@example.test`
const cookieFrom = (response) => response.headers['set-cookie']?.[0]?.split(';')[0]

before(async () => {
  await mongoose.connect(testMongoUri)
})

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Notification.deleteMany({
      $or: [
        { recipient: { $in: accountIds } },
        { complaintId: { $in: complaintIds } },
        { complaint: { $in: complaintIds } },
      ],
    })
    await Complaint.deleteMany({ _id: { $in: complaintIds } })
    await User.deleteMany({ _id: { $in: accountIds } })
    await mongoose.disconnect()
  }
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET
  else process.env.JWT_SECRET = previousJwtSecret
  if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = previousGeminiKey
  if (previousGeminiModel === undefined) delete process.env.GEMINI_MODEL
  else process.env.GEMINI_MODEL = previousGeminiModel
})

const createCitizenSession = async () => {
  const user = await User.create({
    name: 'Phase 9 Citizen',
    email: email(),
    password: await bcrypt.hash(testPassword, 12),
    role: 'citizen',
  })
  accountIds.push(user._id)
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: testPassword })
  assert.equal(login.statusCode, 200)
  return { user, cookie: cookieFrom(login) }
}

describe('Phase 9 language support', () => {
  it('validates and persists an authenticated language preference', async () => {
    const citizen = await createCitizenSession()
    const invalid = await request(app)
      .patch('/api/auth/language')
      .set('Cookie', citizen.cookie)
      .send({ language: 'fr' })
    assert.equal(invalid.statusCode, 400)

    const updated = await request(app)
      .patch('/api/auth/language')
      .set('Cookie', citizen.cookie)
      .send({ language: 'ta' })
    assert.equal(updated.statusCode, 200)
    assert.equal(updated.body.user.preferredLanguage, 'ta')

    const current = await request(app)
      .get('/api/auth/me')
      .set('Cookie', citizen.cookie)
    assert.equal(current.body.user.preferredLanguage, 'ta')
    assert.equal((await User.findById(citizen.user._id)).preferredLanguage, 'ta')
  })

  it('accepts and stores Tamil complaint text without changing its language', async () => {
    const citizen = await createCitizenSession()
    const originalKey = process.env.GEMINI_API_KEY
    const originalModel = process.env.GEMINI_MODEL
    delete process.env.GEMINI_API_KEY
    delete process.env.GEMINI_MODEL
    try {
      const response = await request(app)
        .post('/api/complaints')
        .set('Cookie', citizen.cookie)
        .send({
          title: 'சாலையில் பெரிய பள்ளம் உள்ளது',
          description:
            'நூலக நுழைவாயிலுக்கு அருகில் பெரிய சாலை பள்ளம் உருவாகியுள்ளது. இது பாதசாரிகளுக்கும் வாகன ஓட்டிகளுக்கும் ஆபத்தை ஏற்படுத்துகிறது.',
          category: 'Road Damage',
          address: '12 Library Road',
          area: 'Central Market',
          city: 'Chennai',
          district: 'Chennai',
          state: 'Tamil Nadu',
          pincode: '600001',
          language: 'ta',
        })

      assert.equal(response.statusCode, 201)
      assert.equal(response.body.complaint.language, 'ta')
      assert.equal(response.body.complaint.title, 'சாலையில் பெரிய பள்ளம் உள்ளது')
      assert.equal(response.body.complaint.aiAnalysis.failureCode, 'GEMINI_NOT_CONFIGURED')
      complaintIds.push(response.body.complaint._id)

      const stored = await Complaint.findById(response.body.complaint._id)
      assert.equal(stored.language, 'ta')
      assert.equal(stored.description, response.body.complaint.description)
    } finally {
      if (originalKey === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = originalKey
      if (originalModel === undefined) delete process.env.GEMINI_MODEL
      else process.env.GEMINI_MODEL = originalModel
    }
  })
})
