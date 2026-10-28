const mongoose = require('mongoose');
const { STAGES } = require('../utils/constants');

const applicationSchema = new mongoose.Schema(
  {
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    resumeUrl: { type: String, required: true },
    resumeFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'FileAsset', required: true }, // for access checks
    coverNote: { type: String, default: '', maxlength: 2000 },
    stage: { type: String, enum: STAGES, default: 'applied' },
    stageHistory: [
      {
        stage: { type: String, enum: STAGES },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
        note: String,
      },
    ],
    recruiterNotes: [
      {
        text: { type: String, required: true, maxlength: 2000 },
        authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);
// Duplicate prevention is enforced by the database, not by a racy find-then-insert check.
applicationSchema.index({ jobId: 1, candidateId: 1 }, { unique: true });
applicationSchema.index({ candidateId: 1, createdAt: -1 });
applicationSchema.index({ resumeFileId: 1 });
module.exports = mongoose.model('Application', applicationSchema);
