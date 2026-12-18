const mongoose = require('mongoose');

const stepSchema = new mongoose.Schema(
  {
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
    number: {
      type: Number,
      required: true,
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
    // Nullable in case a workflow_job webhook arrives before its parent workflow_run.
    run: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Run',
      default: null,
      index: true,
    },
    githubRunId: {
      type: Number,
      required: true,
      index: true,
    },
    repo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Repo',
      required: true,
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
      index: true,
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

jobSchema.index({ repo: 1, name: 1, commitSha: 1 });

module.exports = mongoose.model('Job', jobSchema);
