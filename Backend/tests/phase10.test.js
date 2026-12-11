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
const PublicAnnouncement = require('../models/PublicAnnouncement')
const User = require('../models/User')
const { getNextComplaintId } = require('../services/complaintIds')

const previousJwtSecret = process.env.JWT_SECRET
const previousGeminiKey = process.env.GEMINI_API_KEY
const previousGeminiModel = process.env.GEMINI_MODEL
process.env.JWT_SECRET = randomBytes(32).toString('hex')

const testMongoUri =
  process.env.CIVICPULSE_PHASE10_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase10_test'
const testPassword = 'CivicPulse-phase10-test-2026!'
const emailPrefix = `phase10-test-${randomUUID()}`
const accountIds = []
const complaintIds = []
const announcementIds = []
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
        { complaint: { $in: complaintIds } },
      ],
    })
    await Complaint.deleteMany({ _id: { $in: complaintIds } })
    await PublicAnnouncement.deleteMany({
      $or: [
        { _id: { $in: announcementIds } },
        { createdBy: { $in: accountIds } },
      ],
    })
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

const createSession = async (role) => {
  const user = await User.create({
    name: `Phase 10 ${role}`,
    email: email(),
    password: await bcrypt.hash(testPassword, 12),
    role,
  })
  accountIds.push(user._id)
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: testPassword })
  assert.equal(login.statusCode, 200)
  return { user, cookie: cookieFrom(login) }
}

describe('Phase 10 civic assistant and public portal', () => {
  it('returns an explicit unavailable response when Gemini is not configured', async () => {
    const originalKey = process.env.GEMINI_API_KEY
    const originalModel = process.env.GEMINI_MODEL
    delete process.env.GEMINI_API_KEY
    delete process.env.GEMINI_MODEL
    try {
      const response = await request(app)
        .post('/api/ai/chat')
        .send({
          language: 'en',
          messages: [{ role: 'user', content: 'How do I report a broken street light?' }],
        })
      assert.equal(response.statusCode, 503)
      assert.match(response.body.message, /GEMINI_API_KEY/)
      assert.equal(response.body.answer, undefined)
    } finally {
      if (originalKey === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = originalKey
      if (originalModel === undefined) delete process.env.GEMINI_MODEL
      else process.env.GEMINI_MODEL = originalModel
    }
  })

  it('limits complaint tracking to the authenticated citizen who owns the record', async () => {
    const citizen = await createSession('citizen')
    const otherCitizen = await createSession('citizen')
    const complaint = await Complaint.create({
      complaintId: await getNextComplaintId(),
      title: 'Broken streetlight near public library',
      description: 'The streetlight has not worked for several nights near the public library.',
      category: 'Street Lights',
      address: '12 Library Road',
      area: 'Central Market',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600001',
      citizen: citizen.user._id,
      department: 'Electrical Services',
      status: 'In Progress',
      timeline: [
        {
          action: 'status_changed',
          previousStatus: 'Assigned',
          newStatus: 'In Progress',
          updatedBy: citizen.user._id,
          notes: 'Inspection is in progress.',
        },
      ],
    })
    complaintIds.push(complaint._id)

    const ownerView = await request(app)
      .get(`/api/ai/track/${complaint.complaintId}`)
      .set('Cookie', citizen.cookie)
    assert.equal(ownerView.statusCode, 200)
    assert.equal(ownerView.body.complaint.status, 'In Progress')
    assert.equal(ownerView.body.complaint.department, 'Electrical Services')
    assert.equal(ownerView.body.complaint.latestUpdate.notes, 'Inspection is in progress.')
    assert.equal(JSON.stringify(ownerView.body).includes('Library Road'), false)

    const otherView = await request(app)
      .get(`/api/ai/track/${complaint.complaintId}`)
      .set('Cookie', otherCitizen.cookie)
    assert.equal(otherView.statusCode, 404)
    assert.equal((await request(app).get(`/api/ai/track/${complaint.complaintId}`)).statusCode, 401)
  })

  it('publishes only administrator-authored announcements and exposes aggregated public data', async () => {
    const admin = await createSession('admin')
    const citizen = await createSession('citizen')
    const created = await request(app)
      .post('/api/admin/public-announcements')
      .set('Cookie', admin.cookie)
      .send({
        title: 'Public works notice',
        message: 'A scheduled service notice for residents.',
        language: 'en',
        isPublished: true,
      })
    assert.equal(created.statusCode, 201)
    announcementIds.push(created.body.announcement.id)

    const denied = await request(app)
      .post('/api/admin/public-announcements')
      .set('Cookie', citizen.cookie)
      .send({ title: 'Not allowed', message: 'Citizen announcement.' })
    assert.equal(denied.statusCode, 403)

    const announcements = await request(app).get('/api/public/announcements')
    assert.equal(announcements.statusCode, 200)
    assert.ok(announcements.body.announcements.some((item) => item.title === 'Public works notice'))
    assert.equal(JSON.stringify(announcements.body).includes('createdBy'), false)

    const summary = await request(app).get('/api/public/summary')
    assert.equal(summary.statusCode, 200)
    assert.equal(typeof summary.body.stats.total, 'number')
    assert.ok(Array.isArray(summary.body.categories))
    assert.equal(JSON.stringify(summary.body).includes('Library Road'), false)
    assert.equal(JSON.stringify(summary.body).includes(citizen.user.email), false)

    const unpublished = await request(app)
      .patch(`/api/admin/public-announcements/${created.body.announcement.id}`)
      .set('Cookie', admin.cookie)
      .send({ isPublished: false })
    assert.equal(unpublished.statusCode, 200)
    assert.equal(unpublished.body.announcement.isPublished, false)
  })
})
