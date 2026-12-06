const { z } = require('zod');

const createCommentSchema = z.object({
  text: z
    .string({ required_error: 'Comment text is required' })
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(500, 'Comment must be under 500 characters'),
});

const listCommentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().max(1000000).optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

module.exports = { createCommentSchema, listCommentsQuerySchema };
