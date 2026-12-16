import { PasswordInput } from '../components/Insights';
import { ArrowRight, Mail, UserRound, BriefcaseBusiness, ShieldCheck } from 'lucide-react';
import { AuthFrame } from '../components/Brand';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../store';
import { Button, ErrorBox, Field, inputCls } from '../components/ui';

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters').max(72),
  role: z.enum(['candidate', 'recruiter']),
  companyName: z.string().optional(),
}).refine((v) => v.role !== 'recruiter' || (v.companyName || '').trim().length > 0, { path: ['companyName'], message: 'Company name is required for recruiters' });

export default function Register() {
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { role: 'candidate' } });
  const [error, setError] = useState('');
  const login = useAuth((s) => s.login);
  const nav = useNavigate();
  const submit = async (values) => {
    setError('');
    try { login(await api('/api/auth/register', { method: 'POST', body: values })); nav('/'); } catch (e) { setError(e.message); }
  };
  return (
    <AuthFrame>
      <h1>Create an account</h1>
      <p>Join JobPortal to find jobs or hire talent.</p>
      <form onSubmit={handleSubmit(submit)} className="auth-form">
        <ErrorBox error={error} />
        <Field label="I am a" error={errors.role}>
          <select className={inputCls} {...register('role')}><option value="candidate">Candidate (looking for jobs)</option><option value="recruiter">Recruiter (hiring)</option></select>
        </Field>
        <Field label="Full name" error={errors.name}><input className={inputCls} {...register('name')} /></Field>
        <Field label="Email address" error={errors.email}><span className="with-icon"><Mail/><input placeholder="you@example.com" className={inputCls} type="email" {...register('email')} /></span></Field>
        <Field label="Password" error={errors.password}><PasswordInput field={register('password')} placeholder="At least 8 characters"/></Field>
        {watch('role') === 'recruiter' && <Field label="Company name" error={errors.companyName}><input className={inputCls} {...register('companyName')} /></Field>}
        <Button disabled={isSubmitting} className="w-full">Register <ArrowRight size={18}/></Button>
      </form>
      <p className="switch-auth">Already registered? <Link className="text-indigo-700" to="/login">Log in</Link></p>
    </AuthFrame>
  );
}
