import { useEffect, useState } from 'react';
import { useToast } from '../store';

export const Button = ({ variant = 'primary', className = '', ...p }) => {
  const styles = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700',
    ghost: 'bg-white border border-slate-300 hover:bg-slate-100',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  }[variant];
  return <button className={`rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${styles} ${className}`} {...p} />;
};

export const Card = ({ className = '', ...p }) => <div className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm ${className}`} {...p} />;

export const Field = ({ label, error, children }) => (
  <label className="block text-sm">
    <span className="mb-1 block font-medium text-slate-700">{label}</span>
    {children}
    {error && <span className="mt-1 block text-xs text-red-600">{error.message || error}</span>}
  </label>
);
export const inputCls = 'w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none';

const STAGE_COLORS = {
  applied: 'bg-slate-100 text-slate-700', shortlisted: 'bg-blue-100 text-blue-700', interview: 'bg-amber-100 text-amber-800',
  offered: 'bg-emerald-100 text-emerald-700', rejected: 'bg-red-100 text-red-700',
  pending: 'bg-amber-100 text-amber-800', approved: 'bg-emerald-100 text-emerald-700', closed: 'bg-slate-200 text-slate-700',
};
export const Badge = ({ value }) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STAGE_COLORS[value] || 'bg-slate-100'}`}>{value}</span>;

export const Spinner = () => <div className="p-6 text-center text-sm text-slate-500">Loading…</div>;
export const ErrorBox = ({ error }) => error ? <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null;
export const Empty = ({ children }) => <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{children}</div>;

export const Toast = () => {
  const toast = useToast((s) => s.toast);
  if (!toast) return null;
  const c = toast.kind === 'error' ? 'bg-red-600' : toast.kind === 'success' ? 'bg-emerald-600' : 'bg-slate-800';
  return <div className={`fixed bottom-4 right-4 z-50 rounded-md px-4 py-2 text-sm text-white shadow-lg ${c}`}>{toast.message}</div>;
};

export const Pager = ({ page, totalPages, onChange }) => totalPages > 1 ? (
  <div className="mt-4 flex items-center justify-center gap-3 text-sm">
    <Button variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>Prev</Button>
    <span>Page {page} of {totalPages}</span>
    <Button variant="ghost" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Next</Button>
  </div>
) : null;

// Loads data via an async function and exposes reload.
export const useLoad = (fn, deps = []) => {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then((data) => live && setState({ data, error: null, loading: false }))
        .catch((e) => live && setState({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
};

export const Modal = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
    <div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-lg bg-white p-5" onClick={(e) => e.stopPropagation()}>
      <div className="mb-3 flex items-center justify-between"><h3 className="text-lg font-semibold">{title}</h3><button onClick={onClose} aria-label="Close">✕</button></div>
      {children}
    </div>
  </div>
);
