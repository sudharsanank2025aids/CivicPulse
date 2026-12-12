require('dotenv').config()

const assert = require('node:assert/strict')
const bcrypt = require('bcryptjs')
const { randomBytes, randomUUID } = require('node:crypto')
const { deflateSync } = require('node:zlib')
const { after, before, describe, it } = require('node:test')
const mongoose = require('mongoose')
const request = require('supertest')
const app = require('../app')
const Complaint = require('../models/Complaint')
const User = require('../models/User')
const {
  deleteCloudinaryImages,
  isCloudinaryConfigured,
} = require('../services/cloudinaryImages')

const previousJwtSecret = process.env.JWT_SECRET
process.env.JWT_SECRET = randomBytes(32).toString('hex')

const testMongoUri =
  process.env.CIVICPULSE_TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/civicpulse_phase2_test'
const testUserFilter = { email: /^phase3-test-/ }
const testPassword = 'CivicPulse-phase3-test-2026!'

const createEmail = () => `phase3-test-${randomUUID()}@example.test`
const complaintDetails = (overrides = {}) => ({
  title: 'Pothole near the community library',
  description:
    'A deep pothole has formed near the library entrance and is making it difficult for vehicles to pass safely.',
  category: 'Road Damage',
  address: '12 Library Road',
  area: 'Central Market',
  city: 'Chennai',
  district: 'Chennai',
  state: 'Tamil Nadu',
  pincode: '600001',
  ...overrides,
})
const getCookie = (response) => response.headers['set-cookie']?.[0]?.split(';')[0]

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

const pngImage = createPngImage()

const createCitizen = async () => {
  const response = await request(app).post('/api/auth/register').send({
    name: 'Phase Three Citizen',
    email: createEmail(),
    password: testPassword,
  })

  assert.equal(response.statusCode, 201)
  return { cookie: getCookie(response), user: response.body.user }
}

const submitComplaint = (cookie, details = complaintDetails()) =>
  request(app).post('/api/complaints').set('Cookie', cookie).send(details)

const submitComplaintWithImage = (cookie, buffer = pngImage) => {
  const uploadRequest = request(app).post('/api/complaints')
  if (cookie) uploadRequest.set('Cookie', cookie)
  Object.entries(complaintDetails()).forEach(([name, value]) => {
    uploadRequest.field(name, value)
  })
  return uploadRequest.attach('images', buffer, {
    filename: 'issue.png',
    contentType: 'image/png',
  })
}

const createAdminSession = async () => {
  const user = await User.create({
    name: 'Phase Three Admin',
    email: createEmail(),
    password: await bcrypt.hash(testPassword, 12),
    role: 'admin',
  })
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: testPassword })

  assert.equal(response.statusCode, 200)
  return { cookie: getCookie(response), user: response.body.user }
}

before(async () => {
  await mongoose.connect(testMongoUri)
  await Complaint.deleteMany({})
  await User.deleteMany(testUserFilter)
})

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Complaint.deleteMany({})
    await User.deleteMany(testUserFilter)
    await mongoose.disconnect()
  }

  if (previousJwtSecret === undefined) {
    delete process.env.JWT_SECRET
  } else {
    process.env.JWT_SECRET = previousJwtSecret
  }
})

