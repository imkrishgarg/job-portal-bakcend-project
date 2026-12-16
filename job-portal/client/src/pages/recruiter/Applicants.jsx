import { Sparkles, Download } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, openResume } from '../../api';
import { useToast } from '../../store';
import { Badge, Button, Card, Empty, ErrorBox, Pager, Spinner, inputCls, useLoad } from '../../components/ui';
import { AiResult } from '../../components/AiMatch';

// Mirrors the server's permitted transitions (the server is the source of truth and re-validates).
const NEXT = { applied: ['shortlisted', 'rejected'], shortlisted: ['interview', 'rejected'], interview: ['offered', 'rejected'], offered: ['rejected'], rejected: [] };
const STAGES = ['', 'applied', 'shortlisted', 'interview', 'offered', 'rejected'];

export default function Applicants() {
  const { id } = useParams();
  const show = useToast((s) => s.show);
  const [stage, setStage] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api(`/api/jobs/${id}/applicants?page=${page}${stage ? `&stage=${stage}` : ''}`), [id, stage, page]);

  const move = async (appId, next) => {
    const note = window.prompt(`Optional note for the candidate (moving to "${next}"):`, '');
    if (note === null) return;
    try { await api(`/api/applications/${appId}/stage`, { method: 'PATCH', body: { stage: next, ...(note && { note }) } }); show(`Moved to ${next}`, 'success'); reload(); } catch (e) { show(e.message, 'error'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Link to="/recruiter" className="text-sm text-indigo-700">← Dashboard</Link><h1 className="text-xl font-semibold">Applicants{data ? ` · ${data.job.title}` : ''}</h1></div>
        <select className={`${inputCls} w-auto`} value={stage} onChange={(e) => { setStage(e.target.value); setPage(1); }}>
          {STAGES.map((s) => <option key={s} value={s}>{s ? `Stage: ${s}` : 'All stages'}</option>)}
        </select>
      </div>
      <ErrorBox error={error} />
      {loading && <Spinner />}
      {data?.data.length === 0 && <Empty>No applicants{stage ? ` in "${stage}"` : ''}.</Empty>}
      {data?.data.map((a) => <ApplicantCard key={a.id} a={a} jobSkills={data.job.skills} onMove={move} onChanged={reload} />)}
      {data && <Pager page={data.page} totalPages={data.totalPages} onChange={setPage} />}
    </div>
  );
}

function ApplicantCard({ a, jobSkills, onMove, onChanged }) {
  const show = useToast((s) => s.show);
  const [note, setNote] = useState('');
  const [ai, setAi] = useState({ busy: false, error: '', analysis: null });
  const c = a.candidate;
  const runAi = async () => {
    setAi({ busy: true, error: '', analysis: null });
    try { setAi({ busy: false, error: '', analysis: (await api(`/api/ai/applications/${a.id}/match`, { method: 'POST' })).analysis }); } catch (e) { setAi({ busy: false, error: e.message, analysis: null }); }
  };
  const addNote = async () => {
    if (!note.trim()) return;
    try { await api(`/api/applications/${a.id}/notes`, { method: 'POST', body: { text: note } }); setNote(''); onChanged(); } catch (e) { show(e.message, 'error'); }
  };
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.name}</span><Badge value={a.stage} /><span className="rounded bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">{a.matchScore}% skill match</span></div>
          <div className="text-sm text-slate-600">{c.headline} · {c.experienceYears ?? 0} yrs · {c.email}</div>
          <div className="mt-1 flex flex-wrap gap-1">{c.skills.map((s) => <span key={s} className={`rounded px-2 py-0.5 text-xs ${jobSkills.includes(s) ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100'}`}>{s}</span>)}</div>
          {c.portfolioLinks.length > 0 && <div className="mt-1 text-xs">{c.portfolioLinks.map((l) => <a key={l} className="mr-2 text-indigo-700 underline" href={l} target="_blank" rel="noreferrer noopener">{l}</a>)}</div>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <Button variant="ghost" onClick={() => openResume(a.resumeUrl).catch((e) => show(e.message, 'error'))}><Download size={16}/>Download resume</Button>
          <Button variant="ghost" disabled={ai.busy} onClick={runAi}><Sparkles size={16}/>{ai.busy ? 'Analysing…' : 'AI fit analysis'}</Button>
          <div className="flex flex-wrap justify-end gap-2">
            {NEXT[a.stage].map((n) => <Button key={n} variant={n === 'rejected' ? 'danger' : 'success'} onClick={() => onMove(a.id, n)}>{n === 'rejected' ? 'Reject' : `Move to ${n}`}</Button>)}
          </div>
        </div>
      </div>
      {(ai.error || ai.analysis) && <div className="mt-3 rounded border border-indigo-100 bg-indigo-50 p-3"><ErrorBox error={ai.error} />{ai.analysis && <AiResult analysis={ai.analysis} />}</div>}
      {a.coverNote && <p className="mt-3 rounded bg-slate-50 p-2 text-sm"><b>Cover note:</b> {a.coverNote}</p>}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-slate-600">Internal notes ({a.recruiterNotes.length}) &amp; history</summary>
        <ul className="mt-2 space-y-1">{a.recruiterNotes.map((n, i) => <li key={i} className="rounded bg-amber-50 p-2">{n.text} <span className="text-xs text-slate-500">{new Date(n.createdAt).toLocaleString()}</span></li>)}</ul>
        <div className="mt-2 flex gap-2"><input className={inputCls} placeholder="Add an internal note (never shown to the candidate)" value={note} onChange={(e) => setNote(e.target.value)} /><Button onClick={addNote}>Add</Button></div>
        <ul className="mt-2 space-y-1">{a.stageHistory.map((h, i) => <li key={i}><Badge value={h.stage} /> <span className="text-xs text-slate-500">{new Date(h.changedAt).toLocaleString()}</span></li>)}</ul>
      </details>
    </Card>
  );
}
