const mongoose = require('mongoose');
const { normalizeSkills } = require('../utils/helpers');

const profileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    headline: { type: String, trim: true, default: '' },
    skills: { type: [String], set: normalizeSkills, index: true },
    experienceYears: { type: Number, min: 0, default: 0 },
    education: [{ degree: String, institution: String, year: Number }],
    resumes: [
      {
        fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'FileAsset', required: true },
        url: { type: String, required: true }, // private API path (/api/files/:id), never a public link
        name: String,
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    expectedCtc: { type: Number, min: 0 },
    portfolioLinks: [String],
  },
  { timestamps: true }
);
module.exports = mongoose.model('CandidateProfile', profileSchema);
