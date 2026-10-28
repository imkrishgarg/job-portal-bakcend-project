// Central ownership checks. Every resource route goes through these (IDOR prevention).
// Not-found and not-owned both surface as 404 so IDs cannot be probed.
const Job = require('../models/Job');
const Application = require('../models/Application');
const { ROLES } = require('../utils/constants');

const ownedJobOr404 = (jobId, user) => Job.findOne({ _id: jobId, recruiterId: user._id });

// Recruiter may touch an application only if the job it belongs to is theirs.
const recruiterApplicationOr404 = async (applicationId, user) => {
  const app = await Application.findById(applicationId);
  if (!app) return {};
  const job = await Job.findOne({ _id: app.jobId, recruiterId: user._id });
  return job ? { app, job } : {};
};

// File access: owning candidate, or the recruiter who owns a job that has an application using this file.
// ASSUMPTION: admins are not granted resume access (not required by the spec; least privilege).
const canAccessFile = async (user, file) => {
  if (user.role === ROLES.CANDIDATE) return String(file.ownerId) === String(user._id);
  if (user.role === ROLES.RECRUITER) {
    const apps = await Application.find({ resumeFileId: file._id }).select('jobId').lean();
    if (!apps.length) return false;
    return !!(await Job.exists({ _id: { $in: apps.map((a) => a.jobId) }, recruiterId: user._id }));
  }
  return false;
};
module.exports = { ownedJobOr404, recruiterApplicationOr404, canAccessFile };
