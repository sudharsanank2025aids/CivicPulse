require('dotenv').config()

const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { randomBytes, randomUUID } = require('node:crypto')
const { deflateSync } = require('node:zlib')
const { after, afterEach, before, describe, it } = require('node:test')
const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../app')
const Complaint = require('../models/Complaint')
const User = require('../models/User')
const {
  analyzeComplaintText,
  cloudinaryImageUrl,
} = require('../services/complaintAnalysis')
const { GeminiServiceError, generateJson } = require('../services/geminiClient')
const { getNextComplaintId } = require('../services/complaintIds')
const {
  deleteCloudinaryImages,
  isCloudinaryConfigured,
} = require('../services/cloudinaryImages')

const previousJwtSecret = process.env.JWT_SECRET
const previousGeminiKey = process.env.GEMINI_API_KEY
const previousGeminiModel = process.env.GEMINI_MODEL
process.env.JWT_SECRET = randomBytes(32).toString('hex')

const liveGeminiConfigured = Boolean(
  process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_MODEL?.trim(),
)
const liveImageAnalysisConfigured = liveGeminiConfigured && isCloudinaryConfigured()
const testMongoUri =
  process.env.CIVICPULSE_PHASE6_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase6_test'
const testPassword = 'CivicPulse-phase6-test-2026!'
const emailPrefix = `phase6-test-${randomUUID()}`
const complaintDetails = {
  title: 'Water leaking near the public library',
  description:
    'A continuous water leak is flowing from a broken pipe near the public library entrance and flooding the pedestrian path.',
  category: 'Water Supply',
  address: '12 Library Road',
  area: 'Central Market',
  city: 'Chennai',
  district: 'Chennai',
  state: 'Tamil Nadu',
  pincode: '600001',
}
const email = () => `${emailPrefix}-${randomUUID()}@example.test`
const cookieFrom = (response) => response.headers['set-cookie']?.[0]?.split(';')[0]
const savedComplaintIds = []

const createAdminSession = async () => {
  const user = await User.create({
    name: 'Phase 6 Administrator',
    email: email(),
    password: await bcrypt.hash(testPassword, 12),
    role: 'admin',
  })
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: testPassword })
  assert.equal(login.statusCode, 200)
  return { user, cookie: cookieFrom(login) }
}

const createCitizenSession = async () => {
  const user = await User.create({
    name: 'Phase 6 Citizen',
    email: email(),
    password: await bcrypt.hash(testPassword, 12),
    role: 'citizen',
  })
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: testPassword })
  assert.equal(login.statusCode, 200)
  return { user, cookie: cookieFrom(login) }
}

const createAnalyzedComplaint = async (admin) => {
  const complaint = await Complaint.create({
    ...complaintDetails,
    complaintId: await getNextComplaintId(),
    citizen: admin._id,
    aiAnalysis: {
      status: 'completed',
      summary: 'Water is leaking from a pipe near a pedestrian route.',
      suggestedCategory: 'Water Supply',
      suggestedDepartment: 'Water Services',
      priority: 'High',
      severity: 'High',
      urgency: 'Within 24 hours',
      keywords: ['water leak', 'pedestrian path'],
      recommendedAction: 'Inspect the pipe and isolate the leak.',
      generatedAt: new Date(),
    },
    timeline: [
      {
        action: 'submitted',
        previousStatus: null,
        newStatus: 'Submitted',
        updatedBy: admin._id,
      },
    ],
  })
  savedComplaintIds.push(complaint._id)
  return complaint
}

