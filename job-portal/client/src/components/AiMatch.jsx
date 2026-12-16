import { Meter } from './Insights';
import { Sparkles, ShieldCheck, FileText, Check, CirclePlus, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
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
  const { data, loading, error, reload } = useLoad(() => api('/api/profile/me'));
  const picker = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [resumeId, setResumeId] = useState('');
  const [state, setState] = useState({ busy: false, error: '', analysis: null });
  const all = data?.profile.resumes || [];
  const resumes = all.filter(r => r.available !== false);
  const chosen = resumes.find(r => r._id === resumeId)?._id || resumes.at(-1)?._id;
  const selectResume = id => {
    setResumeId(id);
    setState({ busy: false, error: '', analysis: null });
  };

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setState({ busy: false, error: '', analysis: null });
    try {
      const form = new FormData();
      form.append('resume', file);
      const { resume } = await api('/api/uploads/resume', { method: 'POST', form });
      selectResume(resume._id);
      reload();
    } catch (e) {
      setState({ busy: false, error: e.message, analysis: null });
    } finally {
      setUploading(false);
    }
  };

  const run = async () => {
    setState({ busy: true, error: '', analysis: null });
    try {
      const r = await api('/api/ai/resume-match', { method: 'POST', body: { jobId, resumeId: chosen } });
      setState({ busy: false, error: '', analysis: r.analysis });
    } catch (e) {
      setState({ busy: false, error: e.message, analysis: null });
      if (e.status === 410) reload();
    }
  };

  return (
    <Card className="match">
      <h2 className="section-title"><span><Sparkles size={21}/></span> Check my fit with AI</h2>
      <p className="mb-5 text-sm text-slate-600 leading-6">See how well a resume matches this job and what to improve.</p>
      {loading && <Spinner />}
      {data && !loading && (
        <div className="space-y-3">
          {!chosen && all.length > 0 && <p className="text-sm" role="status">Your profile lists a resume, but the file is missing. Upload it again below. You can keep the same filename.</p>}
          {chosen && (
            <Field label="Resume to analyse">
              <span className="with-icon"><FileText/><select className={inputCls} value={chosen} disabled={state.busy || uploading} onChange={(e) => selectResume(e.target.value)}>{resumes.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}</select></span>
            </Field>
          )}
          <input type="file" hidden accept=".pdf,.docx" ref={picker} onChange={upload} />
          <Button variant="ghost" className="w-full" disabled={uploading || state.busy} onClick={() => picker.current.click()}>
            <Upload size={16}/>{uploading ? 'Uploading…' : chosen ? 'Upload another resume' : 'Upload resume'}
          </Button>
          <p className="text-xs text-slate-500">PDF or DOCX up to 2 MB. Uploads are saved to your profile.</p>
          {chosen && <>
            <Button className="w-full" onClick={run} disabled={state.busy || uploading}><Sparkles size={17}/>{state.busy ? 'Analysing… (up to 30 s)' : 'Analyse my resume'}</Button>
            <p className="privacy"><ShieldCheck size={16}/>When you analyse, the resume text and job details are sent to OpenAI.</p>
          </>}
          {state.analysis && <AiResult analysis={state.analysis} />}
        </div>
      )}
      <ErrorBox error={error || state.error} />
    </Card>
  );
}
