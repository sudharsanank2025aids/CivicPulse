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
const { getNextComplaintId } = require('../services/complaintIds')

const previousJwtSecret = process.env.JWT_SECRET
process.env.JWT_SECRET = randomBytes(32).toString('hex')

const testMongoUri =
  process.env.CIVICPULSE_PHASE11_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase11_test'
const testPassword = 'CivicPulse-phase11-test-2026!'
const emailPrefix = `phase11-test-${randomUUID()}`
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
        { complaint: { $in: complaintIds } },
      ],
    })
    await Complaint.deleteMany({ _id: { $in: complaintIds } })
    await User.deleteMany({ _id: { $in: accountIds } })
    await mongoose.disconnect()
  }
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET
  else process.env.JWT_SECRET = previousJwtSecret
})

const createSession = async (role) => {
  const user = await User.create({
    name: `Phase 11 ${role}`,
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

describe('Phase 11 analytics and reports', () => {
  it('uses filtered MongoDB data and restricts analytics and reports to administrators', async () => {
    const admin = await createSession('admin')
    const citizen = await createSession('citizen')
    const officer = await createSession('officer')
    const submittedAt = new Date()
    const base = {
      title: '=HYPERLINK("https://example.test","open")',
      description: 'The streetlight has not worked near the library for several nights.',
      category: 'Street Lights',
      address: '12 Private Library Road',
      area: 'Central Market',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600001',
      citizen: citizen.user._id,
      assignedOfficer: officer.user._id,
      department: 'Electrical Services',
      submittedAt,
      createdAt: submittedAt,
      timeline: [],
    }
    const resolved = await Complaint.create({
      ...base,
      complaintId: await getNextComplaintId(),
      status: 'Resolved',
      priority: 'Critical',
      slaStatus: 'met',
      resolutionSubmittedAt: new Date(submittedAt.getTime() + 2 * 60 * 60 * 1000),
      verifiedAt: new Date(),
      verificationDecision: 'confirmed',
    })
    const active = await Complaint.create({
      ...base,
      title: 'Broken streetlight near the station',
      complaintId: await getNextComplaintId(),
      status: 'In Progress',
      priority: 'High',
      slaStatus: 'overdue',
      verificationDecision: 'pending',
    })
    complaintIds.push(resolved._id, active._id)

    const day = submittedAt.toISOString().slice(0, 10)
    const analytics = await request(app)
      .get(`/api/admin/analytics?from=${day}&to=${day}`)
      .set('Cookie', admin.cookie)
    assert.equal(analytics.statusCode, 200)
    assert.equal(analytics.body.stats.total, 2)
    assert.equal(analytics.body.stats.resolved, 1)
    assert.equal(analytics.body.stats.resolutionRate, 50)
    assert.equal(analytics.body.stats.averageResolutionHours, 2)
    assert.equal(analytics.body.stats.overdue, 1)
    assert.ok(analytics.body.categories.some((item) => item._id === 'Street Lights'))
    assert.ok(analytics.body.officers.some((item) => item.name === officer.user.name))
    assert.equal(analytics.body.weekly.length, 1)
    assert.equal(analytics.body.weekly[0].count, 2)

    const citizenDenied = await request(app)
      .get('/api/admin/analytics')
      .set('Cookie', citizen.cookie)
    assert.equal(citizenDenied.statusCode, 403)

    const invalidRange = await request(app)
      .get('/api/admin/analytics?from=2026-12-31&to=2026-01-01')
      .set('Cookie', admin.cookie)
    assert.equal(invalidRange.statusCode, 400)

    const complaintsReport = await request(app)
      .get(`/api/admin/reports/complaints?from=${day}&to=${day}`)
      .set('Cookie', admin.cookie)
    assert.equal(complaintsReport.statusCode, 200)
    assert.match(complaintsReport.headers['content-type'], /text\/csv/)
    assert.match(complaintsReport.text, /"complaintId","title","category"/)
    assert.match(complaintsReport.text, /'=HYPERLINK/)
    assert.equal(complaintsReport.text.includes('Private Library Road'), false)

    for (const type of ['departments', 'officers', 'sla', 'resolutions']) {
      const report = await request(app)
        .get(`/api/admin/reports/${type}?from=${day}&to=${day}`)
        .set('Cookie', admin.cookie)
      assert.equal(report.statusCode, 200, `${type} report`)
      assert.match(report.headers['content-type'], /text\/csv/)
    }

    const pdfReport = await request(app)
      .get(`/api/admin/reports/complaints?from=${day}&to=${day}&format=pdf`)
      .set('Cookie', admin.cookie)
    assert.equal(pdfReport.statusCode, 200)
    assert.match(pdfReport.headers['content-type'], /application\/pdf/)
    assert.match(pdfReport.headers['content-disposition'], /civicpulse-complaints-report\.pdf/)
    assert.equal(pdfReport.body.subarray(0, 4).toString(), '%PDF')

    const pdfDenied = await request(app)
      .get('/api/admin/reports/complaints?format=pdf')
      .set('Cookie', citizen.cookie)
    assert.equal(pdfDenied.statusCode, 403)
  })
})
