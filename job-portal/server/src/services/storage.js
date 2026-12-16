// Private file storage. The local driver writes to a directory that is NOT served statically;
// the s3 driver uses a private bucket and short-lived presigned GET URLs.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { Readable } = require('node:stream');
const mongoose = require('mongoose');
const env = require('../config/env');

const localDriver = {
  async put(key, buffer) {
    await fsp.mkdir(env.uploadDir, { recursive: true });
    await fsp.writeFile(path.join(env.uploadDir, path.basename(key)), buffer);
  },
  stream(key) {
    return fs.createReadStream(path.join(env.uploadDir, path.basename(key)));
  },
  read(key) {
    return fsp.readFile(path.join(env.uploadDir, path.basename(key)));
  },
  async presign() {
    return null; // local files are served by the access-controlled API route
  },
};

// The upload route caps files at 2 MB, so each private file fits in one MongoDB document.
const mongoDriver = {
  async available(keys) {
    // Pre-deployment uploads can have metadata but no file in MongoDB.
    const rows = await mongoose.connection.db.collection('resumeContents')
      .find({ _id: { $in: keys } }, { projection: { _id: 1 } }).toArray();
    return new Set(rows.map(row => row._id));
  },
  async put(key, buffer) {
    await mongoose.connection.db.collection('resumeContents').insertOne({ _id: key, data: buffer });
  },
  async read(key) {
    const file = await mongoose.connection.db.collection('resumeContents').findOne({ _id: key }, { promoteBuffers: true });
    if (!file) throw Object.assign(new Error('Resume content missing'), { code: 'ENOENT' });
    return file.data;
  },
  stream(key) {
    return Readable.from([this.read(key)]);
  },
  async presign() {
    return null;
  },
};

const s3Driver = () => {
  const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
  const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
  const client = new S3Client({ region: env.s3.region });
  return {
    async put(key, buffer, mime) {
      await client.send(new PutObjectCommand({ Bucket: env.s3.bucket, Key: key, Body: buffer, ContentType: mime }));
    },
    stream() {
      throw new Error('S3 files are served via presigned URLs');
    },
    async read(key) {
      const out = await client.send(new GetObjectCommand({ Bucket: env.s3.bucket, Key: key }));
      return Buffer.from(await out.Body.transformToByteArray());
    },
    async presign(key, { name, expiresIn }) {
      const cmd = new GetObjectCommand({
        Bucket: env.s3.bucket,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${encodeURIComponent(name)}"`,
      });
      return getSignedUrl(client, cmd, { expiresIn });
    },
  };
};

let driver;
const get = () => {
  if (!driver) {
    if (env.storageDriver === 's3') driver = s3Driver();
    else if (env.storageDriver === 'mongodb') driver = mongoDriver;
    else if (env.storageDriver === 'local') driver = localDriver;
    else throw new Error('Unknown storage driver');
  }
  return driver;
};
// Only check metadata and storage keys. Never read whole files to populate a menu.
async function availableResumeIds(ownerId, resumes) {
  if (!resumes.length) return new Set();
  const driver = get();
  if (!driver.available) return new Set(resumes.map(r => String(r._id)));
  const FileAsset = require('../models/FileAsset');
  const files = await FileAsset.find({ ownerId, _id: { $in: resumes.map(r => r.fileId) } }).select('key').lean();
  const keys = await driver.available(files.map(f => f.key));
  const ids = new Set(files.filter(f => keys.has(f.key)).map(f => String(f._id)));
  return new Set(resumes.filter(r => ids.has(String(r.fileId))).map(r => String(r._id)));
}
module.exports = {
  availableResumeIds,
  put: (...a) => get().put(...a),
  stream: (...a) => get().stream(...a),
  read: (...a) => get().read(...a),
  presign: (...a) => get().presign(...a),
};
