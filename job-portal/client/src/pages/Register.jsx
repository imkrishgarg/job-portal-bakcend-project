import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../store';
import { Button, Card, ErrorBox, Field, inputCls } from '../components/ui';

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
    <Card className="mx-auto max-w-md">
      <h1 className="mb-4 text-xl font-semibold">Create an account</h1>
      <form onSubmit={handleSubmit(submit)} className="space-y-3">
        <ErrorBox error={error} />
        <Field label="I am a" error={errors.role}>
          <select className={inputCls} {...register('role')}><option value="candidate">Candidate (looking for jobs)</option><option value="recruiter">Recruiter (hiring)</option></select>
        </Field>
        <Field label="Full name" error={errors.name}><input className={inputCls} {...register('name')} /></Field>
        <Field label="Email" error={errors.email}><input className={inputCls} type="email" {...register('email')} /></Field>
        <Field label="Password" error={errors.password}><input className={inputCls} type="password" {...register('password')} /></Field>
        {watch('role') === 'recruiter' && <Field label="Company name" error={errors.companyName}><input className={inputCls} {...register('companyName')} /></Field>}
        <Button disabled={isSubmitting} className="w-full">Register</Button>
      </form>
      <p className="mt-3 text-sm">Already registered? <Link className="text-indigo-700" to="/login">Log in</Link></p>
    </Card>
  );
}
