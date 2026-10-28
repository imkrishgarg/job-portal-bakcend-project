import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Button, Card, Empty, ErrorBox, Pager, Spinner, inputCls, useLoad } from '../components/ui';

const FIELDS = ['role', 'location', 'workMode', 'minExp', 'ctc', 'skills'];

export default function Jobs() {
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState(() => Object.fromEntries(FIELDS.map((f) => [f, params.get(f) || ''])));
  const page = Number(params.get('page')) || 1;
  const qs = new URLSearchParams([...params.entries()].filter(([, v]) => v)).toString();
  const { data, error, loading } = useLoad(() => api(`/api/jobs?${qs}`), [qs]);

  const apply = (e) => {
    e.preventDefault();
    const next = Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim()));
    setParams(next);
  };
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <div className="grid gap-6 md:grid-cols-[260px_1fr]">
      <Card className="h-fit">
        <h2 className="mb-3 font-semibold">Filters</h2>
        <form onSubmit={apply} className="space-y-3 text-sm">
          <input className={inputCls} placeholder="Role / title" value={draft.role} onChange={set('role')} />
          <input className={inputCls} placeholder="Location" value={draft.location} onChange={set('location')} />
          <select className={inputCls} value={draft.workMode} onChange={set('workMode')}>
            <option value="">Any work mode</option><option value="onsite">Onsite</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option>
          </select>
          <input className={inputCls} type="number" min="0" step="0.5" placeholder="My experience (years)" value={draft.minExp} onChange={set('minExp')} />
          <input className={inputCls} placeholder="CTC band in LPA, e.g. 10-20" value={draft.ctc} onChange={set('ctc')} />
          <input className={inputCls} placeholder="Skills (comma separated)" value={draft.skills} onChange={set('skills')} />
          <div className="flex gap-2">
            <Button className="flex-1">Search</Button>
            <Button type="button" variant="ghost" onClick={() => { setDraft(Object.fromEntries(FIELDS.map((f) => [f, '']))); setParams({}); }}>Clear</Button>
          </div>
        </form>
      </Card>
      <section>
        <ErrorBox error={error} />
        {loading && <Spinner />}
        {data && (
          <>
            <p className="mb-3 text-sm text-slate-600">{data.total} job{data.total === 1 ? '' : 's'} found</p>
            {data.data.length === 0 && <Empty>No jobs match these filters.</Empty>}
            <div className="space-y-3">
              {data.data.map((j) => (
                <Card key={j._id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link to={`/jobs/${j._id}`} className="text-lg font-semibold text-indigo-700 hover:underline">{j.title}</Link>
                      <div className="text-sm text-slate-600">{j.companyId?.name} · {j.location} · <span className="capitalize">{j.workMode}</span></div>
                    </div>
                    <div className="text-right text-sm"><div>{j.ctcRange.min}–{j.ctcRange.max} LPA</div><div className="text-slate-500">{j.minExp}+ yrs</div></div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">{j.skills.map((s) => <span key={s} className="rounded bg-slate-100 px-2 py-0.5 text-xs">{s}</span>)}</div>
                </Card>
              ))}
            </div>
            <Pager page={page} totalPages={data.totalPages} onChange={(p) => setParams({ ...Object.fromEntries(params), page: p })} />
          </>
        )}
      </section>
    </div>
  );
}
