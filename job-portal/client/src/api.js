const BASE = import.meta.env.VITE_API_URL || '';
const KEY = 'jp_auth';

export const loadAuth = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
};
export const saveAuth = (a) => (a ? localStorage.setItem(KEY, JSON.stringify(a)) : localStorage.removeItem(KEY));

export class ApiError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const auth = loadAuth();
  if (auth?.token) headers.Authorization = `Bearer ${auth.token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) { saveAuth(null); window.location.assign('/login'); }
    const detail = data.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
    throw new ApiError(res.status, detail ? `${data.error} (${detail})` : data.error || 'Request failed', data.details);
  }
  return data;
}

// Resumes are private: ask the API for a short-lived signed link, then open it.
export async function openResume(url) {
  const { url: signed } = await api(`${url}/link`);
  window.open(signed, '_blank', 'noopener');
}
