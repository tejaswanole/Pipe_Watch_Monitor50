const mongoose = require('mongoose');

const stepSchema = new mongoose.Schema(
  {
    number: {
      type: Number,
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      default: null,
    },
    conclusion: {
      type: String,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const jobSchema = new mongoose.Schema(
  {
    githubJobId: {
      type: Number,
      required: true,
      unique: true,
    },
    // Stored by numeric githubRunId instead of ObjectId ref so jobs can arrive before workflow_run.
    githubRunId: {
      type: Number,
      required: true,
      index: true,
    },
    repoFullName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    workflowName: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    commitSha: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    branch: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    runAttempt: {
      type: Number,
      default: 1,
    },
    status: {
      type: String,
      enum: ['queued', 'in_progress', 'completed', 'waiting', 'requested', 'pending'],
      required: true,
      index: true,
    },
    conclusion: {
      type: String,
      default: null,
      index: true,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      default: null,
    },
    steps: {
      type: [stepSchema],
      default: [],
    },
  },
  { timestamps: true }
);

jobSchema.index({ repoFullName: 1, name: 1, commitSha: 1 });

module.exports = mongoose.model('Job', jobSchema);
