'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

/** "Open note" leaves the sheet for the note's own page, `/notes/<id>` (`workspace-notes-section.tsx:235` links the same path). */
export function useOpenNote(): (noteId: string) => void {
  const router = useRouter();
  return useCallback((noteId) => router.push(`/notes/${noteId}`), [router]);
}
