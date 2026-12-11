const { z } = require('zod')

const civicChatSchema = z
  .object({
    language: z.enum(['en', 'ta']).default('en'),
    messages: z
      .array(
        z
          .object({
            role: z.enum(['user', 'assistant']),
            content: z.string().trim().min(1).max(2000),
          })
          .strict(),
      )
      .min(1)
      .max(10)
      .refine((messages) => messages[messages.length - 1].role === 'user', {
        message: 'The latest conversation entry must be a user message.',
      })
      .refine(
        (messages) => messages.reduce((total, item) => total + item.content.length, 0) <= 10000,
        { message: 'Conversation is too long. Start a new conversation.' },
      ),
  })
  .strict()

const publicAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    message: z.string().trim().min(3).max(1000),
    language: z.enum(['en', 'ta']).default('en'),
    isPublished: z.boolean().default(true),
  })
  .strict()

const updatePublicAnnouncementSchema = z
  .object({ isPublished: z.boolean() })
  .strict()

module.exports = {
  civicChatSchema,
  publicAnnouncementSchema,
  updatePublicAnnouncementSchema,
}
