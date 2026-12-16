import { Stages } from '../../components/Insights';
import { ChartNoAxesCombined, Plus, BriefcaseBusiness } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { useToast } from '../../store';
import { Badge, Button, Card, Empty, ErrorBox, Spinner, useLoad } from '../../components/ui';

const STAGES = ['applied', 'shortlisted', 'interview', 'offered', 'rejected'];

export default function Dashboard() {
  const show = useToast((s) => s.show);
  const jobs = useLoad(() => api('/api/jobs/mine'));
  const stats = useLoad(() => api('/api/recruiter/analytics'));
  const close = async (id) => {
    if (!window.confirm('Close this job? Candidates will no longer be able to apply.')) return;
    try { await api(`/api/jobs/${id}/close`, { method: 'PATCH' }); jobs.reload(); stats.reload(); } catch (e) { show(e.message, 'error'); }
  };
  const max = Math.max(1, ...(stats.data?.funnel.map((f) => f.reached) || [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 items-center justify-between"><h1 className="text-xl font-semibold">Recruiter dashboard</h1><Link to="/recruiter/jobs/new"><Button><Plus size={17}/>Post a job</Button></Link></div>
      <ErrorBox error={jobs.error || stats.error} />

      {stats.data && <Stages counts={Object.fromEntries(STAGES.map(stage => [stage, stats.data.currentByStage[stage] ?? 0]))}/>}
      <Card>
        <h2 className="mb-3 font-semibold"><ChartNoAxesCombined/>Hiring funnel</h2>
        {stats.loading && <Spinner />}
        {stats.data && (stats.data.totalApplications === 0 ? <Empty>No applications yet.</Empty> : (
          <div className="funnel space-y-4">
            {stats.data.funnel.map((f) => (
              <div key={f.stage} className="flex items-center gap-3 text-sm">
                <span className="w-24 capitalize">{f.stage}</span>
                <div className="h-2.5 flex-1 rounded bg-slate-100"><div className="h-2.5 rounded bg-indigo-500 funnel-bar" style={{ width: `${(f.reached / max) * 100}%` }} /></div>
                <span className="w-24 text-right text-slate-600">{f.reached} ({f.conversionFromApplied}%)</span>
              </div>
            ))}
            <p className="pt-1 text-xs text-slate-500">Bars show applications that ever reached each stage.</p>
          </div>
        ))}
      </Card>

      <section className="space-y-3">
        <h2 className="font-semibold"><BriefcaseBusiness/>My jobs</h2>
        {jobs.loading && <Spinner />}
        {jobs.data?.data.length === 0 && <Empty>You haven't posted any jobs yet.</Empty>}
        {jobs.data?.data.map((j) => (
          <Card key={j._id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2"><span className="font-semibold">{j.title}</span><Badge value={j.status} /></div>
              <div className="text-sm text-slate-600">{j.location} · {j.workMode} · {j.applicants} applicant{j.applicants === 1 ? '' : 's'}</div>
              {j.status === 'pending' && <div className="text-xs text-amber-700">Awaiting admin approval — not visible to candidates yet.</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/recruiter/jobs/${j._id}/applicants`}><Button variant="ghost">Applicants</Button></Link>
              {['pending', 'approved'].includes(j.status) && <Link to={`/recruiter/jobs/${j._id}/edit`}><Button variant="ghost">Edit</Button></Link>}
              {['pending', 'approved'].includes(j.status) && <Button variant="danger" onClick={() => close(j._id)}>Close</Button>}
            </div>
          </Card>
        ))}
      </section>
    </div>
  );
}
