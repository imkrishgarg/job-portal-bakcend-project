import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../store';
import { Button, Card, ErrorBox, Field, inputCls } from '../components/ui';

const schema = z.object({ email: z.string().email('Enter a valid email'), password: z.string().min(1, 'Password is required') });
const DEMOS = [['Candidate', 'candidate@demo.com'], ['Recruiter', 'recruiter@demo.com'], ['Admin', 'admin@demo.com']];

export default function Login() {
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  const [error, setError] = useState('');
  const login = useAuth((s) => s.login);
  const nav = useNavigate();
  const submit = async (values) => {
    setError('');
    try { login(await api('/api/auth/login', { method: 'POST', body: values })); nav('/'); } catch (e) { setError(e.message); }
  };
  return (
    <Card className="mx-auto max-w-md">
      <h1 className="mb-4 text-xl font-semibold">Log in</h1>
      <form onSubmit={handleSubmit(submit)} className="space-y-3">
        <ErrorBox error={error} />
        <Field label="Email" error={errors.email}><input className={inputCls} type="email" {...register('email')} /></Field>
        <Field label="Password" error={errors.password}><input className={inputCls} type="password" {...register('password')} /></Field>
        <Button disabled={isSubmitting} className="w-full">Log in</Button>
      </form>
      <p className="mt-3 text-sm">No account? <Link className="text-indigo-700" to="/register">Register</Link></p>
      <div className="mt-4 border-t pt-3 text-xs text-slate-500">
        Demo accounts (staging/seeded data): {DEMOS.map(([l, e]) => (
          <button key={e} type="button" className="ml-2 text-indigo-700 underline" onClick={() => setValue('email', e)}>{l}</button>
        ))}
        <div>Password is in the README.</div>
      </div>
    </Card>
  );
}