describe('complaint management', () => {
  it('creates a MongoDB complaint with a unique public ID and initial timeline', async () => {
    const citizen = await createCitizen()
    const response = await submitComplaint(citizen.cookie)

    assert.equal(response.statusCode, 201)
    assert.match(response.body.complaint.complaintId, /^CP-\d{4}-\d{6,}$/)
    assert.equal(response.body.complaint.status, 'Submitted')
    assert.equal(response.body.complaint.priority, 'Medium')
    assert.equal(response.body.complaint.citizen, citizen.user.id)
    assert.equal(response.body.complaint.timeline.length, 1)
    assert.equal(response.body.complaint.timeline[0].action, 'submitted')
    assert.equal(response.body.complaint.timeline[0].previousStatus, null)
    assert.equal(response.body.complaint.timeline[0].newStatus, 'Submitted')

    const stored = await Complaint.findById(response.body.complaint._id)
    assert.equal(stored.title, complaintDetails().title)
    assert.equal(stored.timeline[0].updatedBy.toString(), citizen.user.id)
  })

  it('allocates distinct complaint IDs for repeated submissions', async () => {
    const citizen = await createCitizen()
    const responses = await Promise.all([
      submitComplaint(citizen.cookie),
      submitComplaint(
        citizen.cookie,
        complaintDetails({ title: 'Broken streetlight outside school' }),
      ),
    ])

    assert.ok(responses.every((response) => response.statusCode === 201))
    assert.notEqual(
      responses[0].body.complaint.complaintId,
      responses[1].body.complaint.complaintId,
    )
  })

  it('rejects missing required fields, invalid categories, and client-supplied ownership or status', async () => {
    const citizen = await createCitizen()
    const missingFields = await submitComplaint(citizen.cookie, {})
    assert.equal(missingFields.statusCode, 400)
    assert.ok(missingFields.body.errors.length > 0)

    const invalidCategory = await submitComplaint(
      citizen.cookie,
      complaintDetails({ category: 'Unlisted category' }),
    )
    assert.equal(invalidCategory.statusCode, 400)

    const massAssignment = await submitComplaint(
      citizen.cookie,
      complaintDetails({
        citizen: new mongoose.Types.ObjectId().toString(),
        status: 'Resolved',
        priority: 'Critical',
      }),
    )
    assert.equal(massAssignment.statusCode, 400)
  })

  it('requires authentication to submit complaints', async () => {
    const response = await request(app)
      .post('/api/complaints')
      .send(complaintDetails())

    assert.equal(response.statusCode, 401)
  })

  it('rejects unsupported image types and files with a mismatched image signature', async () => {
    const citizen = await createCitizen()
    const unsupported = await request(app)
      .post('/api/complaints')
      .set('Cookie', citizen.cookie)
      .attach('images', Buffer.from('not an image'), {
        filename: 'issue.gif',
        contentType: 'image/gif',
      })
    const mismatched = await request(app)
      .post('/api/complaints')
      .set('Cookie', citizen.cookie)
      .attach('images', Buffer.from('<html>not a png</html>'), {
        filename: 'issue.png',
        contentType: 'image/png',
      })

    assert.equal(unsupported.statusCode, 400)
    assert.match(unsupported.body.message, /JPEG, PNG, or WEBP/)
    assert.equal(mismatched.statusCode, 400)
    assert.match(mismatched.body.message, /content does not match/)
  })

  it('rejects oversized image files with a clear size error', async () => {
    const citizen = await createCitizen()
    const response = await request(app)
      .post('/api/complaints')
      .set('Cookie', citizen.cookie)
      .attach('images', Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: 'large.png',
        contentType: 'image/png',
      })

    assert.equal(response.statusCode, 413)
    assert.match(response.body.message, /5 MB or smaller/)
  })

  it('rejects more than five images in one upload', async () => {
    const citizen = await createCitizen()
    const uploadRequest = request(app).post('/api/complaints').set('Cookie', citizen.cookie)
    for (const [name, value] of Object.entries(complaintDetails())) {
      uploadRequest.field(name, value)
    }
    for (let index = 0; index < 6; index += 1) {
      uploadRequest.attach('images', pngImage, {
        filename: `issue-${index}.png`,
        contentType: 'image/png',
      })
    }
    const response = await uploadRequest

    assert.equal(response.statusCode, 400)
    assert.match(response.body.message, /no more than 5 images/)
  })

  it('requires authentication before accepting complaint images', async () => {
    const response = await submitComplaintWithImage(null)

    assert.equal(response.statusCode, 401)
  })

  it('prevents citizens from uploading images to another citizen complaint', async () => {
    const owner = await createCitizen()
    const otherCitizen = await createCitizen()
    const created = await submitComplaint(owner.cookie)
    const response = await request(app)
      .post(`/api/complaints/${created.body.complaint.complaintId}/images`)
      .set('Cookie', otherCitizen.cookie)
      .attach('images', pngImage, { filename: 'issue.png', contentType: 'image/png' })

    assert.equal(response.statusCode, 404)
  })

  it('denies citizen and unassigned officer uploads of resolution images', async () => {
    const citizen = await createCitizen()
    const created = await submitComplaint(citizen.cookie)
    const citizenResponse = await request(app)
      .post(`/api/complaints/${created.body.complaint.complaintId}/resolution-images`)
      .set('Cookie', citizen.cookie)
      .attach('images', pngImage, { filename: 'resolution.png', contentType: 'image/png' })
    const officer = await User.create({
      name: 'Unassigned Phase Three Officer',
      email: createEmail(),
      password: await bcrypt.hash(testPassword, 12),
      role: 'officer',
    })
    const officerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: officer.email, password: testPassword })
    const officerResponse = await request(app)
      .post(`/api/complaints/${created.body.complaint.complaintId}/resolution-images`)
      .set('Cookie', getCookie(officerLogin))
      .attach('images', pngImage, {
        filename: 'resolution.png',
        contentType: 'image/png',
      })

    assert.equal(citizenResponse.statusCode, 403)
    assert.equal(officerResponse.statusCode, 404)
  })

  it(
    'uploads a real image to Cloudinary and stores its returned metadata',
    { skip: isCloudinaryConfigured() ? false : 'Cloudinary credentials are not configured.' },
    async () => {
      const citizen = await createCitizen()
      let uploadedImage
      try {
        const response = await submitComplaintWithImage(citizen.cookie)
        assert.equal(response.statusCode, 201)
        uploadedImage = response.body.complaint.images[0]
        assert.match(uploadedImage.url, /^https:\/\/res\.cloudinary\.com\//)
        assert.ok(uploadedImage.publicId)

        const stored = await Complaint.findById(response.body.complaint._id)
        assert.deepEqual(stored.images[0].toObject(), uploadedImage)
      } finally {
        if (uploadedImage) await deleteCloudinaryImages([uploadedImage])
      }
    },
  )

  it(
    'does not claim image uploads work when Cloudinary is not configured',
    { skip: isCloudinaryConfigured() ? 'Cloudinary credentials are configured.' : false },
    async () => {
      const citizen = await createCitizen()
      const response = await submitComplaintWithImage(citizen.cookie)

      assert.equal(response.statusCode, 503)
      assert.match(response.body.message, /Configure the Cloudinary environment variables/)
    },
  )

  it('limits citizens to their own complaint list and detail pages', async () => {
    const owner = await createCitizen()
    const otherCitizen = await createCitizen()
    const created = await submitComplaint(owner.cookie)
    const complaintId = created.body.complaint.complaintId

    const ownerDetail = await request(app)
      .get(`/api/complaints/${complaintId}`)
      .set('Cookie', owner.cookie)
    const ownerDetailRefresh = await request(app)
      .get(`/api/complaints/${complaintId}`)
      .set('Cookie', owner.cookie)
    const ownerList = await request(app)
      .get('/api/complaints/my')
      .set('Cookie', owner.cookie)
    const otherDetail = await request(app)
      .get(`/api/complaints/${complaintId}`)
      .set('Cookie', otherCitizen.cookie)
    const invalidId = await request(app)
      .get('/api/complaints/not-a-complaint-id')
      .set('Cookie', owner.cookie)
    const otherList = await request(app)
      .get('/api/complaints/my')
      .set('Cookie', otherCitizen.cookie)

    assert.equal(ownerDetail.statusCode, 200)
    assert.equal(ownerDetail.body.complaint.complaintId, complaintId)
    assert.equal(ownerDetailRefresh.statusCode, 200)
    assert.equal(ownerDetailRefresh.body.complaint.complaintId, complaintId)
    assert.equal(ownerList.statusCode, 200)
    assert.ok(
      ownerList.body.complaints.some((item) => item.complaintId === complaintId),
    )
    assert.equal(otherDetail.statusCode, 404)
    assert.equal(invalidId.statusCode, 400)
    assert.equal(otherList.statusCode, 200)
    assert.equal(otherList.body.pagination.total, 0)
  })

  it('allows admins to list and inspect complaints with live database statistics', async () => {
    const citizen = await createCitizen()
    const uniqueTitle = `Admin queue report ${randomUUID()}`
    const created = await submitComplaint(
      citizen.cookie,
      complaintDetails({ title: uniqueTitle }),
    )
    const admin = await createAdminSession()

    const list = await request(app)
      .get('/api/admin/complaints')
      .set('Cookie', admin.cookie)
    const filteredList = await request(app)
      .get('/api/admin/complaints')
      .query({ search: uniqueTitle, category: 'Road Damage', status: 'Submitted' })
      .set('Cookie', admin.cookie)
    const detail = await request(app)
      .get(`/api/admin/complaints/${created.body.complaint.complaintId}`)
      .set('Cookie', admin.cookie)

    assert.equal(list.statusCode, 200)
    assert.ok(list.body.complaints.some((item) => item.complaintId === created.body.complaint.complaintId))
    assert.equal(list.body.stats.total, list.body.stats.byStatus.Submitted)
    assert.equal(filteredList.statusCode, 200)
    assert.equal(filteredList.body.pagination.total, 1)
    assert.equal(filteredList.body.complaints[0].title, uniqueTitle)
    assert.equal(detail.statusCode, 200)
    assert.equal(detail.body.complaint.citizen.email, citizen.user.email)
  })

  it('does not expose unassigned complaints to officers', async () => {
    const citizen = await createCitizen()
    const created = await submitComplaint(citizen.cookie)
    const officer = await User.create({
      name: 'Phase Three Officer',
      email: createEmail(),
      password: await bcrypt.hash(testPassword, 12),
      role: 'officer',
    })
    const officerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: officer.email, password: testPassword })

    const detail = await request(app)
      .get(`/api/complaints/${created.body.complaint.complaintId}`)
      .set('Cookie', getCookie(officerLogin))
    const list = await request(app)
      .get('/api/complaints/my')
      .set('Cookie', getCookie(officerLogin))
    const adminQueue = await request(app)
      .get('/api/admin/complaints')
      .set('Cookie', getCookie(officerLogin))

    assert.equal(detail.statusCode, 404)
    assert.equal(list.statusCode, 403)
    assert.equal(adminQueue.statusCode, 403)
  })

  it('supports search, category/status/date filters, and pagination', async () => {
    const citizen = await createCitizen()
    await submitComplaint(citizen.cookie, complaintDetails())
    await submitComplaint(
      citizen.cookie,
      complaintDetails({
        title: 'Pothole beside the bus station',
        area: 'West Junction',
      }),
    )
    await submitComplaint(
      citizen.cookie,
      complaintDetails({
        title: 'Water supply interruption on Main Street',
        category: 'Water Supply',
      }),
    )

    const filtered = await request(app)
      .get('/api/complaints/my')
      .query({
        search: 'Pothole',
        category: 'Road Damage',
        status: 'Submitted',
        limit: '1',
        page: '1',
      })
      .set('Cookie', citizen.cookie)
    const nextPage = await request(app)
      .get('/api/complaints/my')
      .query({ category: 'Road Damage', from: new Date().toISOString().slice(0, 10), limit: '1', page: '2' })
      .set('Cookie', citizen.cookie)

    assert.equal(filtered.statusCode, 200)
    assert.equal(filtered.body.pagination.total, 2)
    assert.equal(filtered.body.pagination.totalPages, 2)
    assert.equal(filtered.body.complaints.length, 1)
    assert.match(filtered.body.complaints[0].title, /Pothole/i)
    assert.equal(nextPage.statusCode, 200)
    assert.equal(nextPage.body.complaints.length, 1)
  })

  it('allows admins only valid review transitions and records review history', async () => {
    const citizen = await createCitizen()
    const created = await submitComplaint(citizen.cookie)
    const admin = await createAdminSession()
    const complaintId = created.body.complaint.complaintId

    const review = await request(app)
      .patch(`/api/admin/complaints/${complaintId}/status`)
      .set('Cookie', admin.cookie)
      .send({ status: 'Under Review', notes: 'Initial review started.' })
    const invalidTransition = await request(app)
      .patch(`/api/admin/complaints/${complaintId}/status`)
      .set('Cookie', admin.cookie)
      .send({ status: 'Under Review' })

    assert.equal(review.statusCode, 200)
    assert.equal(review.body.complaint.status, 'Under Review')
    assert.equal(review.body.complaint.timeline.length, 2)
    assert.equal(review.body.complaint.timeline[1].previousStatus, 'Submitted')
    assert.equal(review.body.complaint.timeline[1].newStatus, 'Under Review')
    assert.equal(invalidTransition.statusCode, 409)
  })
})
