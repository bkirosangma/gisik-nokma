import { useState, type ReactElement } from 'react';
import type { TimelineTrayItem } from '@gisik-nokma/domain';
import { COPY, reachedSentence, trayActionField, trayActionLabel } from './labels.js';

export type TimelineTrayProps = {
  items: readonly TimelineTrayItem[];
  total: number;
  onOpenField: (ticketId: string, field: 'dates' | 'estimate') => void;
  onMore?: () => void;
  /** A phone: the tray is a bottom disclosure, closed until opened (TG-7). */
  disclosure?: boolean;
};

/** TG-6: the foot of the graph, outside the scrolling canvas. */
export function TimelineTray(p: TimelineTrayProps): ReactElement | null {
  const [open, setOpen] = useState(!p.disclosure);
  if (p.total === 0 && p.items.length === 0) return null;
  const list = (
    <ul className="gn-tlg-tray-list">
      {p.items.map((t) => (
        <li key={t.id} className="gn-tlg-tray-row">
          <span className="gn-tlg-tray-key">{t.draft ? 'Draft' : (t.key ?? '')}</span>
          <span className="gn-tlg-tray-title">{t.title}</span>
          {t.reachedBy !== null && <span className="gn-tlg-tray-reached">{reachedSentence(t.reachedBy)}</span>}
          <button type="button" className="gn-button gn-tlg-tray-action" onClick={() => p.onOpenField(t.id, trayActionField(t.reason))}>{trayActionLabel(t.reason)}</button>
        </li>
      ))}
      {p.items.length < p.total && p.onMore !== undefined && (
        <li><button type="button" className="gn-button gn-tlg-tray-more" onClick={p.onMore}>{`Show more (${p.total - p.items.length})`}</button></li>
      )}
    </ul>
  );
  return (
    <section className="gn-tlg-tray" aria-label={COPY.trayHeading}>
      {p.disclosure ? (
        <button type="button" className="gn-tlg-tray-head" aria-expanded={open} onClick={() => setOpen(!open)}>{`${COPY.trayHeading} (${p.total})`}</button>
      ) : (
        <h3 className="gn-tlg-tray-head">{COPY.trayHeading}</h3>
      )}
      {open && list}
    </section>
  );
}
