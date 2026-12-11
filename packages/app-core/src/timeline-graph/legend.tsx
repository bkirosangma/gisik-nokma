import type { ReactElement } from 'react';
import { COPY } from './labels.js';

/** The three bar fills, each with its mark (colour is never alone, TG-4), and the fourth entry only when a node waits for all (29.324). */
export function TimelineLegend({ waitsForAll }: { waitsForAll: boolean }): ReactElement {
  const rows: { style: 'done' | 'active' | 'planned' | 'wait'; mark: string; text: string }[] = [
    { style: 'done', mark: '✓', text: COPY.legendDone },
    { style: 'active', mark: '▶', text: COPY.legendActive },
    { style: 'planned', mark: '', text: COPY.legendPlanned },
    ...(waitsForAll ? [{ style: 'wait' as const, mark: '', text: COPY.legendWaitAll }] : []),
  ];
  return (
    <ul className="gn-tlg-legend" aria-label="Legend">
      {rows.map((r) => (
        <li key={r.style} data-style={r.style}>
          <span className="gn-tlg-swatch" data-style={r.style} aria-hidden="true">{r.mark}</span>
          {r.text}
        </li>
      ))}
    </ul>
  );
}
