// Profile completion: weights sum to 100. ASSUMPTION: the spec names the feature but gives no formula.
const completionScore = (p) => {
  const parts = [
    ['headline', 15, !!p.headline],
    ['skills', 20, (p.skills || []).length > 0],
    ['experience', 10, p.experienceYears !== undefined && p.experienceYears !== null],
    ['education', 15, (p.education || []).length > 0],
    ['resume', 25, (p.resumes || []).length > 0],
    ['expectedCtc', 10, p.expectedCtc !== undefined && p.expectedCtc !== null],
    ['portfolioLinks', 5, (p.portfolioLinks || []).length > 0],
  ];
  return {
    score: parts.reduce((s, [, w, ok]) => s + (ok ? w : 0), 0),
    missing: parts.filter(([, , ok]) => !ok).map(([k]) => k),
  };
};

// Applicant ranking: share of the job's required skills the candidate has (0-100).
// ASSUMPTION: the spec says "ranked applicants" without defining the criterion.
const skillMatchScore = (jobSkills = [], candidateSkills = []) => {
  if (!jobSkills.length) return 0;
  const have = new Set(candidateSkills);
  return Math.round((jobSkills.filter((s) => have.has(s)).length / jobSkills.length) * 100);
};
module.exports = { completionScore, skillMatchScore };
