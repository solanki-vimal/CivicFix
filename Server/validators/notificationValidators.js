const { z } = require('zod');

const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().max(10000).optional().default(1),
  limit: z.coerce.number().int().positive().max(50).optional().default(10),
});

module.exports = { listNotificationsQuerySchema };
