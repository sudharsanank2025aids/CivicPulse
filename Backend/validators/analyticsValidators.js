const { z } = require('zod')

const analyticsDateRangeSchema = z
  .object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    format: z.enum(['csv', 'pdf']).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'Start date must be before or equal to end date.',
      })
    }
  })

module.exports = { analyticsDateRangeSchema }
