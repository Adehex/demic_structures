import { useCallback, useEffect, useState } from 'react';
import { requestJson } from '../utils/api';

const SESSION_KEY = 'demic-admin-session';
export function useAdminSession() {
  const [isAuthed, setIsAuthed] = useState(() => {
    try {
      return import.meta.env.DEV && window.sessionStorage.getItem(SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [checkingSession, setCheckingSession] = useState(!import.meta.env.DEV);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    let active = true;
    requestJson<{ authenticated: boolean }>('/api/admin-session')
      .then(({ authenticated }) => { if (active) setIsAuthed(authenticated); })
      .catch(() => {})
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, []);

  const login = useCallback(async (passcode: string) => {
    if (import.meta.env.DEV) {
      if (passcode.trim() !== 'demic2026') throw new Error('That passcode isn’t right. Check with your administrator.');
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } else {
      const session = await requestJson<{ authenticated: boolean }>('/api/admin-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      if (!session.authenticated) throw new Error('Could not sign in. Try again.');
    }
    setIsAuthed(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (import.meta.env.DEV) window.sessionStorage.removeItem(SESSION_KEY);
      else await requestJson('/api/admin-session', { method: 'DELETE' });
      setIsAuthed(false);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Could not sign out. Try again.');
    }
  }, []);

  return { isAuthed, checkingSession, login, logout };
}