const createPngImage = () => {
  const crcTable = Array.from({ length: 256 }, (_, index) => {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    return value >>> 0
  })
  const crc32 = (buffer) => {
    let crc = 0xffffffff
    for (const byte of buffer) {
      crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
    }
    return (crc ^ 0xffffffff) >>> 0
  }
  const chunk = (name, data) => {
    const type = Buffer.from(name)
    const contents = Buffer.concat([type, data])
    const length = Buffer.alloc(4)
    const checksum = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    checksum.writeUInt32BE(crc32(contents))
    return Buffer.concat([length, contents, checksum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(1, 0)
  header.writeUInt32BE(1, 4)
  header[8] = 8
  header[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from([0, 40, 120, 200, 255]))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

before(async () => {
  await mongoose.connect(testMongoUri)
  await Complaint.deleteMany({})
  await User.deleteMany({ email: new RegExp(`^${emailPrefix}`) })
})

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Complaint.deleteMany({ _id: { $in: savedComplaintIds } })
    await User.deleteMany({ email: new RegExp(`^${emailPrefix}`) })
    await mongoose.disconnect()
  }
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET
  else process.env.JWT_SECRET = previousJwtSecret
  if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = previousGeminiKey
  if (previousGeminiModel === undefined) delete process.env.GEMINI_MODEL
  else process.env.GEMINI_MODEL = previousGeminiModel
})

describe('Phase 6 Gemini AI integration', () => {
  afterEach(() => {
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = previousGeminiKey
    if (previousGeminiModel === undefined) delete process.env.GEMINI_MODEL
    else process.env.GEMINI_MODEL = previousGeminiModel
  })

  it('returns an explicit configuration error when the server key is missing', async () => {
    const originalKey = process.env.GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY
    try {
      await assert.rejects(
        generateJson([{ role: 'user', parts: [{ text: 'test' }] }]),
        (error) =>
          error instanceof GeminiServiceError &&
          error.statusCode === 503 &&
          error.code === 'GEMINI_NOT_CONFIGURED',
      )
    } finally {
      if (originalKey === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = originalKey
    }
  })

  it('returns an explicit configuration error when the model is missing', async () => {
    const originalKey = process.env.GEMINI_API_KEY
    const originalModel = process.env.GEMINI_MODEL
    process.env.GEMINI_API_KEY = 'test-key-not-used'
    delete process.env.GEMINI_MODEL
    try {
      await assert.rejects(
        generateJson([{ role: 'user', parts: [{ text: 'test' }] }]),
        (error) =>
          error instanceof GeminiServiceError &&
          error.statusCode === 503 &&
          error.code === 'GEMINI_MODEL_NOT_CONFIGURED',
      )
    } finally {
      if (originalKey === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = originalKey
      if (originalModel === undefined) delete process.env.GEMINI_MODEL
      else process.env.GEMINI_MODEL = originalModel
    }
  })

  it('maps Gemini provider rate-limit failures to a safe explicit service error', async () => {
    process.env.GEMINI_API_KEY = 'test-key-not-used'
    process.env.GEMINI_MODEL = 'test-model-not-used'
    const clientFactory = () => ({
      models: {
        generateContent: async () => {
          const error = new Error('provider response')
          error.status = 429
          throw error
        },
      },
    })

    const warnings = []
    const originalWarn = console.warn
    console.warn = (...args) => warnings.push(args)
    try {
      await assert.rejects(
      generateJson([{ role: 'user', parts: [{ text: 'test' }] }], clientFactory),
      (error) =>
        error instanceof GeminiServiceError &&
        error.statusCode === 503 &&
        error.code === 'GEMINI_RATE_LIMITED' &&
        !error.message.includes('provider response'),
      )
    } finally {
      console.warn = originalWarn
    }
    assert.equal(warnings.length, 1)
    assert.deepEqual(warnings[0][1], {
      status: 429,
      code: 'Error',
      classification: 'GEMINI_RATE_LIMITED',
      message: 'AI service is temporarily rate limited. Please try again later.',
    })
  })

  it('distinguishes daily quota exhaustion from transient rate limits', async () => {
    process.env.GEMINI_API_KEY = 'test-key-not-used'
    process.env.GEMINI_MODEL = 'test-model-not-used'
    const clientFactory = (message) => () => ({
      models: {
        generateContent: async () => {
          const error = new Error(message)
          error.status = 429
          throw error
        },
      },
    })

    await assert.rejects(
      generateJson(
        [{ role: 'user', parts: [{ text: 'test' }] }],
        clientFactory(
          'Quota exceeded for generate_content_free_tier_requests. Please retry in 2h1m5s.',
        ),
      ),
      (error) =>
        error instanceof GeminiServiceError &&
        error.code === 'GEMINI_QUOTA_EXHAUSTED' &&
        error.retryAfterSeconds === 7265,
    )

    await assert.rejects(
      generateJson(
        [{ role: 'user', parts: [{ text: 'test' }] }],
        clientFactory('Too many requests. Please retry in 5s.'),
      ),
      (error) =>
        error instanceof GeminiServiceError &&
        error.code === 'GEMINI_RATE_LIMITED' &&
        error.retryAfterSeconds === 5,
    )
  })

  it('maps invalid credentials and unsupported models to distinct safe errors', async () => {
    process.env.GEMINI_API_KEY = 'test-key-not-used'
    process.env.GEMINI_MODEL = 'test-model-not-used'
    const clientFactory = (status, message) => () => ({
      models: {
        generateContent: async () => {
          const error = new Error(message)
          error.status = status
          throw error
        },
      },
    })

    await assert.rejects(
      generateJson(
        [{ role: 'user', parts: [{ text: 'test' }] }],
        clientFactory(400, 'API key not valid. API_KEY_INVALID'),
      ),
      (error) =>
        error instanceof GeminiServiceError &&
        error.code === 'GEMINI_INVALID_CREDENTIALS',
    )

    await assert.rejects(
      generateJson(
        [{ role: 'user', parts: [{ text: 'test' }] }],
        clientFactory(404, 'Model test-model-not-used was not found'),
      ),
      (error) =>
        error instanceof GeminiServiceError &&
        error.code === 'GEMINI_MODEL_UNAVAILABLE',
    )
  })

  it('rejects empty Gemini responses safely', async () => {
    process.env.GEMINI_API_KEY = 'test-key-not-used'
    process.env.GEMINI_MODEL = 'test-model-not-used'
    const clientFactory = () => ({
      models: {
        generateContent: async () => ({ text: '' }),
      },
    })

    await assert.rejects(
      generateJson([{ role: 'user', parts: [{ text: 'test' }] }], clientFactory),
      (error) =>
        error instanceof GeminiServiceError &&
        error.code === 'GEMINI_EMPTY_RESPONSE',
    )
  })

  it('rejects malformed JSON responses safely', async () => {
    const geminiClient = require('../services/geminiClient')
    const originalGenerateJson = geminiClient.generateJson
    const civicChatPath = require.resolve('../services/civicChat')
    geminiClient.generateJson = async () => 'not-json'
    delete require.cache[civicChatPath]

    try {
      const { generateCivicAnswer } = require('../services/civicChat')
      await assert.rejects(
        generateCivicAnswer({
          language: 'en',
          messages: [{ role: 'user', content: 'hi' }],
        }),
        (error) =>
          error instanceof GeminiServiceError &&
          error.code === 'GEMINI_INVALID_RESPONSE',
      )
    } finally {
      geminiClient.generateJson = originalGenerateJson
      delete require.cache[civicChatPath]
    }
  })

  it('rejects invalid or off-domain stored complaint image URLs', () => {
    const complaintId = 'CP-2026-123456'
    assert.throws(
      () =>
        cloudinaryImageUrl(
          {
            publicId: `civicpulse/complaints/${complaintId}/reported/photo`,
            url: 'https://attacker.example/image.jpg',
          },
          complaintId,
        ),
      (error) =>
        error instanceof GeminiServiceError &&
        ['INVALID_CLOUDINARY_IMAGE', 'CLOUDINARY_NOT_CONFIGURED'].includes(error.code),
    )
  })

  it('secures citizen AI assistance and validates the submitted draft', async () => {
    const citizen = await createCitizenSession()
    const invalid = await request(app)
      .post('/api/ai/assist')
      .set('Cookie', citizen.cookie)
      .send({ title: 'short', description: 'too short' })
    assert.equal(invalid.statusCode, 400)

    const missingKey = process.env.GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY
    try {
      const response = await request(app)
        .post('/api/ai/assist')
        .set('Cookie', citizen.cookie)
        .send({
          title: 'Water pipe leaking near library',
          description: complaintDetails.description,
          category: 'Water Supply',
        })
      assert.equal(response.statusCode, 503)
      assert.match(response.body.message, /GEMINI_API_KEY/)
      assert.equal(JSON.stringify(response.body).includes('test-key-not-used'), false)
    } finally {
      if (missingKey === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = missingKey
    }
  })

  it('lets an administrator review and override a stored AI classification', async () => {
    const admin = await createAdminSession()
    const complaint = await createAnalyzedComplaint(admin.user)
    const response = await request(app)
      .patch(`/api/admin/complaints/${complaint.complaintId}/ai-review`)
      .set('Cookie', admin.cookie)
      .send({
        category: 'Drainage',
        priority: 'Critical',
        department: 'Drainage Response',
        notes: 'Water is obstructing the public walkway.',
      })

      it('keeps citizen complaint submission successful and stores the unavailable analysis state', async () => {
        const citizen = await createCitizenSession()
        const originalKey = process.env.GEMINI_API_KEY
        const originalModel = process.env.GEMINI_MODEL
        delete process.env.GEMINI_API_KEY
        try {
          const submitted = await request(app)
            .post('/api/complaints')
            .set('Cookie', citizen.cookie)
            .send(complaintDetails)
          assert.equal(submitted.statusCode, 201)
          assert.equal(submitted.body.complaint.aiAnalysis.status, 'failed')
          assert.equal(submitted.body.complaint.aiAnalysis.failureCode, 'GEMINI_NOT_CONFIGURED')
          savedComplaintIds.push(submitted.body.complaint._id)

          const admin = await createAdminSession()
          const retry = await request(app)
            .post(`/api/admin/complaints/${submitted.body.complaint.complaintId}/analyze`)
            .set('Cookie', admin.cookie)
          assert.equal(retry.statusCode, 503)
          assert.match(retry.body.message, /GEMINI_API_KEY/)
          const stored = await Complaint.findById(submitted.body.complaint._id)
          assert.equal(stored.aiAnalysis.status, 'failed')
        } finally {
          if (originalKey === undefined) delete process.env.GEMINI_API_KEY
          else process.env.GEMINI_API_KEY = originalKey
          if (originalModel === undefined) delete process.env.GEMINI_MODEL
          else process.env.GEMINI_MODEL = originalModel
        }
      })

    assert.equal(response.statusCode, 200)
    assert.equal(response.body.complaint.category, 'Drainage')
    assert.equal(response.body.complaint.priority, 'Critical')
    assert.equal(response.body.complaint.department, 'Drainage Response')
    assert.equal(response.body.complaint.aiAnalysis.reviewedCategory, 'Drainage')
    assert.equal(response.body.complaint.aiAnalysis.reviewedBy._id, admin.user._id.toString())
    assert.equal(response.body.complaint.timeline.at(-1).action, 'ai_reviewed')

    const stored = await Complaint.findById(complaint._id)
    assert.equal(stored.aiAnalysis.reviewedBy.toString(), admin.user._id.toString())
    assert.equal(stored.timeline.at(-1).updatedBy.toString(), admin.user._id.toString())

    const insights = await request(app)
      .get('/api/admin/ai/insights')
      .set('Cookie', admin.cookie)
    assert.equal(insights.statusCode, 200)
    assert.ok(insights.body.stats.analyzed >= 1)
    assert.ok(insights.body.categories.some((item) => item.category === 'Water Supply'))
    assert.ok(insights.body.departments.some((item) => item.department === 'Water Services'))
    assert.ok(insights.body.recommendations.some((item) => item.complaintId === complaint.complaintId))
  })

  it(
    'analyzes complaint text with a real Gemini response',
    { skip: liveGeminiConfigured ? false : 'GEMINI_API_KEY and GEMINI_MODEL are not configured.' },
    async () => {
      const result = await analyzeComplaintText({
        ...complaintDetails,
        location: '12 Library Road, Chennai',
      })
      assert.ok(result.summary.length > 0)
      assert.equal(typeof result.suggestedCategory, 'string')
      assert.ok(result.suggestedDepartment.length > 1)
      assert.ok(['Low', 'Medium', 'High', 'Critical'].includes(result.priority))
      assert.ok(['Low', 'Medium', 'High', 'Critical'].includes(result.severity))
      assert.ok(result.recommendedAction.length > 0)
    },
  )

  it(
    'analyzes and persists complaint text and Cloudinary image results with Gemini',
    {
      skip: liveImageAnalysisConfigured
        ? false
        : 'GEMINI_API_KEY, GEMINI_MODEL, and Cloudinary credentials are required.',
    },
    async () => {
      const citizen = await createCitizenSession()
      const submission = request(app)
        .post('/api/complaints')
        .set('Cookie', citizen.cookie)
      for (const [name, value] of Object.entries(complaintDetails)) {
        submission.field(name, value)
      }
      submission.attach('images', createPngImage(), {
        filename: 'civic-issue.png',
        contentType: 'image/png',
      })
      let complaint
      try {
        const response = await submission
        assert.equal(response.statusCode, 201)
        complaint = response.body.complaint
        savedComplaintIds.push(complaint._id)
        assert.equal(complaint.aiAnalysis.status, 'completed')
        assert.ok(complaint.aiAnalysis.summary.length > 0)
        assert.ok(complaint.aiAnalysis.suggestedDepartment.length > 1)
        assert.equal(complaint.aiAnalysis.imageAnalysis.status, 'completed')
        assert.ok(complaint.aiAnalysis.imageAnalysis.description.length > 0)
        assert.ok(complaint.aiAnalysis.imageAnalysis.analyzedImages > 0)
        assert.ok(['low', 'medium', 'high'].includes(complaint.aiAnalysis.imageAnalysis.confidence))
        const stored = await Complaint.findById(complaint._id)
        assert.equal(stored.aiAnalysis.status, 'completed')
        assert.equal(stored.aiAnalysis.imageAnalysis.status, 'completed')
      } finally {
        if (complaint?.images?.length) await deleteCloudinaryImages(complaint.images)
      }
    },
  )
})
