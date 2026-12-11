const { z } = require('zod')

const nameSchema = z.string().trim().min(2).max(80)
const emailSchema = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((email) => email.toLowerCase())
const passwordSchema = z.string().min(8).max(128)

const citizenRegistrationSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .strict()

const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict()

const officerCreationSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .strict()

const officerUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one officer field to update.',
  })

const accountListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
  })
  .strict()

const accountStatusSchema = z
  .object({ isActive: z.boolean() })
  .strict()

const adminSeedSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: z.string().min(16).max(128),
})

const preferredLanguageSchema = z
  .object({ language: z.enum(['en', 'ta']) })
  .strict()

module.exports = {
  adminSeedSchema,
  accountListQuerySchema,
  accountStatusSchema,
  citizenRegistrationSchema,
  loginSchema,
  officerCreationSchema,
  officerUpdateSchema,
  preferredLanguageSchema,
}
