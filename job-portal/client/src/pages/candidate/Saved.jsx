import { Bookmark, Bell } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { useToast } from '../../store';
import { Button, Card, Empty, ErrorBox, Field, Spinner, inputCls, useLoad } from '../../components/ui';

export default function Saved() {
  const show = useToast((s) => s.show);
  const saved = useLoad(() => api('/api/saved-jobs'));
  const alerts = useLoad(() => api('/api/alerts'));
  const { register, handleSubmit, reset } = useForm();

  const unsave = async (id) => { await api(`/api/saved-jobs/${id}`, { method: 'DELETE' }); saved.reload(); };
  const addAlert = async (v) => {
    const skills = (v.skills || '').split(',').map((s) => s.trim()).filter(Boolean);
    const body = { ...(v.role && { role: v.role }), ...(v.location && { location: v.location }), ...(v.workMode && { workMode: v.workMode }), ...(skills.length && { skills }) };
    try { await api('/api/alerts', { method: 'POST', body }); reset(); alerts.reload(); show('Alert created', 'success'); } catch (e) { show(e.message, 'error'); }
  };
  const delAlert = async (id) => { await api(`/api/alerts/${id}`, { method: 'DELETE' }); alerts.reload(); };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="space-y-3">
        <h1 className="text-xl font-semibold"><Bookmark/>Saved jobs</h1>
        <ErrorBox error={saved.error} />
        {saved.loading && <Spinner />}
        {saved.data?.data.length === 0 && <Empty>No saved jobs.</Empty>}
        {saved.data?.data.map(({ job }) => (
          <Card key={job._id} className="flex flex-wrap items-center justify-between gap-2">
            <div><Link className="font-semibold text-indigo-700 hover:underline" to={`/jobs/${job._id}`}>{job.title}</Link><div className="text-sm text-slate-600">{job.companyId?.name} · {job.location}</div></div>
            <Button variant="ghost" onClick={() => unsave(job._id)}>Remove</Button>
          </Card>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold"><Bell/>Job alerts</h2>
        <p className="text-sm text-slate-600">We e-mail you when a newly approved job matches all the criteria you set.</p>
        <Card>
          <form onSubmit={handleSubmit(addAlert)} className="grid grid-cols-2 gap-3">
            <Field label="Role contains"><input className={inputCls} {...register('role')} /></Field>
            <Field label="Location"><input className={inputCls} {...register('location')} /></Field>
            <Field label="Work mode"><select className={inputCls} {...register('workMode')}><option value="">Any</option><option value="onsite">Onsite</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></Field>
            <Field label="Skills (comma separated)"><input className={inputCls} {...register('skills')} /></Field>
            <div className="col-span-2"><Button>Create alert</Button></div>
          </form>
        </Card>
        {alerts.data?.data.map((a) => (
          <Card key={a._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{[a.role && `role: ${a.role}`, a.location && `location: ${a.location}`, a.workMode, a.skills?.length && `skills: ${a.skills.join(', ')}`].filter(Boolean).join(' · ')}</span>
            <Button variant="ghost" onClick={() => delAlert(a._id)}>Delete</Button>
          </Card>
        ))}
      </section>
    </div>
  );
}
