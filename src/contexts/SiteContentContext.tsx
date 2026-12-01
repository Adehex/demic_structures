import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { company, stats } from '../data/company';
import { projects } from '../data/projects';
import { caseStudies } from '../data/caseStudy';
import { processSteps, services } from '../data/services';
import type { SiteContent } from '../types/content';
import savedContentData from '../data/savedContent.json';
import { requestJson } from '../utils/api';

type SaveState = 'saved' | 'saving' | 'error';

type SiteContentContextValue = {
  content: SiteContent;
  setContent: (updater: (current: SiteContent) => SiteContent) => void;
  saveContent: (contentToSave?: SiteContent) => Promise<boolean>;
  resetContent: () => void;
  saveState: SaveState;
  lastSaved: Date | null;
  isCustomised: boolean;
  hasUnsavedChanges: boolean;
  isSaving: boolean;
  saveMessage: string | null;
  loadingPublishedContent: boolean;
  publishedContentError: string | null;
};

const STORAGE_KEY = 'demic-site-content-v1';
const PUBLISHED_KEY = 'demic-published-revision';
const SAVE_URL = '/api/save-content';
type PublishedContent = { content: SiteContent | null; revision: string | null };

export const fallbackDefaultContent: SiteContent = { company, stats, projects, caseStudies, services, processSteps };
export const defaultContent: SiteContent = (savedContentData as unknown as SiteContent) || fallbackDefaultContent;

const SiteContentContext = createContext<SiteContentContextValue | null>(null);

export function SiteContentProvider({ children }: { children: React.ReactNode }) {
  const [content, setContentState] = useState<SiteContent>(() => import.meta.env.DEV ? loadContent() : defaultContent);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isCustomised, setIsCustomised] = useState(() => import.meta.env.DEV && hasStoredContent());
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [loadingPublishedContent, setLoadingPublishedContent] = useState(!import.meta.env.DEV);
  const [publishedContentError, setPublishedContentError] = useState<string | null>(null);
  const revision = useRef<string | null>(null);
  const editVersion = useRef(0);
  const dirty = useRef(false);
  const saving = useRef(false);

  const saveContent = useCallback(async (contentToSave?: SiteContent): Promise<boolean> => {
    if (saving.current) return false;
    const data = contentToSave ?? content;
    const version = editVersion.current;
    saving.current = true;
    setIsSaving(true);
    setSaveState('saving');
    setSaveMessage(null);
    try {
      const result = await requestJson<{ success: boolean; revision?: string }>(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(import.meta.env.DEV ? data : { content: data, revision: revision.current }),
      });
      if (!result.success) throw new Error('Could not publish the changes. Try again.');
      try {
        if (import.meta.env.DEV) {
          if (contentToSave) window.localStorage.removeItem(STORAGE_KEY);
          else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } else if (result.revision) {
          revision.current = result.revision;
          window.localStorage.removeItem(STORAGE_KEY);
          window.localStorage.setItem(PUBLISHED_KEY, result.revision);
        }
      } catch {
        // The server already saved the content. Browser storage only syncs tabs.
      }

      const stillCurrent = editVersion.current === version;
      if (stillCurrent) {
        if (contentToSave) setContentState(contentToSave);
        dirty.current = false;
        setHasUnsavedChanges(false);
      }
      setIsCustomised(!contentToSave);
      setLastSaved(new Date());
      setSaveState('saved');
      setSaveMessage(stillCurrent ? 'Saved to the website.' : 'Saved. Your latest edits still need to be saved.');
      return true;
    } catch (error) {
      setSaveState('error');
      setSaveMessage(error instanceof Error ? error.message : 'Could not publish the changes. Try again.');
      return false;
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }, [content]);

  useEffect(() => {
    let active = true;
    let latestRead = 0;
    const loadPublished = async () => {
      const read = ++latestRead;
      try {
        const published = await requestJson<PublishedContent>(SAVE_URL);
        if (!active || read !== latestRead || dirty.current || saving.current) return;
        revision.current = published.revision;
        // Preserve drafts created in this browser before the first cloud publish.
        const hasLegacyDraft = !published.content && /^\/ademola(?:\/|$)/.test(window.location.pathname) && hasStoredContent();
        setContentState(published.content ? normalizeContent(published.content) : hasLegacyDraft ? loadContent() : defaultContent);
        setIsCustomised(Boolean(published.content) || hasLegacyDraft);
        setPublishedContentError(null);
      } catch (error) {
        if (active && read === latestRead && !dirty.current) {
          setPublishedContentError(error instanceof Error ? error.message : 'Could not load the published site.');
        }
      } finally {
        if (active && read === latestRead) setLoadingPublishedContent(false);
      }
    };
    if (!import.meta.env.DEV) void loadPublished();

    const onStorage = (event: StorageEvent) => {
      if (dirty.current || saving.current) return;
      if (!import.meta.env.DEV && event.key === PUBLISHED_KEY) void loadPublished();
      if (import.meta.env.DEV && event.key === STORAGE_KEY) {
        setContentState(loadContent());
        setIsCustomised(hasStoredContent());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setContent = useCallback((updater: (current: SiteContent) => SiteContent) => {
    editVersion.current++;
    dirty.current = true;
    setHasUnsavedChanges(true);
    setContentState(updater);
  }, []);

  const resetContent = useCallback(() => {
    void saveContent(fallbackDefaultContent);
  }, [saveContent]);

  useEffect(() => {
    if (!saveMessage || saveState !== 'saved') return;
    const timeout = window.setTimeout(() => setSaveMessage(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [saveMessage, saveState]);

  const value = useMemo(
    () => ({
      content,
      setContent,
      saveContent,
      resetContent,
      saveState,
      lastSaved,
      isCustomised,
      hasUnsavedChanges,
      isSaving,
      saveMessage,
      loadingPublishedContent,
      publishedContentError,
    }),
    [content, setContent, saveContent, resetContent, saveState, lastSaved, isCustomised, hasUnsavedChanges, isSaving, saveMessage,
      loadingPublishedContent, publishedContentError]
  );

  return <SiteContentContext.Provider value={value}>{children}</SiteContentContext.Provider>;
}

export function useSiteContent() {
  const ctx = useContext(SiteContentContext);
  if (!ctx) throw new Error('useSiteContent must be used inside SiteContentProvider');
  return ctx;
}

function hasStoredContent(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function loadContent(): SiteContent {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultContent;
    return normalizeContent(JSON.parse(raw) as Partial<SiteContent>);
  } catch {
    return defaultContent;
  }
}

function normalizeContent(content: Partial<SiteContent>): SiteContent {
  const merged = { ...defaultContent, ...content };
  const { name, logo } = merged.company;
  return {
    ...merged,
    company: {
      ...merged.company,
      name: !name || name === 'Demic Structures' ? 'Demics Homes' : name,
      logo: !logo || logo === '/demic-logo.png' ? '/demics-homes-logo.png' : logo,
    },
  };
}
