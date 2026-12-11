const rateLimit = require('express-rate-limit')

const createAiRateLimit = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user._id.toString(),
    message: {
      message: 'AI request limit reached. Please try again in 15 minutes.',
    },
  })

module.exports = createAiRateLimit
