const { z } = require('zod')

const announcementSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    message: z.string().trim().min(3).max(500),
    audience: z.enum(['citizen', 'officer', 'all']),
  })
  .strict()

module.exports = { announcementSchema }
