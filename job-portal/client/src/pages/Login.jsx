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
    <AuthFrame>
      <h1>Welcome back</h1>
      <p>Log in to your JobPortal account.</p>
      <form onSubmit={handleSubmit(submit)} className="auth-form">
        <ErrorBox error={error} />
        <Field label="Email address" error={errors.email}><span className="with-icon"><Mail/><input placeholder="you@example.com" className={inputCls} type="email" {...register('email')} /></span></Field>
        <Field label="Password" error={errors.password}><PasswordInput field={register('password')} placeholder="Enter your password"/></Field>
        <Button disabled={isSubmitting} className="w-full">Log in <ArrowRight size={18}/></Button>
      </form>
      <p className="switch-auth">New to JobPortal? <Link className="text-indigo-700" to="/register">Register</Link></p>
      <div className="demos">
        <h2>Demo accounts</h2>
        <div>{DEMOS.map(([l, e]) => {
          const Icon = { Candidate: UserRound, Recruiter: BriefcaseBusiness, Admin: ShieldCheck }[l];
          return (
          <button key={e} type="button" className="demo" onClick={() => setValue('email', e)}><Icon size={15}/>{l}</button>
        );})}</div>
        <small>For seeded accounts, see the README for the password.</small>
      </div>
    </AuthFrame>
  );
}
