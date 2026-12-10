import type { ReactElement } from 'react';
import { SegmentedControl } from '@gisik-nokma/ui';
import { COPY, linkChip } from './labels.js';
import { nearestZoom, zoomNameOf, type ZoomName } from './geometry.js';

export type TimelineToolbarProps = {
  ppd: number;
  onZoom: (name: ZoomName) => void;
  onToday: () => void;
  plannedVsActual: boolean;
  onTogglePlanned: (v: boolean) => void;
  linkCount: number;
};

/**
 * The Timeline view's one bar (TG-4, TG-7): Today, the zoom radio group, the Planned vs actual switch and the link count. There is NO
 * Earlier / Later / Previous / Next control: the canvas pans by the pointer, the wheel, a touch and the keyboard (29.324).
 */
export function TimelineToolbar(p: TimelineToolbarProps): ReactElement {
  const name = zoomNameOf(p.ppd) ?? nearestZoom(p.ppd);
  return (
    <div className="gn-tlg-toolbar">
      <button type="button" className="gn-button gn-tlg-today-btn" onClick={p.onToday}>{COPY.today}</button>
      <SegmentedControl<ZoomName>
        variant="radio"
        aria-label={COPY.zoomLabel}
        value={name}
        onChange={p.onZoom}
        options={[{ value: 'day', label: COPY.day }, { value: 'week', label: COPY.week }, { value: 'month', label: COPY.month }]}
      />
      <button type="button" role="switch" aria-checked={p.plannedVsActual} className="gn-tlg-switch" onClick={() => p.onTogglePlanned(!p.plannedVsActual)}>
        <span className="gn-tlg-switch-track" aria-hidden="true" />
        {COPY.plannedVsActual}
      </button>
      <span className="gn-tlg-links">{linkChip(p.linkCount)}</span>
    </div>
  );
}
