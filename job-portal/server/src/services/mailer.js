const nodemailer = require('nodemailer');
const env = require('../config/env');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// With SMTP_HOST configured, mail is really sent. Without it, messages go to an in-memory JSON
// transport (logged, never delivered) so development and tests work without credentials.
const transport = env.smtp.host
  ? nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port, auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined })
  : nodemailer.createTransport({ jsonTransport: true });
const outbox = []; // only populated by the JSON transport; used by tests

const layout = (title, body) => `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>${esc(title)}</h2>${body}<p style="color:#888;font-size:12px">Job Portal</p></div>`;

const templates = {
  stageChange: ({ candidateName, jobTitle, companyName, stage, note }) => ({
    subject: `Your application for ${jobTitle} is now: ${stage}`,
    html: layout('Application update', `<p>Hi ${esc(candidateName)},</p><p>Your application for <b>${esc(jobTitle)}</b> at ${esc(companyName)} has moved to <b>${esc(stage)}</b>.</p>${note ? `<p>Note: ${esc(note)}</p>` : ''}<p><a href="${esc(env.clientUrl)}/candidate/applications">View your applications</a></p>`),
    text: `Hi ${candidateName}, your application for ${jobTitle} at ${companyName} is now: ${stage}.${note ? ` Note: ${note}` : ''}`,
  }),
  jobDecision: ({ recruiterName, jobTitle, approved }) => ({
    subject: `Your job "${jobTitle}" was ${approved ? 'approved' : 'rejected'}`,
    html: layout('Job review result', `<p>Hi ${esc(recruiterName)},</p><p>Your job post <b>${esc(jobTitle)}</b> was ${approved ? 'approved and is now live' : 'rejected by an admin'}.</p>`),
    text: `Hi ${recruiterName}, your job post "${jobTitle}" was ${approved ? 'approved and is now live' : 'rejected'}.`,
  }),
  jobAlert: ({ name, jobTitle, companyName, location, jobId }) => ({
    subject: `New job match: ${jobTitle}`,
    html: layout('A new job matches your alert', `<p>Hi ${esc(name)},</p><p><b>${esc(jobTitle)}</b> at ${esc(companyName)} (${esc(location)}) was just posted.</p><p><a href="${esc(env.clientUrl)}/jobs/${esc(jobId)}">View job</a></p>`),
    text: `Hi ${name}, new job: ${jobTitle} at ${companyName} (${location}).`,
  }),
};

// Mail failures must never fail the API request that triggered them.
const send = async (to, templateName, data) => {
  try {
    const tpl = templates[templateName](data);
    const info = await transport.sendMail({ from: env.smtp.from, to, ...tpl });
    if (!env.smtp.host) outbox.push({ to, template: templateName, subject: tpl.subject, raw: info.message });
    return true;
  } catch (err) {
    console.error('Email send failed:', err.message); // eslint-disable-line no-console
    return false;
  }
};
module.exports = { send, outbox };
