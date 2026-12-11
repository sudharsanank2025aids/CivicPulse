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
process.env.JWT_SECRET = randomBytes(32).toString('hex')
const testMongoUri =
  process.env.CIVICPULSE_PHASE7_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase7_test'
const testPassword = 'CivicPulse-phase7-test-2026!'
const emailPrefix = `phase7-test-${randomUUID()}`
const accountIds = []
const complaintIds = []
const email = () => `${emailPrefix}-${randomUUID()}@example.test`
const complaintDetails = {
  title: 'Pothole near the community library',
  description:
    'A large pothole has formed near the community library and is creating a hazard for road users.',
  category: 'Road Damage',
  address: '12 Library Road',
  area: 'Central Market',
  city: 'Chennai',
  district: 'Chennai',
  state: 'Tamil Nadu',
  pincode: '600001',
}
const cookieFrom = (response) => response.headers['set-cookie']?.[0]?.split(';')[0]

const createAccount = async (role) => {
  const account = await User.create({
    name: `Phase 7 ${role}`,
    email: email(),
    password: await bcrypt.hash(testPassword, 12),
    role,
  })
  accountIds.push(account._id)
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: account.email, password: testPassword })
  assert.equal(login.statusCode, 200)
  return { user: login.body.user, cookie: cookieFrom(login) }
}

before(async () => {
  await mongoose.connect(testMongoUri)
})

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Notification.deleteMany({ recipient: { $in: accountIds } })
    await Complaint.deleteMany({ _id: { $in: complaintIds } })
    await User.deleteMany({ _id: { $in: accountIds } })
    await mongoose.disconnect()
  }
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET
  else process.env.JWT_SECRET = previousJwtSecret
})

describe('Phase 7 persistent notifications', () => {
  it('persists relevant complaint notifications and restricts inbox access to its owner', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const officer = await createAccount('officer')
    const otherCitizen = await createAccount('citizen')

    const submitted = await request(app)
      .post('/api/complaints')
      .set('Cookie', citizen.cookie)
      .send(complaintDetails)
    assert.equal(submitted.statusCode, 201)
    complaintIds.push(submitted.body.complaint._id)

    const adminInbox = await request(app)
      .get('/api/notifications')
      .set('Cookie', admin.cookie)
    assert.equal(adminInbox.statusCode, 200)
    assert.ok(adminInbox.body.notifications.some((item) => item.type === 'complaint_submitted'))

    const assignment = await request(app)
      .patch(`/api/admin/complaints/${submitted.body.complaint.complaintId}/assign`)
      .set('Cookie', admin.cookie)
      .send({ officerId: officer.user.id, department: 'Roads' })
    assert.equal(assignment.statusCode, 200)

    const citizenInbox = await request(app)
      .get('/api/notifications')
      .set('Cookie', citizen.cookie)
    const officerInbox = await request(app)
      .get('/api/notifications')
      .set('Cookie', officer.cookie)
    assert.ok(citizenInbox.body.notifications.some((item) => item.type === 'complaint_assigned'))
    assert.ok(officerInbox.body.notifications.some((item) => item.type === 'complaint_assigned'))

    const privateNotificationId = citizenInbox.body.notifications[0]._id
    const unauthorizedRead = await request(app)
      .patch(`/api/notifications/${privateNotificationId}/read`)
      .set('Cookie', otherCitizen.cookie)
    assert.equal(unauthorizedRead.statusCode, 404)

    const marked = await request(app)
      .patch('/api/notifications/read-all')
      .set('Cookie', citizen.cookie)
    assert.equal(marked.statusCode, 200)
    assert.ok(marked.body.markedRead >= 1)
    const unread = await request(app)
      .get('/api/notifications/unread-count')
      .set('Cookie', citizen.cookie)
    assert.equal(unread.body.unreadCount, 0)
    assert.equal(
      await Notification.countDocuments({
        recipient: citizen.user.id,
        complaintId: submitted.body.complaint.complaintId,
        readAt: null,
      }),
      0,
    )
  })

  it('allows admins to announce validated messages to selected roles only', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const officer = await createAccount('officer')
    const citizenAudienceSize = await User.countDocuments({
      role: 'citizen',
      isActive: { $ne: false },
    })
    const invalid = await request(app)
      .post('/api/admin/announcements')
      .set('Cookie', admin.cookie)
      .send({ title: 'Road notice', message: 'Maintenance tomorrow.', audience: 'unknown' })
    const announcement = await request(app)
      .post('/api/admin/announcements')
      .set('Cookie', admin.cookie)
      .send({ title: 'Road notice', message: 'Maintenance tomorrow.', audience: 'citizen' })

    assert.equal(invalid.statusCode, 400)
    assert.equal(announcement.statusCode, 201)
    assert.equal(announcement.body.recipients, citizenAudienceSize)
    assert.equal(
      (await Notification.countDocuments({ recipient: citizen.user.id, type: 'admin_announcement' })),
      1,
    )
    assert.equal(
      (await Notification.countDocuments({ recipient: officer.user.id, type: 'admin_announcement' })),
      0,
    )
  })
})
