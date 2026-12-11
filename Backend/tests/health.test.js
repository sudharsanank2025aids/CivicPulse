const assert = require('node:assert/strict')
const { after, describe, it } = require('node:test')

const originalMongoUri = process.env.MONGO_URI
delete process.env.MONGO_URI

const request = require('supertest')
const app = require('../app')

after(() => {
  if (originalMongoUri === undefined) {
    delete process.env.MONGO_URI
  } else {
    process.env.MONGO_URI = originalMongoUri
  }
})

describe('API health check', () => {
  it('reports API availability and missing MongoDB configuration', async () => {
    const response = await request(app).get('/api/health')

    assert.equal(response.statusCode, 200)
    assert.equal(response.body.service, 'CivicPulse API')
    assert.equal(response.body.status, 'ok')
    assert.equal(response.body.databaseStatus, 'not_configured')
  })

  it('reports the service as not ready until MongoDB is configured and connected', async () => {
    const response = await request(app).get('/api/health/ready')
    assert.equal(response.statusCode, 503)
    assert.equal(response.body.status, 'not_ready')
  })

  it('does not claim authentication works when MongoDB is unavailable', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Test Citizen',
      email: 'test@example.test',
      password: 'a-valid-test-password',
    })

    assert.equal(response.statusCode, 503)
    assert.match(response.body.message, /MongoDB is unavailable/)
  })
})

