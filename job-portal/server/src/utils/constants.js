const ROLES = { CANDIDATE: 'candidate', RECRUITER: 'recruiter', ADMIN: 'admin' };

// Pipeline stages from the spec: applied, shortlisted, interview, offered, rejected.
const STAGES = ['applied', 'shortlisted', 'interview', 'offered', 'rejected'];

// Permitted transitions. ASSUMPTION: the spec requires server-side enforcement but does not list them.
// Forward-only through the pipeline; rejection allowed from any active stage; rejected is terminal.
const TRANSITIONS = {
  applied: ['shortlisted', 'rejected'],
  shortlisted: ['interview', 'rejected'],
  interview: ['offered', 'rejected'],
  offered: ['rejected'],
  rejected: [],
};

const JOB_STATUS = { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected', CLOSED: 'closed' };
const WORK_MODES = ['onsite', 'remote', 'hybrid'];

module.exports = { ROLES, STAGES, TRANSITIONS, JOB_STATUS, WORK_MODES };
