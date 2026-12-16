import { useState } from 'react';
import { Moon, Sun, Search, ClipboardList, Bookmark, UserRound, LayoutDashboard, CirclePlus, ShieldCheck } from 'lucide-react';
import { Send, LogOut } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../store';
import { Toast } from './ui';

const icons = { '/jobs': Search, '/candidate/applications': ClipboardList, '/candidate/saved': Bookmark, '/candidate/profile': UserRound, '/recruiter': LayoutDashboard, '/recruiter/jobs/new': CirclePlus, '/admin': ShieldCheck };

const LINKS = {
  candidate: [['/jobs', 'Find jobs'], ['/candidate/applications', 'My applications'], ['/candidate/saved', 'Saved & alerts'], ['/candidate/profile', 'Profile']],
  recruiter: [['/recruiter', 'Dashboard'], ['/recruiter/jobs/new', 'Post a job'], ['/jobs', 'Browse jobs']],
  admin: [['/admin', 'Admin'], ['/jobs', 'Browse jobs']],
};

export const Layout = () => {
  const { auth, logout } = useAuth();
  const nav = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem('jp_theme') === 'dark');
  const toggleTheme = () => {
    setDark(!dark);
    localStorage.setItem('jp_theme', dark ? 'light' : 'dark');
  };
  return (
    <div className={dark ? 'portal night' : 'portal'}>
      <header className="site-header">
        <div className="shell bar">
          <Link to="/" className="brand"><span><Send size={21} /></span>JobPortal</Link>
          <nav className="navigation">
            {(LINKS[auth?.user.role] || []).map(([to, label]) => {
              const Icon = icons[to];
              return (
              <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? 'font-semibold text-indigo-700' : 'text-slate-600 hover:text-slate-900')}><Icon size={16}/>{label}</NavLink>
              );
            })}
          </nav>
          <div className="account">
            <button className="theme-switch" aria-label="Dark mode" title={dark ? 'Use light mode' : 'Use dark mode'} aria-pressed={dark} onClick={toggleTheme}>
              {dark ? <Sun size={18}/> : <Moon size={18}/>}
            </button>
            {auth ? (
              <>
                <span className="avatar">{auth.user.name?.slice(0,1)}</span>
                <span className="identity">{auth.user.name}<small>{auth.user.role}</small></span>
                <button className="logout" onClick={() => { logout(); nav('/login'); }}><LogOut size={16}/> Log out</button>
              </>
            ) : (<><Link to="/login" className="text-indigo-700">Log in</Link><Link to="/register" className="btn bg-indigo-600 text-white">Register</Link></>)}
          </div>
        </div>
      </header>
      <main className="shell content"><Outlet /></main>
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
