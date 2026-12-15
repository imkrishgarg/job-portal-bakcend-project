import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { api } from '../api';
import { useAuth, useToast } from '../store';
import { Badge, Button, Card, ErrorBox, Field, Modal, Spinner, inputCls, useLoad } from '../components/ui';
import { CandidateAiMatch } from '../components/AiMatch';

export default function JobDetail() {
  const { id } = useParams();
  const role = useAuth((s) => s.auth.user.role);
  const show = useToast((s) => s.show);
  const { data, error, loading, reload } = useLoad(() => api(`/api/jobs/${id}`), [id]);
  const [applying, setApplying] = useState(false);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const { job, hasApplied } = data;

  const save = async () => {
    try { await api(`/api/saved-jobs/${id}`, { method: 'POST' }); show('Job saved', 'success'); } catch (e) { show(e.message, 'error'); }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{job.title}</h1>
            <div className="text-slate-600">{job.companyId?.name} · {job.location} · <span className="capitalize">{job.workMode}</span></div>
          </div>
          <Badge value={job.status} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-slate-500">CTC</dt><dd>{job.ctcRange.min}–{job.ctcRange.max} LPA</dd></div>
          <div><dt className="text-slate-500">Experience</dt><dd>{job.minExp}+ years</dd></div>
          <div><dt className="text-slate-500">Deadline</dt><dd>{job.deadline ? new Date(job.deadline).toLocaleDateString() : 'Open'}</dd></div>
        </dl>
        <div className="mt-3 flex flex-wrap gap-1">{job.skills.map((s) => <span key={s} className="rounded bg-slate-100 px-2 py-0.5 text-xs">{s}</span>)}</div>
        <p className="mt-4 whitespace-pre-wrap text-sm">{job.description}</p>
        {role === 'candidate' && job.status === 'approved' && (
          <div className="mt-5 flex gap-2">
            {hasApplied ? <span className="rounded-md bg-emerald-50 px-3 py-1.5 text-sm text-emerald-700">You have applied to this job</span> : <Button onClick={() => setApplying(true)}>Apply now</Button>}
            <Button variant="ghost" onClick={save}>Save job</Button>
          </div>
        )}
        {role === 'recruiter' && <div className="mt-5"><Link className="text-indigo-700 underline" to={`/recruiter/jobs/${job._id}/applicants`}>View applicants</Link></div>}
      </Card>
      {role === 'candidate' && job.status === 'approved' && <CandidateAiMatch jobId={id} />}
      {applying && <ApplyModal jobId={id} onClose={() => setApplying(false)} onDone={() => { setApplying(false); reload(); }} />}
    </div>
  );
}

function ApplyModal({ jobId, onClose, onDone }) {
  const show = useToast((s) => s.show);
  const { data, error, loading } = useLoad(() => api('/api/profile/me'));
  const { register, handleSubmit, formState: { isSubmitting } } = useForm();
  const [err, setErr] = useState('');
  const resumes = data?.profile.resumes || [];
  const submit = async (v) => {
    setErr('');
    try {
      await api('/api/applications', { method: 'POST', body: { jobId, resumeId: v.resumeId, coverNote: v.coverNote } });
      show('Application submitted', 'success'); onDone();
    } catch (e) { setErr(e.message); }
  };
  return (
    <Modal title="Apply to this job" onClose={onClose}>
      {loading && <Spinner />}
      <ErrorBox error={error || err} />
      {data && resumes.length === 0 && <p className="text-sm">You need to upload a resume first. <Link className="text-indigo-700 underline" to="/candidate/profile">Go to profile</Link></p>}
      {data && resumes.length > 0 && (
        <form onSubmit={handleSubmit(submit)} className="space-y-3">
          <Field label="Resume">
            <select className={inputCls} {...register('resumeId', { required: true })} defaultValue={resumes[resumes.length - 1]._id}>
              {resumes.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
            </select>
          </Field>
          <Field label="Cover note (optional)"><textarea rows="4" maxLength={2000} className={inputCls} {...register('coverNote')} /></Field>
          <Button disabled={isSubmitting} className="w-full">Submit application</Button>
        </form>
      )}
    </Modal>
  );
}
