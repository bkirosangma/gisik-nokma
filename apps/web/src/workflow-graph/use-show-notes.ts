'use client';

import { useCallback, useState } from 'react';
import { parseShowNotes, SHOW_NOTES_KEY, showNotesValue } from '@gisik-nokma/app-core/workflow-graph';

/** Every storage access is in try/catch: storage can be absent (a private window), blocked or throw; the switch then stays ON (WG-6). */
function remembered(): boolean {
  try {
    return parseShowNotes(window.localStorage.getItem(SHOW_NOTES_KEY));
  } catch {
    return true;
  }
}

/** The Show notes switch, remembered per browser (D-W3-12). */
export function useShowNotes(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(remembered);
  const set = useCallback((next: boolean) => {
    setOn(next);
    try {
      window.localStorage.setItem(SHOW_NOTES_KEY, showNotesValue(next));
    } catch {
      // Blocked storage: the choice holds for this visit only.
    }
  }, []);
  return [on, set];
}
