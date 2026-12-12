require('dotenv').config()

const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { randomBytes, randomUUID } = require('node:crypto')
const { after, before, describe, it } = require('node:test')
const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../app')
const User = require('../models/User')

const previousJwtSecret = process.env.JWT_SECRET
process.env.JWT_SECRET = randomBytes(32).toString('hex')

const testMongoUri =
  process.env.CIVICPULSE_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase2_test'
const testAccountFilter = { email: /^phase2-test-/ }
const testPassword = 'CivicPulse-test-password-2026!'

const createEmail = () => `phase2-test-${randomUUID()}@example.test`
const registerCitizen = (email = createEmail(), password = testPassword) =>
  request(app).post('/api/auth/register').send({
    name: 'Test Citizen',
    email,
    password,
  })

const getCookie = (response) => response.headers['set-cookie']?.[0]?.split(';')[0]

before(async () => {
  await mongoose.connect(testMongoUri)
  await User.deleteMany(testAccountFilter)
})

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await User.deleteMany(testAccountFilter)
    await mongoose.disconnect()
  }

  if (previousJwtSecret === undefined) {
    delete process.env.JWT_SECRET
  } else {
    process.env.JWT_SECRET = previousJwtSecret
  }
})

describe('authentication and role access', () => {
  it('registers citizens with a bcrypt hash and an HTTP-only cookie', async () => {
    const email = createEmail()
    const response = await registerCitizen(email)

    assert.equal(response.statusCode, 201)
    assert.equal(response.body.user.role, 'citizen')
    assert.equal(response.body.user.email, email)
    assert.equal(response.body.user.password, undefined)
    assert.match(getCookie(response), /^civicpulse_token=/)
    assert.match(response.headers['set-cookie'][0], /HttpOnly/i)
    assert.match(response.headers['set-cookie'][0], /SameSite=Lax/i)

    const storedUser = await User.findOne({ email }).select('+password')
    assert.notEqual(storedUser.password, testPassword)
    assert.equal(await bcrypt.compare(testPassword, storedUser.password), true)
  })

  it('rejects duplicate email addresses', async () => {
    const email = createEmail()

    assert.equal((await registerCitizen(email)).statusCode, 201)
    const duplicate = await registerCitizen(email)

    assert.equal(duplicate.statusCode, 409)
    assert.match(duplicate.body.message, /already exists/i)
  })

  it('rejects role fields on public registration', async () => {
    const email = createEmail()
    const response = await request(app).post('/api/auth/register').send({
      name: 'Attempted Admin',
      email,
      password: testPassword,
      role: 'admin',
    })

    assert.equal(response.statusCode, 400)
    assert.equal(await User.exists({ email }), null)
  })

  it('rejects credentialed requests from an untrusted origin', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://untrusted.example')
      .send({ email: createEmail(), password: testPassword })

    assert.equal(response.statusCode, 403)
  })

  it('supports valid login, rejects invalid credentials, and returns the current user', async () => {
    const email = createEmail()
    await registerCitizen(email)

    const invalidLogin = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password' })
    assert.equal(invalidLogin.statusCode, 401)

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: testPassword })

    assert.equal(login.statusCode, 200)
    assert.equal(login.body.user.role, 'citizen')
    assert.equal(login.body.user.password, undefined)

    const currentUser = await request(app)
      .get('/api/auth/me')
      .set('Cookie', getCookie(login))
    assert.equal(currentUser.statusCode, 200)
    assert.equal(currentUser.body.user.email, email)
  })

  it('restricts officer creation to admins and allows officer login', async () => {
    const citizenLogin = await registerCitizen()
    const citizenCookie = getCookie(citizenLogin)

    const unauthenticated = await request(app)
      .post('/api/admin/officers')
      .send({ name: 'Officer', email: createEmail(), password: testPassword })
    assert.equal(unauthenticated.statusCode, 401)

    const citizenDenied = await request(app)
      .post('/api/admin/officers')
      .set('Cookie', citizenCookie)
      .send({ name: 'Officer', email: createEmail(), password: testPassword })
    assert.equal(citizenDenied.statusCode, 403)

    const adminEmail = createEmail()
    await User.create({
      name: 'Test Administrator',
      email: adminEmail,
      password: await bcrypt.hash(testPassword, 12),
      role: 'admin',
    })

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: adminEmail, password: testPassword })
    assert.equal(adminLogin.statusCode, 200)

    const officerEmail = createEmail()
    const createOfficer = await request(app)
      .post('/api/admin/officers')
      .set('Cookie', getCookie(adminLogin))
      .send({ name: 'Test Officer', email: officerEmail, password: testPassword })

    assert.equal(createOfficer.statusCode, 201)
    assert.equal(createOfficer.body.user.role, 'officer')
    assert.equal(createOfficer.body.user.password, undefined)

    const storedOfficer = await User.findOne({ email: officerEmail }).select('+password')
    assert.equal(storedOfficer.createdBy.toString(), adminLogin.body.user.id)
    assert.equal(await bcrypt.compare(testPassword, storedOfficer.password), true)

    const officerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: officerEmail, password: testPassword })
    assert.equal(officerLogin.statusCode, 200)
    assert.equal(officerLogin.body.user.role, 'officer')
  })

  it('logs out and denies current-user requests without a session', async () => {
    const login = await registerCitizen()
    const cookie = getCookie(login)
    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie)

    assert.equal(logout.statusCode, 200)
    assert.match(logout.headers['set-cookie'][0], /civicpulse_token=;/)
    assert.equal(
      (await request(app).get('/api/auth/me').set('Cookie', cookie)).statusCode,
      401,
    )
    assert.equal((await request(app).get('/api/auth/me')).statusCode, 401)
  })

  it('rejects invalid and expired session tokens', async () => {
    const registration = await registerCitizen()
    const user = await User.findOne({ email: registration.body.user.email })
    const expiredToken = jwt.sign(
      { sub: user._id.toString(), sessionVersion: user.sessionVersion || 0 },
      process.env.JWT_SECRET,
      {
        expiresIn: -1,
        issuer: 'civicpulse-api',
        audience: 'civicpulse-web',
      },
    )

    const expired = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `civicpulse_token=${expiredToken}`)
    assert.equal(expired.statusCode, 401)

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'civicpulse_token=not-a-jwt')
    assert.equal(invalid.statusCode, 401)
  })
})
