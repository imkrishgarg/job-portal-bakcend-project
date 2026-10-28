// Short-lived HMAC-signed download grants for the local storage driver.
const crypto = require('crypto');
const env = require('../config/env');

const mac = (fileId, userId, exp) =>
  crypto.createHmac('sha256', env.fileSigningSecret).update(`${fileId}.${userId}.${exp}`).digest('hex');

const sign = (fileId, userId, ttl = env.signedUrlTtlSeconds) => {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  return { exp, uid: String(userId), sig: mac(String(fileId), String(userId), exp) };
};

const verify = (fileId, { uid, exp, sig }) => {
  if (!uid || !exp || !sig) return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(mac(String(fileId), String(uid), exp));
  const given = Buffer.from(String(sig));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
};
module.exports = { sign, verify };
