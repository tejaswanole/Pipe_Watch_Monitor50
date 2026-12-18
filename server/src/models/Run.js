const mongoose = require('mongoose');

const runSchema = new mongoose.Schema(
  {
    githubRunId: {
      type: Number,
      required: true,
      unique: true,
    },
    repo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Repo',
      required: true,
      index: true,
    },
    workflowName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    branch: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    commitSha: {
      type: String,
      required: true,
      trim: true,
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
    attempt: {
      type: Number,
      default: 1,
    },
    runNumber: {
      type: Number,
      default: null,
    },
    htmlUrl: {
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
    durationMs: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

runSchema.index({ repo: 1, startedAt: -1 });

module.exports = mongoose.model('Run', runSchema);
