import { Search, SlidersHorizontal, ArrowUpRight, LayoutGrid, List, MapPin, BriefcaseBusiness, Building2, X, Compass, ChevronDown } from 'lucide-react';
import { CompanyMark } from '../components/Brand';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Button, Card, Empty, ErrorBox, Pager, Spinner, inputCls, useLoad } from '../components/ui';

const FIELDS = ['role', 'location', 'workMode', 'minExp', 'ctc', 'skills'];

export default function Jobs() {
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState(() => Object.fromEntries(FIELDS.map((f) => [f, params.get(f) || ''])));
  const [grid, setGrid] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const page = Number(params.get('page')) || 1;
  const qs = new URLSearchParams([...params.entries()].filter(([, v]) => v)).toString();
  const { data, error, loading } = useLoad(() => api(`/api/jobs?${qs}`), [qs]);

  const apply = (e) => {
    e.preventDefault();
    const next = Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim()));
    setParams(next);
  };
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });

  const clear = () => {
    setDraft(Object.fromEntries(FIELDS.map(f => [f, ''])));
    setParams({});
  };

  return (
    <>
      <div className="discovery">
        <div className="eyebrow"><Compass size={17}/>Job explorer</div>
        <h1>Find your next <em>opportunity.</em></h1>
        <div className="quick-search">
          <label><Search/><input form="job-search" aria-label="Job title" placeholder="Job title or role" value={draft.role} onChange={set('role')}/></label>
          <label><MapPin/><input form="job-search" aria-label="Location" placeholder="Location" value={draft.location} onChange={set('location')}/></label>
          <Button type="submit" form="job-search">Search jobs</Button>
        </div>
      </div>
      <div className="explorer">
        <Card className="filters">
          <div className="filter-heading">
            <h2><SlidersHorizontal size={18}/>Filters</h2>
            <button className="mobile-filters" type="button" aria-expanded={expanded} aria-controls="job-search" onClick={() => setExpanded(!expanded)}>
              <SlidersHorizontal size={17}/>Filters <ChevronDown size={16}/>
            </button>
            <button type="button" onClick={clear}>Clear all</button>
          </div>
          <form id="job-search" className={expanded ? 'expanded' : ''} onInvalid={() => setExpanded(true)} onSubmit={apply}>
            <fieldset>
              <legend>Work mode</legend>
              {['', 'onsite', 'hybrid', 'remote'].map(mode => (
                <label key={mode} className="mode">
                  <input type="radio" name="mode" value={mode} checked={draft.workMode === mode} onChange={set('workMode')}/>
                  {mode ? mode[0].toUpperCase() + mode.slice(1) : 'Any work mode'}
                </label>
              ))}
            </fieldset>
            <label>Experience (years)<input className={inputCls} type="number" min="0" step="0.5" placeholder="e.g. 2" value={draft.minExp} onChange={set('minExp')} /></label>
            <label>CTC (LPA)<input className={inputCls} placeholder="e.g. 10-20" value={draft.ctc} onChange={set('ctc')} /></label>
            <label>Skills<input className={inputCls} placeholder="e.g. Java, SQL" value={draft.skills} onChange={set('skills')} /></label>
            <Button type="submit">Apply filters</Button>
          </form>
        </Card>
        <section className="results">
          <ErrorBox error={error}/>
          {loading && <Spinner/>}
          {data && (
            <>
              <div className="results-heading">
                <h2 aria-live="polite">{data.total} job{data.total === 1 ? '' : 's'} found</h2>
                <div className="view-buttons">
                  <button aria-label="List view" aria-pressed={!grid} onClick={() => setGrid(false)}><List size={18}/></button>
                  <button aria-label="Grid view" aria-pressed={grid} onClick={() => setGrid(true)}><LayoutGrid size={17}/></button>
                </div>
              </div>
              {FIELDS.some(f => params.get(f)) && <div className="active-filters">
                {FIELDS.filter(f => params.get(f)).map(f => (
                  <button key={f} onClick={() => {
                    const next = new URLSearchParams(params);
                    next.delete(f);
                    next.delete('page');
                    setDraft({ ...draft, [f]: '' });
                    setParams(next);
                  }}>
                    {({minExp:'Experience',ctc:'CTC',workMode:'Work mode'})[f] || f} · {params.get(f)}<X size={14}/>
                  </button>
                ))}
              </div>}
              {data.data.length === 0 && <Empty>No jobs match these filters.</Empty>}
              <div className={grid ? 'listings tiles' : 'listings'}>
                {data.data.map(j => (
                  <Card key={j._id} className="listing">
                    <div className="job-row">
                      <CompanyMark name={j.companyId?.name}/>
                      <div>
                        <h3><Link to={`/jobs/${j._id}`}>{j.title}</Link></h3>
                        <p>{j.companyId?.name}</p>
                      </div>
                      <strong>{j.ctcRange.min}–{j.ctcRange.max} LPA</strong>
                    </div>
                    <div className="metadata">
                      <span><MapPin/>{j.location}</span>
                      <span className="capitalize"><Building2/>{j.workMode}</span>
                      <span><BriefcaseBusiness/>{j.minExp}+ yrs</span>
                    </div>
                    <div className="job-foot">
                      <div className="skills">{j.skills.map(skill => <span key={skill}>{skill}</span>)}</div>
                      <Link to={`/jobs/${j._id}`} aria-label={'View ' + j.title}>View job <ArrowUpRight size={16}/></Link>
                    </div>
                  </Card>
                ))}
              </div>
              <Pager page={page} totalPages={data.totalPages} onChange={p => setParams({ ...Object.fromEntries(params), page: p })}/>
            </>
          )}
        </section>
      </div>
    </>
  );
}
