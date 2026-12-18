const { z } = require('zod');

const RUN_STATUSES = ['queued', 'in_progress', 'completed', 'waiting', 'requested', 'pending'];

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const dateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid date format');

const statsFilterQuerySchema = z.object({
  repo: z.string().trim().min(1).optional(),
  branch: z.string().trim().min(1).optional(),
  workflow: z.string().trim().min(1).optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});

const runsQuerySchema = statsFilterQuerySchema.extend({
  status: z.enum(RUN_STATUSES).optional(),
  conclusion: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const runIdParamSchema = z.object({
  githubRunId: z.coerce.number().int().positive('githubRunId must be a positive integer'),
});

module.exports = {
  loginSchema,
  statsFilterQuerySchema,
  runsQuerySchema,
  runIdParamSchema,
};
