import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Button, Card, ErrorBox, Field, Spinner, inputCls, useLoad } from './ui';

// Shows the result returned by /api/ai/*. Colour = how strong the fit is.
export function AiResult({ analysis }) {
  const s = analysis.matchScore;
  const color = s >= 75 ? 'bg-emerald-500' : s >= 50 ? 'bg-amber-500' : 'bg-red-500';
  const Chips = ({ items, cls }) => items.length ? <div className="flex flex-wrap gap-1">{items.map((x) => <span key={x} className={`rounded px-2 py-0.5 text-xs ${cls}`}>{x}</span>)}</div> : <span className="text-xs text-slate-500">None</span>;
  return (
    <div className="space-y-3 text-sm">
      <div>
        <div className="flex items-end justify-between"><span className="font-semibold">AI match score</span><span className="text-2xl font-bold">{s}%</span></div>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-slate-200"><div className={`h-full ${color}`} style={{ width: `${s}%` }} /></div>
      </div>
      <p>{analysis.summary}</p>
      <div><div className="mb-1 font-medium text-emerald-700">Matched</div><Chips items={analysis.matchedSkills} cls="bg-emerald-100 text-emerald-800" /></div>
      <div><div className="mb-1 font-medium text-red-700">Missing</div><Chips items={analysis.missingSkills} cls="bg-red-100 text-red-800" /></div>
      {analysis.suggestions.length > 0 && <div><div className="mb-1 font-medium">Suggestions</div><ul className="list-disc space-y-1 pl-5">{analysis.suggestions.map((t) => <li key={t}>{t}</li>)}</ul></div>}
      <p className="text-xs text-slate-500">AI-generated guidance based only on resume text. It can be wrong. Treat it as a hint, not a decision.</p>
    </div>
  );
}

// Candidate: check my resume against this job before applying.
export function CandidateAiMatch({ jobId }) {
  const { data, loading } = useLoad(() => api('/api/profile/me'));
  const [resumeId, setResumeId] = useState('');
  const [state, setState] = useState({ busy: false, error: '', analysis: null });
  const resumes = data?.profile.resumes || [];
  const chosen = resumeId || resumes[resumes.length - 1]?._id;

  const run = async () => {
    setState({ busy: true, error: '', analysis: null });
    try {
      const r = await api('/api/ai/resume-match', { method: 'POST', body: { jobId, resumeId: chosen } });
      setState({ busy: false, error: '', analysis: r.analysis });
    } catch (e) { setState({ busy: false, error: e.message, analysis: null }); }
  };

  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">✨ Check my fit with AI</h2>
      <p className="mb-3 text-sm text-slate-600">See how well a resume matches this job and what to improve.</p>
      {loading && <Spinner />}
      {data && resumes.length === 0 && <p className="text-sm">Upload a resume first. <Link className="text-indigo-700 underline" to="/candidate/profile">Go to profile</Link></p>}
      {resumes.length > 0 && (
        <div className="space-y-3">
          <Field label="Resume to analyse">
            <select className={inputCls} value={chosen} onChange={(e) => setResumeId(e.target.value)}>{resumes.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}</select>
          </Field>
          <p className="text-xs text-slate-500">When you click the button, the text of this resume and the job details are sent to OpenAI to produce the analysis. Nothing is saved.</p>
          <Button onClick={run} disabled={state.busy}>{state.busy ? 'Analysing… (up to 30 s)' : 'Analyse my resume'}</Button>
          <ErrorBox error={state.error} />
          {state.analysis && <AiResult analysis={state.analysis} />}
        </div>
      )}
    </Card>
  );
}
