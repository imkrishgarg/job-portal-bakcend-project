import { Meter } from '../../components/Insights';
import { UserRound, UploadCloud, ChartPie, Files } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useDropzone } from 'react-dropzone';
import { api, openResume } from '../../api';
import { useToast } from '../../store';
import { Button, Card, ErrorBox, Field, Spinner, inputCls, useLoad } from '../../components/ui';

const MAX = 2 * 1024 * 1024;
const csv = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
const schema = z.object({
  headline: z.string().max(200),
  skills: z.string(),
  experienceYears: z.coerce.number().min(0, 'Must be 0 or more').max(60),
  expectedCtc: z.union([z.literal(''), z.coerce.number().min(0)]),
  degree: z.string().max(100), institution: z.string().max(150), year: z.union([z.literal(''), z.coerce.number().int().min(1950).max(2100)]),
  portfolioLinks: z.string().refine((s) => csv(s).every((u) => /^https?:\/\/\S+$/.test(u)), 'Each link must start with http:// or https://'),
});

export default function Profile() {
  const show = useToast((s) => s.show);
  const { data, error, loading, reload } = useLoad(() => api('/api/profile/me'));
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  const [uploadErr, setUploadErr] = useState('');

  useEffect(() => {
    if (!data) return;
    const p = data.profile; const edu = p.education?.[0] || {};
    reset({ headline: p.headline || '', skills: (p.skills || []).join(', '), experienceYears: p.experienceYears ?? 0, expectedCtc: p.expectedCtc ?? '', degree: edu.degree || '', institution: edu.institution || '', year: edu.year ?? '', portfolioLinks: (p.portfolioLinks || []).join(', ') });
  }, [data, reset]);

  const save = async (v) => {
    const body = {
      headline: v.headline, skills: csv(v.skills), experienceYears: v.experienceYears, portfolioLinks: csv(v.portfolioLinks),
      education: v.degree || v.institution ? [{ degree: v.degree, institution: v.institution, ...(v.year !== '' && { year: v.year }) }] : [],
      ...(v.expectedCtc !== '' && { expectedCtc: v.expectedCtc }),
    };
    try { await api('/api/profile/me', { method: 'PUT', body }); show('Profile saved', 'success'); reload(); } catch (e) { show(e.message, 'error'); }
  };

  const onDrop = async (accepted, rejected) => {
    setUploadErr('');
    if (rejected.length) return setUploadErr(rejected[0].errors[0].message);
    const form = new FormData(); form.append('resume', accepted[0]);
    try { await api('/api/uploads/resume', { method: 'POST', form }); show('Resume uploaded', 'success'); reload(); } catch (e) { setUploadErr(e.message); }
  };
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, multiple: false, maxSize: MAX,
    accept: { 'application/pdf': ['.pdf'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'] },
  });

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  const { completion, resumes } = data.profile;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <Card>
        <h1 className="mb-4 text-xl font-semibold"><UserRound/>My profile</h1>
        <form onSubmit={handleSubmit(save)} className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Headline" error={errors.headline}><input className={inputCls} {...register('headline')} /></Field></div>
          <div className="sm:col-span-2"><Field label="Skills (comma separated)" error={errors.skills}><input className={inputCls} {...register('skills')} /></Field></div>
          <Field label="Experience (years)" error={errors.experienceYears}><input type="number" step="0.5" className={inputCls} {...register('experienceYears')} /></Field>
          <Field label="Expected CTC (LPA)" error={errors.expectedCtc}><input type="number" step="0.5" className={inputCls} {...register('expectedCtc')} /></Field>
          <h2 className="sm:col-span-2 divider">Education</h2>
          <Field label="Degree" error={errors.degree}><input className={inputCls} {...register('degree')} /></Field>
          <Field label="Institution" error={errors.institution}><input className={inputCls} {...register('institution')} /></Field>
          <Field label="Graduation year" error={errors.year}><input type="number" className={inputCls} {...register('year')} /></Field>
          <h2 className="sm:col-span-2 divider">Portfolio</h2><div className="sm:col-span-2"><Field label="Portfolio links (comma separated)" error={errors.portfolioLinks}><input className={inputCls} {...register('portfolioLinks')} /></Field></div>
          <div className="sm:col-span-2"><Button disabled={isSubmitting}>Save profile</Button></div>
        </form>
      </Card>
      <div className="space-y-4">
        <Card>
          <h2 className="font-semibold"><ChartPie/>Profile completion</h2>
          <div className="profile-meter"><Meter label="Complete" value={completion.score}/>
            {completion.missing.length > 0 && <span>Missing<br/><strong>{completion.missing.join(', ')}</strong></span>}
          </div>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold"><Files/>Resumes</h2>
          <div {...getRootProps()} className={`cursor-pointer rounded-md border-2 border-dashed p-4 text-center text-sm ${isDragActive ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300'}`}>
            <input {...getInputProps()} />
            <UploadCloud className="mx-auto mb-2 text-indigo-600"/>Drop a PDF or DOCX here (max 2 MB), or click to browse
          </div>
          <div className="mt-2"><ErrorBox error={uploadErr} /></div>
          <ul className="mt-3 space-y-2 text-sm">
            {resumes.length === 0 && <li className="text-slate-500">No resumes uploaded yet.</li>}
            {resumes.map((r) => (
              <li key={r._id} className="flex items-center justify-between gap-2">
                <span className="truncate">{r.name}<span className="block text-xs text-slate-500">{new Date(r.uploadedAt).toLocaleDateString()}</span></span>
                {r.available === false
                  ? <span className="text-xs text-slate-500">File missing. Upload again above.</span>
                  : <Button variant="ghost" onClick={() => openResume(r.url).catch((e) => show(e.message, 'error'))}>Download</Button>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
