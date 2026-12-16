import { Stages } from '../../components/Insights';
import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { Badge, Card, Empty, ErrorBox, Spinner, useLoad } from '../../components/ui';

const STAGES = ['applied', 'shortlisted', 'interview', 'offered'];

const Tracker = ({ stage }) => {
  if (stage === 'rejected') return <div className="mt-3"><Badge value="rejected" /></div>;
  const idx = STAGES.indexOf(stage);
  return (
    <ol className="tracker mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
      {STAGES.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-1">
          <span className={`flex-1 rounded px-2 py-1 text-center capitalize ${i <= idx ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>{s}</span>
        </li>
      ))}
    </ol>
  );
};

export default function Applications() {
  const { data, error, loading } = useLoad(() => api('/api/applications/me'));
  if (loading) return <Spinner />;
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold"><ClipboardList/>My applications</h1>
      <ErrorBox error={error} />
      {data && <Stages counts={Object.fromEntries([...STAGES, 'rejected'].map(stage => [stage, data.data.filter(a => a.stage === stage).length]))}/>}
      {data?.data.length === 0 && <Empty>You haven't applied to any jobs yet. <Link className="text-indigo-700 underline" to="/jobs">Find jobs</Link></Empty>}
      {data?.data.map((a) => (
        <Card key={a._id}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Link to={`/jobs/${a.jobId?._id}`} className="font-semibold text-indigo-700 hover:underline">{a.jobId?.title || 'Job'}</Link>
              <div className="text-sm text-slate-600">{a.jobId?.companyId?.name} · {a.jobId?.location}</div>
            </div>
            <div className="text-right text-xs text-slate-500">Applied {new Date(a.createdAt).toLocaleDateString()}</div>
          </div>
          <Tracker stage={a.stage} />
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-slate-600">History</summary>
            <ul className="mt-1 space-y-1">
              {a.stageHistory.map((h, i) => <li key={i}><Badge value={h.stage} /> <span className="text-xs text-slate-500">{new Date(h.changedAt).toLocaleString()}{h.note ? ` — ${h.note}` : ''}</span></li>)}
            </ul>
          </details>
        </Card>
      ))}
    </div>
  );
}
