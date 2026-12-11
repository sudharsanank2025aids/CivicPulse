const cors = require('cors')
const express = require('express')
const helmet = require('helmet')
const mongoose = require('mongoose')
const cookieParser = require('cookie-parser')
const errorHandler = require('./middleware/errorHandler')
const verifyRequestOrigin = require('./middleware/verifyRequestOrigin')

const app = express()

app.use(helmet())
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  }),
)
app.use('/api', verifyRequestOrigin)
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

app.get('/api/health', (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting']
  const databaseStatus = process.env.MONGO_URI
    ? states[mongoose.connection.readyState] || 'unknown'
    : 'not_configured'

  res.status(200).json({
    service: 'CivicPulse API',
    status: 'ok',
    databaseStatus,
  })
})

app.get('/api/health/ready', (req, res) => {
  const ready = Boolean(process.env.MONGO_URI) && mongoose.connection.readyState === 1
  return res.status(ready ? 200 : 503).json({
    service: 'CivicPulse API',
    status: ready ? 'ready' : 'not_ready',
    databaseStatus: mongoose.connection.readyState === 1 ? 'connected' : 'unavailable',
  })
})

app.use('/api/auth', require('./routes/authRoutes'))
app.use('/api/public', require('./routes/publicRoutes'))
app.use('/api/notifications', require('./routes/notificationRoutes'))
app.use('/api/admin', require('./routes/adminRoutes'))
app.use('/api/officer', require('./routes/officerRoutes'))
app.use('/api/ai', require('./routes/aiRoutes'))
app.use('/api/complaints', require('./routes/complaintRoutes'))
app.use('/api/admin/complaints', require('./routes/adminComplaintRoutes'))
app.use(errorHandler)

module.exports = app

