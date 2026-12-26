import { useCallback, useEffect, useRef, useState } from 'react';
import { NotebookConflict, saveNotebook, type NotebookEntry } from './notebook';

type Update = (entry: NotebookEntry) => NotebookEntry;

export function useNotebookDraft(initial: () => NotebookEntry, resumed: boolean, linkDraft = false) {
  const [entry, setEntry] = useState(initial);
  const [status, setStatus] = useState(resumed ? 'Saved on this device' : 'Autosaves when you begin');
  const current = useRef(entry);
  const pending = useRef<Update | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const failed = useRef(false);
  const mounted = useRef(true);
  const revision = useRef(resumed ? entry.updatedAt : undefined);
  const routeKey = useRef(window.history.state?.key);

  const flush = useCallback((quiet = false) => {
    window.clearTimeout(timer.current);
    if (!pending.current && !failed.current) return true;
    try {
      if (pending.current) {
        current.current = pending.current(current.current);
        pending.current = null;
      }
      if (!quiet) setEntry(current.current);
      saveNotebook(current.current, undefined, revision.current);
      revision.current = current.current.updatedAt;
      if (linkDraft && window.history.state?.key === routeKey.current) rememberNotebookUrl(current.current.id);
      failed.current = false;
      if (!quiet) setStatus('Saved on this device');
      return true;
    } catch (error) {
      failed.current = true;
      if (!quiet) setStatus(error instanceof NotebookConflict ? 'Not saved · record changed elsewhere. Export a copy before reopening.' : 'Not saved · storage unavailable or full');
      return false;
    }
  }, [linkDraft]);

  const schedule = useCallback((update: Update) => {
    pending.current = update;
    setStatus('Saving…');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush(), 500);
  }, [flush]);

  const commit = useCallback((update: Update) => {
    if (!mounted.current) return false;
    pending.current = update;
    return flush();
  }, [flush]);

  useEffect(() => {
    mounted.current = true;
    const onHide = () => { flush(); };
    window.addEventListener('pagehide', onHide);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', onHide);
      flush(true);
    };
  }, [flush]);

  return { entry, status, schedule, commit, flush };
}

// Keep the original router history key so editing a draft does not remount the lab.
export function rememberNotebookUrl(id: string) {
  const url = new URL(window.location.href);
  if (url.searchParams.get('notebook') === id) return;
  url.searchParams.set('notebook', id);
  window.history.replaceState(window.history.state, '', url);
}
