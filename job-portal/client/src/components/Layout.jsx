import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../store';
import { Toast } from './ui';

const LINKS = {
  candidate: [['/jobs', 'Find jobs'], ['/candidate/applications', 'My applications'], ['/candidate/saved', 'Saved & alerts'], ['/candidate/profile', 'Profile']],
  recruiter: [['/recruiter', 'Dashboard'], ['/recruiter/jobs/new', 'Post a job'], ['/jobs', 'Browse jobs']],
  admin: [['/admin', 'Admin'], ['/jobs', 'Browse jobs']],
};

export const Layout = () => {
  const { auth, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <Link to="/" className="text-lg font-bold text-indigo-700">JobPortal</Link>
          <nav className="flex flex-wrap gap-3 text-sm">
            {(LINKS[auth?.user.role] || []).map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? 'font-semibold text-indigo-700' : 'text-slate-600 hover:text-slate-900')}>{label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {auth ? (
              <>
                <span className="text-slate-600">{auth.user.name} <em className="text-xs">({auth.user.role})</em></span>
                <button className="text-indigo-700 hover:underline" onClick={() => { logout(); nav('/login'); }}>Log out</button>
              </>
            ) : (<><Link to="/login" className="text-indigo-700">Log in</Link><Link to="/register" className="text-indigo-700">Register</Link></>)}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6"><Outlet /></main>
      <Toast />
    </div>
  );
};

// Route guard (UI only: the API enforces roles and ownership on every request).
export const RequireRole = ({ roles }) => {
  const { auth } = useAuth();
  if (!auth) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(auth.user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
};
