const mongoose = require('mongoose');
const { WORK_MODES } = require('../utils/constants');
const { normalizeSkills } = require('../utils/helpers');
const alertSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, trim: true },
    location: { type: String, trim: true },
    workMode: { type: String, enum: WORK_MODES },
    skills: { type: [String], set: normalizeSkills },
  },
  { timestamps: true }
);
module.exports = mongoose.model('JobAlert', alertSchema);
