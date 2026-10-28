import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout, RequireRole } from './components/Layout';
import { useAuth } from './store';
import Login from './pages/Login';
import Register from './pages/Register';
import Jobs from './pages/Jobs';
import JobDetail from './pages/JobDetail';
import Profile from './pages/candidate/Profile';
import Applications from './pages/candidate/Applications';
import Saved from './pages/candidate/Saved';
import RecruiterDashboard from './pages/recruiter/Dashboard';
import JobForm from './pages/recruiter/JobForm';
import Applicants from './pages/recruiter/Applicants';
import Admin from './pages/admin/Admin';

const Home = () => {
  const { auth } = useAuth();
  if (!auth) return <Navigate to="/login" replace />;
  const to = { candidate: '/jobs', recruiter: '/recruiter', admin: '/admin' }[auth.user.role];
  return <Navigate to={to} replace />;
};

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route element={<RequireRole />}>
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/:id" element={<JobDetail />} />
        </Route>
        <Route element={<RequireRole roles={['candidate']} />}>
          <Route path="/candidate/profile" element={<Profile />} />
          <Route path="/candidate/applications" element={<Applications />} />
          <Route path="/candidate/saved" element={<Saved />} />
        </Route>
        <Route element={<RequireRole roles={['recruiter']} />}>
          <Route path="/recruiter" element={<RecruiterDashboard />} />
          <Route path="/recruiter/jobs/new" element={<JobForm />} />
          <Route path="/recruiter/jobs/:id/edit" element={<JobForm />} />
          <Route path="/recruiter/jobs/:id/applicants" element={<Applicants />} />
        </Route>
        <Route element={<RequireRole roles={['admin']} />}>
          <Route path="/admin" element={<Admin />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
