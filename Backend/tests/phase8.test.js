require('dotenv').config()

const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { randomBytes, randomUUID } = require('node:crypto')
const { after, before, describe, it } = require('node:test')
const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../app')
const Complaint = require('../models/Complaint')
const User = require('../models/User')
const { refreshSlaStatuses } = require('../services/slaMonitor')

const previousJwtSecret = process.env.JWT_SECRET
process.env.JWT_SECRET = randomBytes(32).toString('hex')
const testMongoUri =
  process.env.CIVICPULSE_PHASE8_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase8_test'
const testPassword = 'CivicPulse-phase8-test-2026!'
const emailPrefix = `phase8-test-${randomUUID()}`
const accountIds = []
const complaintIds = []
const email = () => `${emailPrefix}-${randomUUID()}@example.test`
const complaintDetails = {
  title: 'Blocked drainage near public park',
  description:
    'Drainage water is not flowing near the public park and has started collecting on the walking path.',
  category: 'Drainage',
  address: '24 Park Lane',
  area: 'Central Market',
  city: 'Chennai',
  district: 'Chennai',
  state: 'Tamil Nadu',
  pincode: '600001',
}
const cookieFrom = (response) => response.headers['set-cookie']?.[0]?.split(';')[0]

const createAccount = async (role) => {
  const account = await User.create({
    name: `Phase 8 ${role}`,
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

const submitComplaint = async (cookie) => {
  const response = await request(app)
    .post('/api/complaints')
    .set('Cookie', cookie)
    .send(complaintDetails)
  assert.equal(response.statusCode, 201)
  complaintIds.push(response.body.complaint._id)
  return response.body.complaint
}

const assignComplaint = (complaintId, adminCookie, officerId) =>
  request(app)
    .patch(`/api/admin/complaints/${complaintId}/assign`)
    .set('Cookie', adminCookie)
    .send({ officerId, department: 'Drainage' })

const officerStatus = (complaintId, cookie, status, notes) =>
  request(app)
    .patch(`/api/officer/complaints/${complaintId}/status`)
    .set('Cookie', cookie)
    .send({ status, notes })

before(async () => {
  await mongoose.connect(testMongoUri)
})

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Complaint.deleteMany({ _id: { $in: complaintIds } })
    await User.deleteMany({ _id: { $in: accountIds } })
    await mongoose.disconnect()
  }
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET
  else process.env.JWT_SECRET = previousJwtSecret
})

describe('Phase 8 SLA and resolution verification', () => {
  it('requires citizen verification, supports disputes and records admin reopening', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const otherCitizen = await createAccount('citizen')
    const officer = await createAccount('officer')
    const complaint = await submitComplaint(citizen.cookie)

    assert.ok(complaint.submittedAt)
    assert.ok(complaint.resolutionDeadline)
    assert.ok(['active', 'approaching'].includes(complaint.slaStatus))
    const assigned = await assignComplaint(complaint.complaintId, admin.cookie, officer.user.id)
    assert.equal(assigned.statusCode, 200)
    assert.ok(assigned.body.complaint.assignedAt)

    const started = await officerStatus(complaint.complaintId, officer.cookie, 'In Progress', '')
    const resolved = await officerStatus(
      complaint.complaintId,
      officer.cookie,
      'Awaiting Verification',
      'Drain grate cleared and water flow restored.',
    )
    assert.equal(started.statusCode, 200)
    assert.equal(resolved.statusCode, 200)
    assert.equal(resolved.body.complaint.status, 'Awaiting Verification')
    assert.ok(resolved.body.complaint.resolutionSubmittedAt)
    assert.ok(['met', 'breached'].includes(resolved.body.complaint.slaStatus))

    const unauthorized = await request(app)
      .patch(`/api/complaints/${complaint.complaintId}/verification`)
      .set('Cookie', otherCitizen.cookie)
      .send({ action: 'confirm' })
    const missingDisputeNotes = await request(app)
      .patch(`/api/complaints/${complaint.complaintId}/verification`)
      .set('Cookie', citizen.cookie)
      .send({ action: 'dispute' })
    assert.equal(unauthorized.statusCode, 404)
    assert.equal(missingDisputeNotes.statusCode, 400)

    const disputed = await request(app)
      .patch(`/api/complaints/${complaint.complaintId}/verification`)
      .set('Cookie', citizen.cookie)
      .send({ action: 'dispute', notes: 'Water is still pooling at the edge.' })
    assert.equal(disputed.statusCode, 200)
    assert.equal(disputed.body.complaint.status, 'Resolution Disputed')

    const reopened = await request(app)
      .patch(`/api/admin/complaints/${complaint.complaintId}/verification`)
      .set('Cookie', admin.cookie)
      .send({ action: 'reopen', notes: 'Further drainage work is required.' })
    assert.equal(reopened.statusCode, 200)
    assert.equal(reopened.body.complaint.status, 'Reopened')

    await officerStatus(complaint.complaintId, officer.cookie, 'In Progress', '')
    const awaitingAgain = await officerStatus(
      complaint.complaintId,
      officer.cookie,
      'Awaiting Verification',
      'Additional drainage repairs completed.',
    )
    assert.equal(awaitingAgain.statusCode, 200)

    const confirmed = await request(app)
      .patch(`/api/complaints/${complaint.complaintId}/verification`)
      .set('Cookie', citizen.cookie)
      .send({ action: 'confirm' })
    assert.equal(confirmed.statusCode, 200)
    assert.equal(confirmed.body.complaint.status, 'Resolved')
    assert.equal(confirmed.body.complaint.verificationDecision, 'confirmed')
    assert.ok(confirmed.body.complaint.verifiedAt)

    const stored = await Complaint.findById(complaint._id)
    assert.deepEqual(
      stored.timeline.slice(-5).map((entry) => entry.action),
      ['resolution_disputed', 'verification_reviewed', 'status_changed', 'resolution_submitted', 'verification_confirmed'],
    )
    assert.ok(stored.timeline.every((entry) => entry.updatedBy))
    assert.ok(stored.timeline.every((entry) => entry.timestamp instanceof Date))
  })

  it('marks deadline breaches on the server and exposes protected SLA metrics', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const officer = await createAccount('officer')
    const complaint = await submitComplaint(citizen.cookie)
    await assignComplaint(complaint.complaintId, admin.cookie, officer.user.id)
    await Complaint.updateOne(
      { _id: complaint._id },
      {
        $set: {
          status: 'Assigned',
          resolutionDeadline: new Date(Date.now() - 60 * 1000),
          slaStatus: 'active',
        },
      },
    )

    const refresh = await refreshSlaStatuses()
    const stored = await Complaint.findById(complaint._id)
    const dashboard = await request(app).get('/api/admin/sla').set('Cookie', admin.cookie)
    const forbidden = await request(app).get('/api/admin/sla').set('Cookie', citizen.cookie)

    assert.ok(refresh.overdue >= 1)
    assert.equal(stored.slaStatus, 'overdue')
    assert.equal(dashboard.statusCode, 200)
    assert.ok(dashboard.body.stats.overdue >= 1)
    assert.equal(forbidden.statusCode, 403)
  })
})
