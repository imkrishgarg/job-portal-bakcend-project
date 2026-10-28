const mongoose = require('mongoose');
// Minimal model: the spec references companyId on User and Job but defines no Company schema.
const companySchema = new mongoose.Schema(
  { name: { type: String, required: true, trim: true } },
  { timestamps: true }
);
module.exports = mongoose.model('Company', companySchema);
