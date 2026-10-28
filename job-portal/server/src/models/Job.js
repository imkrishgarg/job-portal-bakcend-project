const mongoose = require('mongoose');
const { JOB_STATUS, WORK_MODES } = require('../utils/constants');
const { normalizeSkills } = require('../utils/helpers');

const jobSchema = new mongoose.Schema(
  {
    recruiterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    skills: { type: [String], set: normalizeSkills },
    location: { type: String, required: true, trim: true },
    workMode: { type: String, enum: WORK_MODES, required: true },
    minExp: { type: Number, min: 0, default: 0 },
    ctcRange: { min: { type: Number, min: 0, default: 0 }, max: { type: Number, min: 0, default: 0 } },
    status: { type: String, enum: Object.values(JOB_STATUS), default: JOB_STATUS.PENDING },
    deadline: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

// Search index design (ESR: Equality, Sort, Range): equality fields first (status, workMode, location),
// then the range field (minExp), with createdAt last to support the default sort.
jobSchema.index({ status: 1, workMode: 1, location: 1, minExp: 1, createdAt: -1 });
// Skills facet: multikey on skills after the always-present equality on status.
jobSchema.index({ status: 1, skills: 1, createdAt: -1 });
// CTC band overlap queries.
jobSchema.index({ status: 1, 'ctcRange.min': 1, 'ctcRange.max': 1 });
// Recruiter dashboards.
jobSchema.index({ recruiterId: 1, createdAt: -1 });
module.exports = mongoose.model('Job', jobSchema);
