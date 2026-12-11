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

const previousJwtSecret = process.env.JWT_SECRET
process.env.JWT_SECRET = randomBytes(32).toString('hex')
const testMongoUri =
  process.env.CIVICPULSE_PHASE5_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase5_test'
const testPassword = 'CivicPulse-phase5-test-2026!'
const emailPrefix = `phase5-test-${randomUUID()}`
const complaintIds = []
const email = () => `${emailPrefix}-${randomUUID()}@example.test`
const complaintDetails = {
  title: 'Pothole outside the public library',
  description:
    'A large pothole has formed outside the public library and is creating a hazard for road users.',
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
    name: `Phase 5 ${role}`,
    email: email(),
    password: await bcrypt.hash(testPassword, 12),
    role,
  })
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

before(async () => {
  await mongoose.connect(testMongoUri)
  await Complaint.deleteMany({})
  await User.deleteMany({ email: new RegExp(`^${emailPrefix}`) })
})

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Complaint.deleteMany({ _id: { $in: complaintIds } })
    await User.deleteMany({ email: new RegExp(`^${emailPrefix}`) })
    await mongoose.disconnect()
  }
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET
  else process.env.JWT_SECRET = previousJwtSecret
})

describe('Phase 5 admin and officer workflows', () => {
  it('secures dashboards and account management APIs by role', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const officer = await createAccount('officer')
    const complaint = await submitComplaint(citizen.cookie)

    assert.equal((await request(app).get('/api/admin/dashboard')).statusCode, 401)
    assert.equal(
      (await request(app).get('/api/admin/dashboard').set('Cookie', citizen.cookie)).statusCode,
      403,
    )
    assert.equal(
      (await request(app).get('/api/officer/dashboard').set('Cookie', citizen.cookie))
        .statusCode,
      403,
    )
    assert.equal(
      (await request(app).get('/api/admin/officers').set('Cookie', officer.cookie))
        .statusCode,
      403,
    )
    assert.equal(
      (
        await request(app)
          .patch(`/api/admin/complaints/${complaint.complaintId}/assign`)
          .set('Cookie', citizen.cookie)
          .send({ officerId: officer.user.id })
      ).statusCode,
      403,
    )
    assert.equal(
      (await request(app).get('/api/admin/dashboard').set('Cookie', admin.cookie)).statusCode,
      200,
    )
  })

  it('assigns complaints to active officers and records assignment history', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const officer = await createAccount('officer')
    const complaint = await submitComplaint(citizen.cookie)

    const assigned = await request(app)
      .patch(`/api/admin/complaints/${complaint.complaintId}/assign`)
      .set('Cookie', admin.cookie)
      .send({ officerId: officer.user.id, department: 'Roads', notes: 'Crew dispatched.' })
    const invalidAssignment = await request(app)
      .patch(`/api/admin/complaints/${complaint.complaintId}/assign`)
      .set('Cookie', admin.cookie)
      .send({ officerId: new mongoose.Types.ObjectId().toString() })

    assert.equal(assigned.statusCode, 200)
    assert.equal(assigned.body.complaint.status, 'Assigned')
    assert.equal(assigned.body.complaint.assignedOfficer._id, officer.user.id)
    assert.equal(assigned.body.complaint.department, 'Roads')
    assert.equal(assigned.body.complaint.timeline.at(-1).action, 'assigned')
    assert.equal(assigned.body.complaint.timeline.at(-1).notes, 'Crew dispatched.')
    assert.equal(invalidAssignment.statusCode, 400)

    const stored = await Complaint.findById(complaint._id)
    assert.equal(stored.assignedOfficer.toString(), officer.user.id)
    assert.equal(stored.timeline.at(-1).updatedBy.toString(), admin.user.id)

    await User.updateOne({ _id: officer.user.id }, { $set: { isActive: false } })
    const inactiveOfficerAssignment = await request(app)
      .patch(`/api/admin/complaints/${complaint.complaintId}/assign`)
      .set('Cookie', admin.cookie)
      .send({ officerId: officer.user.id })
    assert.equal(inactiveOfficerAssignment.statusCode, 400)
  })

  it('limits officers to assigned complaints and persists status changes and notes', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const officer = await createAccount('officer')
    const otherOfficer = await createAccount('officer')
    const complaint = await submitComplaint(citizen.cookie)

    await request(app)
      .patch(`/api/admin/complaints/${complaint.complaintId}/assign`)
      .set('Cookie', admin.cookie)
      .send({ officerId: officer.user.id })

    const unassignedList = await request(app)
      .get('/api/officer/complaints')
      .set('Cookie', otherOfficer.cookie)
    const hiddenDetail = await request(app)
      .get(`/api/complaints/${complaint.complaintId}`)
      .set('Cookie', otherOfficer.cookie)
    const unauthorizedUpdate = await request(app)
      .patch(`/api/officer/complaints/${complaint.complaintId}/status`)
      .set('Cookie', otherOfficer.cookie)
      .send({ status: 'In Progress' })
    const list = await request(app)
      .get('/api/officer/complaints')
      .set('Cookie', officer.cookie)
    const start = await request(app)
      .patch(`/api/officer/complaints/${complaint.complaintId}/status`)
      .set('Cookie', officer.cookie)
      .send({ status: 'In Progress', notes: 'Inspection started.' })
    const note = await request(app)
      .post(`/api/officer/complaints/${complaint.complaintId}/notes`)
      .set('Cookie', officer.cookie)
      .send({ notes: 'Replacement material is on site.' })
    const resolve = await request(app)
      .patch(`/api/officer/complaints/${complaint.complaintId}/status`)
      .set('Cookie', officer.cookie)
      .send({ status: 'Resolved', notes: 'Road surface repaired.' })
    const invalidTransition = await request(app)
      .patch(`/api/officer/complaints/${complaint.complaintId}/status`)
      .set('Cookie', officer.cookie)
      .send({ status: 'In Progress' })

    assert.equal(unassignedList.body.pagination.total, 0)
    assert.equal(hiddenDetail.statusCode, 404)
    assert.equal(unauthorizedUpdate.statusCode, 404)
    assert.equal(list.body.pagination.total, 1)
    assert.equal(start.statusCode, 200)
    assert.equal(note.statusCode, 200)
    assert.equal(resolve.statusCode, 200)
    assert.equal(resolve.body.complaint.status, 'Awaiting Verification')
    assert.equal(invalidTransition.statusCode, 409)

    const stored = await Complaint.findById(complaint._id)
    assert.equal(stored.status, 'Awaiting Verification')
    assert.deepEqual(
      stored.timeline.slice(-3).map((entry) => entry.action),
      ['status_changed', 'note_added', 'resolution_submitted'],
    )
    assert.ok(stored.resolutionDeadline instanceof Date)
    assert.ok(['met', 'breached'].includes(stored.slaStatus))
    assert.ok(stored.timeline.slice(-3).every((entry) => entry.timestamp instanceof Date))
    assert.ok(stored.timeline.slice(-3).every((entry) => entry.updatedBy.toString() === officer.user.id))
  })

  it('returns MongoDB-backed dashboard counts and supports officer and citizen administration', async () => {
    const admin = await createAccount('admin')
    const citizen = await createAccount('citizen')
    const createdComplaint = await submitComplaint(citizen.cookie)
    const createdOfficerEmail = email()
    const createdOfficer = await request(app)
      .post('/api/admin/officers')
      .set('Cookie', admin.cookie)
      .send({ name: 'New Phase Officer', email: createdOfficerEmail, password: testPassword })
    assert.equal(createdOfficer.statusCode, 201)

    const officerEdit = await request(app)
      .patch(`/api/admin/officers/${createdOfficer.body.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ name: 'Updated Phase Officer' })
    const officerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: createdOfficerEmail, password: testPassword })
    const officerStatus = await request(app)
      .patch(`/api/admin/officers/${createdOfficer.body.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ isActive: false })
    const revokedOfficerSession = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookieFrom(officerLogin))
    const officers = await request(app)
      .get('/api/admin/officers')
      .set('Cookie', admin.cookie)
    const citizenList = await request(app)
      .get('/api/admin/citizens')
      .query({ search: citizen.user.email })
      .set('Cookie', admin.cookie)
    const citizenStatus = await request(app)
      .patch(`/api/admin/citizens/${citizen.user.id}/status`)
      .set('Cookie', admin.cookie)
      .send({ isActive: false })
    const dashboard = await request(app)
      .get('/api/admin/dashboard')
      .set('Cookie', admin.cookie)

    assert.equal(officerEdit.statusCode, 200)
    assert.equal(officerEdit.body.user.name, 'Updated Phase Officer')
    assert.equal(officerStatus.statusCode, 200)
    assert.equal(officerStatus.body.user.isActive, false)
    assert.equal(revokedOfficerSession.statusCode, 401)
    assert.ok(officers.body.officers.some((item) => item._id === createdOfficer.body.user.id))
    assert.equal(citizenList.body.pagination.total, 1)
    assert.equal(citizenStatus.statusCode, 200)
    assert.equal(citizenStatus.body.user.isActive, false)
    const revokedCitizenSession = await request(app)
      .get('/api/auth/me')
      .set('Cookie', citizen.cookie)
    assert.equal(revokedCitizenSession.statusCode, 401)
    assert.equal(
      (await request(app).post('/api/auth/login').send({
        email: citizen.user.email,
        password: testPassword,
      })).statusCode,
      401,
    )
    assert.ok(dashboard.body.stats.citizens >= 1)
    assert.ok(dashboard.body.stats.complaints >= 1)
    assert.ok(dashboard.body.stats.byStatus.Submitted >= 1)
    assert.ok(dashboard.body.recent.some((item) => item.complaintId === createdComplaint.complaintId))
  })
})
