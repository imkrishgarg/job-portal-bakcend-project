import { Breakdown } from '../../components/Insights';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api';
import { useAuth, useToast } from '../../store';
import { Badge, Button, Card, Empty, ErrorBox, Pager, Spinner, inputCls, useLoad } from '../../components/ui';

const TABS = [['jobs', 'Job approvals'], ['users', 'Users'], ['analytics', 'Analytics']];

export default function Admin() {
  const [tab, setTab] = useState('jobs');
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold"><ShieldCheck/>Admin</h1>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`px-3 py-2 text-sm ${tab === k ? 'border-b-2 border-indigo-600 font-semibold text-indigo-700' : 'text-slate-600'}`}>{l}</button>)}</div>
      {tab === 'jobs' && <JobApprovals />}
      {tab === 'users' && <Users />}
      {tab === 'analytics' && <Analytics />}
    </div>
  );
}

function JobApprovals() {
  const show = useToast((s) => s.show);
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api(`/api/admin/jobs?status=${status}&page=${page}`), [status, page]);
  const decide = async (id, action) => {
    try { const r = await api(`/api/admin/jobs/${id}/${action}`, { method: 'PATCH' }); show(action === 'approve' ? `Approved (${r.alertsSent} alert e-mail(s) sent)` : 'Rejected', 'success'); reload(); } catch (e) { show(e.message, 'error'); }
  };
  return (
    <div className="space-y-3">
      <select className={`${inputCls} w-auto`} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
        {['pending', 'approved', 'rejected', 'closed'].map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <ErrorBox error={error} />
      {loading && <Spinner />}
      {data?.data.length === 0 && <Empty>No {status} jobs.</Empty>}
      {data?.data.map((j) => (
        <Card key={j._id} className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2"><span className="font-semibold">{j.title}</span><Badge value={j.status} /></div>
            <div className="text-sm text-slate-600">{j.companyId?.name} · posted by {j.recruiterId?.name} ({j.recruiterId?.email}) · {j.location} · {j.workMode}</div>
            <p className="mt-1 line-clamp-2 text-sm">{j.description}</p>
          </div>
          {j.status === 'pending' && <div className="flex gap-2"><Button variant="success" onClick={() => decide(j._id, 'approve')}>Approve</Button><Button variant="danger" onClick={() => decide(j._id, 'reject')}>Reject</Button></div>}
        </Card>
      ))}
      {data && <Pager page={data.page} totalPages={data.totalPages} onChange={setPage} />}
    </div>
  );
}

function Users() {
  const me = useAuth((s) => s.auth.user);
  const show = useToast((s) => s.show);
  const [role, setRole] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api(`/api/admin/users?page=${page}${role ? `&role=${role}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`), [role, q, page]);
  const toggle = async (u) => {
    try { await api(`/api/admin/users/${u._id}`, { method: 'PATCH', body: { isActive: !u.isActive } }); reload(); } catch (e) { show(e.message, 'error'); }
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className={inputCls} placeholder="Search name or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className={`${inputCls} w-auto`} value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">All roles</option><option value="candidate">Candidate</option><option value="recruiter">Recruiter</option><option value="admin">Admin</option></select>
      </div>
      <ErrorBox error={error} />
      {loading && <Spinner />}
      <div className="table-wrap overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">Role</th><th className="p-2">Status</th><th className="p-2" /></tr></thead>
          <tbody>
            {data?.data.map((u) => (
              <tr key={u._id} className="border-t"><td className="p-2">{u.name}</td><td className="p-2">{u.email}</td><td className="p-2 capitalize">{u.role}</td>
                <td className="p-2">{u.isActive ? <span className="text-emerald-700">Active</span> : <span className="text-red-700">Disabled</span>}</td>
                <td className="p-2 text-right">{u._id !== me.id && <Button variant="ghost" onClick={() => toggle(u)}>{u.isActive ? 'Disable' : 'Enable'}</Button>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && <Pager page={data.page} totalPages={data.totalPages} onChange={setPage} />}
    </div>
  );
}

const Stat = ({ label, value }) => <Card className="stat"><div className="text-2xl font-bold">{value}</div><div className="text-sm text-slate-600">{label}</div></Card>;
function Analytics() {
  const { data, error, loading } = useLoad(() => api('/api/admin/analytics'));
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3"><Stat label="Users" value={data.users.total} /><Stat label="Jobs" value={data.jobs.total} /><Stat label="Applications" value={data.applications.total} /></div>
      <div className="grid gap-3 md:grid-cols-3">
        <Breakdown title="Users by role" counts={data.users.byRole}/>
        <Breakdown title="Jobs by status" counts={data.jobs.byStatus}/>
        <Breakdown title="Applications by stage" counts={data.applications.byStage}/>
      </div>
      <Card><h3 className="mb-2 font-semibold">Top skills in approved jobs</h3><div className="flex flex-wrap gap-2">{data.topSkills.map((s) => <span key={s.skill} className="rounded bg-indigo-50 px-2 py-1 text-sm text-indigo-800">{s.skill} · {s.jobs}</span>)}</div></Card>
    </div>
  );
}
