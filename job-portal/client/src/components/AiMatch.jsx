import { Meter } from './Insights';
import { Sparkles, ShieldCheck, FileText, Check, CirclePlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Button, Card, ErrorBox, Field, Spinner, inputCls, useLoad } from './ui';

// Shows the result returned by /api/ai/*. Colour = how strong the fit is.
export function AiResult({ analysis }) {
  const s = analysis.matchScore;
  const Chips = ({ items, cls }) => items.length ? <div className="flex flex-wrap gap-1">{items.map((x) => <span key={x} className={`rounded px-2 py-0.5 text-xs ${cls}`}>{x}</span>)}</div> : <span className="text-xs text-slate-500">None</span>;
  return (
    <div className="result space-y-4 text-sm">
      <div className="score-summary">
        <Meter label="AI match score" value={s}/>
        <p>{analysis.summary}</p>
      </div>
      <div><div className="mb-2 flex items-center gap-1 font-bold text-emerald-700"><Check size={16}/>Matched</div><Chips items={analysis.matchedSkills} cls="bg-emerald-100 text-emerald-800" /></div>
      <div><div className="mb-2 flex items-center gap-1 font-bold text-red-700"><CirclePlus size={15}/>Missing</div><Chips items={analysis.missingSkills} cls="bg-red-100 text-red-800" /></div>
      {analysis.suggestions.length > 0 && <div><div className="mb-1 font-medium">Suggestions</div><ul className="suggestions">{analysis.suggestions.map((t) => <li key={t}>{t}</li>)}</ul></div>}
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
    <Card className="match">
      <h2 className="section-title"><span><Sparkles size={21}/></span> Check my fit with AI</h2>
      <p className="mb-5 text-sm text-slate-600 leading-6">See how well a resume matches this job and what to improve.</p>
      {loading && <Spinner />}
      {data && resumes.length === 0 && <p className="text-sm">Upload a resume first. <Link className="text-indigo-700 underline" to="/candidate/profile">Go to profile</Link></p>}
      {resumes.length > 0 && (
        <div className="space-y-3">
          <Field label="Resume to analyse">
            <span className="with-icon"><FileText/><select className={inputCls} value={chosen} onChange={(e) => setResumeId(e.target.value)}>{resumes.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}</select></span>
          </Field>
          <Button className="w-full" onClick={run} disabled={state.busy}><Sparkles size={17}/>{state.busy ? 'Analysing… (up to 30 s)' : 'Analyse my resume'}</Button>
          <p className="privacy"><ShieldCheck size={16}/>When you analyse, the resume text and job details are sent to OpenAI. Nothing is saved.</p>
          <ErrorBox error={state.error} />
          {state.analysis && <AiResult analysis={state.analysis} />}
        </div>
      )}
    </Card>
  );
}
