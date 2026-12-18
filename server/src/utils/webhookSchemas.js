const { z } = require('zod');

const RUN_STATUSES = ['queued', 'in_progress', 'completed', 'waiting', 'requested', 'pending'];

const repositorySchema = z.object({
  id: z.number(),
  full_name: z.string().min(1),
  html_url: z.string().optional(),
});

const workflowRunPayloadSchema = z.object({
  action: z.string().optional(),
  repository: repositorySchema,
  workflow_run: z.object({
    id: z.number(),
    name: z.string().min(1),
    head_branch: z.string().nullable().optional(),
    head_sha: z.string().min(1),
    status: z.enum(RUN_STATUSES),
    conclusion: z.string().nullable().optional(),
    run_attempt: z.number().optional(),
    html_url: z.string().optional(),
    run_started_at: z.string().nullable().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  }),
});

const stepSchema = z.object({
  number: z.number(),
  name: z.string(),
  status: z.string().nullable().optional(),
  conclusion: z.string().nullable().optional(),
  started_at: z.string().nullable().optional(),
  completed_at: z.string().nullable().optional(),
});

const workflowJobPayloadSchema = z.object({
  action: z.string().optional(),
  repository: repositorySchema,
  workflow_job: z.object({
    id: z.number(),
    run_id: z.number(),
    workflow_name: z.string().nullable().optional(),
    name: z.string().min(1),
    head_sha: z.string().nullable().optional(),
    head_branch: z.string().nullable().optional(),
    run_attempt: z.number().optional(),
    status: z.enum(RUN_STATUSES),
    conclusion: z.string().nullable().optional(),
    started_at: z.string().nullable().optional(),
    completed_at: z.string().nullable().optional(),
    steps: z.array(stepSchema).optional().default([]),
  }),
});

module.exports = {
  workflowRunPayloadSchema,
  workflowJobPayloadSchema,
};
