const mongoose = require('mongoose');
// Metadata record behind GET /api/files/:id. The storage key is never exposed to clients.
const fileSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    key: { type: String, required: true },
    name: { type: String, required: true },
    mime: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { timestamps: true }
);
module.exports = mongoose.model('FileAsset', fileSchema);
