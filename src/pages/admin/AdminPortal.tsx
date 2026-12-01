import React from 'react';
import { useAdminSession } from '../../hooks/useAdminSession';
import { LoginGate } from '../../components/admin/LoginGate';
import { AdminShell } from '../../components/admin/AdminShell';
import { useSiteContent } from '../../contexts/SiteContentContext';

export function AdminPortal() {
  const { isAuthed, checkingSession, login, logout } = useAdminSession();
  const { loadingPublishedContent, publishedContentError } = useSiteContent();
  if (checkingSession || (isAuthed && loadingPublishedContent)) {
    return <p role="status" className="p-6 text-ink-700">Loading the portal…</p>;
  }
  if (!isAuthed) return <LoginGate onLogin={login} />;
  if (publishedContentError) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert" className="text-red-700">{publishedContentError}</p>
        <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  }
  return <AdminShell onLogout={logout} />;
}
