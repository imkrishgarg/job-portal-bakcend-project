import { ArrowUpRight, Bookmark, CalendarDays, BriefcaseBusiness, Banknote, MapPin, Building2 } from 'lucide-react';
import { CompanyMark } from '../components/Brand';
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
    <div className="job-layout">
      <Card className="job-info">
        <div className="scenery" aria-hidden="true"/>
        <div className="job-heading"><CompanyMark name={job.companyId?.name}/><Badge value={job.status} /></div>
        <div className="job-intro">
          <div>
            <h1 className="text-2xl font-semibold">{job.title}</h1>
            <div className="metadata"><span><Building2/>{job.companyId?.name}</span><span><MapPin/>{job.location}</span><span className="capitalize"><BriefcaseBusiness/>{job.workMode}</span></div>
          </div>

        </div>
        <dl className="facts">
          <div><dt className="text-slate-500"><Banknote/>CTC</dt><dd>{job.ctcRange.min}–{job.ctcRange.max} LPA</dd></div>
          <div><dt className="text-slate-500"><BriefcaseBusiness/>Experience</dt><dd>{job.minExp}+ years</dd></div>
          <div><dt className="text-slate-500"><CalendarDays/>Deadline</dt><dd>{job.deadline ? new Date(job.deadline).toLocaleDateString() : 'Open'}</dd></div>
        </dl>
        {job.skills.length > 0 && <h2>Required skills</h2>}
        <div className="skills">{job.skills.map((s) => <span key={s} className="rounded bg-slate-100 px-2 py-0.5 text-xs">{s}</span>)}</div>
        <h2>Job description</h2>
        <p className="whitespace-pre-wrap text-sm leading-7 text-slate-600">{job.description}</p>
        {role === 'candidate' && job.status === 'approved' && (
          <div className="job-actions">
            {hasApplied ? <span className="rounded-md bg-emerald-50 px-3 py-1.5 text-sm text-emerald-700">You have applied to this job</span> : <Button onClick={() => setApplying(true)}>Apply now <ArrowUpRight size={17}/></Button>}
            <Button variant="ghost" onClick={save}><Bookmark size={16}/> Save job</Button>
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
  const resumes = (data?.profile.resumes || []).filter(r => r.available !== false);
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
