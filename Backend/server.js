require('dotenv').config()

const http = require('node:http')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const { Server } = require('socket.io')
const app = require('./app')
const connectDB = require('./config/db')
const User = require('./models/User')
const { setRealtimeServer } = require('./services/realtime')
const { startSlaMonitor } = require('./services/slaMonitor')
const {
  COOKIE_NAME,
  getJwtSecret,
  JWT_AUDIENCE,
  JWT_ISSUER,
} = require('./utils/auth')

const attachRealtime = (server) => {
  const allowedOrigin = new URL(
    process.env.CLIENT_URL || 'http://localhost:5173',
  ).origin
  const io = new Server(server, {
    cors: {
      origin: allowedOrigin,
      credentials: true,
    },
    allowRequest: (request, callback) => {
      const requestOrigin = request.headers.origin
      callback(null, !requestOrigin || requestOrigin === allowedOrigin)
    },
  })

  io.use(async (socket, next) => {
    const cookieHeader = socket.handshake.headers.cookie || ''
    const tokenPair = cookieHeader.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    if (!tokenPair) return next(new Error('Authentication required.'))

    let payload
    try {
      payload = jwt.verify(tokenPair.slice(COOKIE_NAME.length + 1), getJwtSecret(), {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      })
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        return next(new Error('Authentication required.'))
      }
      return next(error)
    }

    if (typeof payload === 'string' || !mongoose.isValidObjectId(payload.sub)) {
      return next(new Error('Authentication required.'))
    }
    try {
      const user = await User.findById(payload.sub).select(
        '_id role isActive +sessionVersion',
      )
      if (!user || user.isActive === false || payload.sessionVersion !== user.sessionVersion) {
        return next(new Error('Authentication required.'))
      }

      socket.data.user = { id: user._id.toString(), role: user.role }
      socket.data.expiresAt = payload.exp ? payload.exp * 1000 : null
      return next()
    } catch (error) {
      return next(error)
    }
  })

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user.id}`)
    socket.join(`role:${socket.data.user.role}`)
    if (socket.data.expiresAt) {
      const expiryTimer = setTimeout(
        () => socket.disconnect(true),
        Math.max(0, socket.data.expiresAt - Date.now()),
      )
      socket.on('disconnect', () => clearTimeout(expiryTimer))
    }
  })
  setRealtimeServer(io)
  return io
}

const startServer = async () => {
  getJwtSecret()

  if (process.env.MONGO_URI) {
    await connectDB()
    startSlaMonitor()
  } else {
    console.warn(
      'MONGO_URI is not set. Database-backed features are unavailable until MongoDB is configured.',
    )
  }

  const port = process.env.PORT || 5000
  const server = http.createServer(app)
  attachRealtime(server)
  server.listen(port, () => {
    console.log(`CivicPulse API listening on http://localhost:${port}`)
  })
  return server
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`CivicPulse API failed to start: ${error.message}`)
    process.exitCode = 1
  })
}

module.exports = { attachRealtime, startServer }

