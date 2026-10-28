const JobAlert = require('../models/JobAlert');
const User = require('../models/User');
const Company = require('../models/Company');
const mailer = require('./mailer');

const matches = (alert, job) =>
  (!alert.role || job.title.toLowerCase().includes(alert.role.toLowerCase())) &&
  (!alert.location || job.location.toLowerCase() === alert.location.toLowerCase()) &&
  (!alert.workMode || alert.workMode === job.workMode) &&
  (alert.skills || []).every((s) => job.skills.includes(s));

// Called when an admin approves a job: e-mails every candidate whose saved alert matches.
const notifyAlertMatches = async (job) => {
  const company = await Company.findById(job.companyId).lean();
  const sent = new Set();
  for await (const alert of JobAlert.find().lean().cursor()) {
    if (!matches(alert, job) || sent.has(String(alert.userId))) continue;
    const user = await User.findOne({ _id: alert.userId, isActive: true });
    if (!user) continue;
    sent.add(String(user._id));
    await mailer.send(user.email, 'jobAlert', { name: user.name, jobTitle: job.title, companyName: company?.name, location: job.location, jobId: job._id });
  }
  return sent.size;
};
module.exports = { notifyAlertMatches };
