// Private file storage. The local driver writes to a directory that is NOT served statically;
// the s3 driver uses a private bucket and short-lived presigned GET URLs.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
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
  if (!driver) driver = env.storageDriver === 's3' ? s3Driver() : localDriver;
  return driver;
};
module.exports = { put: (...a) => get().put(...a), stream: (...a) => get().stream(...a), read: (...a) => get().read(...a), presign: (...a) => get().presign(...a) };
