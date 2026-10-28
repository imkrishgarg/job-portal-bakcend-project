import { create } from 'zustand';
import { loadAuth, saveAuth } from './api';

export const useAuth = create((set) => ({
  auth: loadAuth(), // { token, user }
  login: (auth) => { saveAuth(auth); set({ auth }); },
  logout: () => { saveAuth(null); set({ auth: null }); },
}));

export const useToast = create((set) => ({
  toast: null,
  show: (message, kind = 'info') => {
    set({ toast: { message, kind } });
    setTimeout(() => set({ toast: null }), 3500);
  },
}));
