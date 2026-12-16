import { BriefcaseBusiness } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '../../api';
import { useToast } from '../../store';
import { Button, Card, ErrorBox, Field, Spinner, inputCls } from '../../components/ui';

const csv = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
const schema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150),
  description: z.string().trim().min(1, 'Description is required'),
  skills: z.string().refine((s) => csv(s).length > 0, 'Add at least one skill'),
  location: z.string().trim().min(1, 'Location is required'),
  workMode: z.enum(['onsite', 'hybrid', 'remote']),
  minExp: z.coerce.number().min(0),
  ctcMin: z.coerce.number().min(0),
  ctcMax: z.coerce.number().min(0),
  deadline: z.string().optional(),
}).refine((v) => v.ctcMax >= v.ctcMin, { path: ['ctcMax'], message: 'Max CTC must be ≥ min CTC' });

export default function JobForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const show = useToast((s) => s.show);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!id);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { workMode: 'hybrid', minExp: 0, ctcMin: 0, ctcMax: 0 } });

  useEffect(() => {
    if (!id) return;
    api(`/api/jobs/${id}`).then(({ job }) => {
      reset({ title: job.title, description: job.description, skills: job.skills.join(', '), location: job.location, workMode: job.workMode, minExp: job.minExp, ctcMin: job.ctcRange.min, ctcMax: job.ctcRange.max, deadline: job.deadline ? job.deadline.slice(0, 10) : '' });
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [id, reset]);

  const submit = async (v) => {
    setError('');
    const body = { title: v.title, description: v.description, skills: csv(v.skills), location: v.location, workMode: v.workMode, minExp: v.minExp, ctcRange: { min: v.ctcMin, max: v.ctcMax }, deadline: v.deadline ? new Date(v.deadline).toISOString() : null };
    try {
      await api(id ? `/api/jobs/${id}` : '/api/jobs', { method: id ? 'PATCH' : 'POST', body });
      show(id ? 'Job updated' : 'Job submitted for admin approval', 'success');
      nav('/recruiter');
    } catch (e) { setError(e.message); }
  };
  if (loading) return <Spinner />;
  return (
    <Card className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-xl font-semibold"><BriefcaseBusiness/>{id ? 'Edit job' : 'Post a job'}</h1>
      <form onSubmit={handleSubmit(submit)} className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2"><ErrorBox error={error} /></div>
        <div className="sm:col-span-2"><Field label="Title" error={errors.title}><input className={inputCls} {...register('title')} /></Field></div>
        <div className="sm:col-span-2"><Field label="Description" error={errors.description}><textarea rows="6" className={inputCls} {...register('description')} /></Field></div>
        <div className="sm:col-span-2"><Field label="Required skills (comma separated)" error={errors.skills}><input className={inputCls} {...register('skills')} /></Field></div>
        <h2 className="sm:col-span-2 divider">Workplace and requirements</h2>
        <Field label="Location" error={errors.location}><input className={inputCls} {...register('location')} /></Field>
        <Field label="Work mode" error={errors.workMode}><select className={inputCls} {...register('workMode')}><option value="onsite">Onsite</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></Field>
        <Field label="Minimum experience (years)" error={errors.minExp}><input type="number" step="0.5" className={inputCls} {...register('minExp')} /></Field>
        <Field label="Application deadline" error={errors.deadline}><input type="date" className={inputCls} {...register('deadline')} /></Field>
        <h2 className="sm:col-span-2 divider">Compensation</h2>
        <Field label="CTC min (LPA)" error={errors.ctcMin}><input type="number" step="0.5" className={inputCls} {...register('ctcMin')} /></Field>
        <Field label="CTC max (LPA)" error={errors.ctcMax}><input type="number" step="0.5" className={inputCls} {...register('ctcMax')} /></Field>
        <div className="sm:col-span-2"><Button disabled={isSubmitting}>{id ? 'Save changes' : 'Submit for approval'}</Button></div>
      </form>
    </Card>
  );
}
