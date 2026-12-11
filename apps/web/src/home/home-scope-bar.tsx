'use client';
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import type { WorkspaceRef } from '@gisik-nokma/app-core';
import { SegmentedControl } from '@gisik-nokma/ui';
import type { HomeScope, StartFrom } from './home-scope.js';

type Option = { value: string; label: string };

/**
 * A disclosure of checkboxes. Escape closes it and is marked handled (`preventDefault`), so the number highlight's own Escape listener skips it:
 * one Escape closes the panel, the next clears the highlight (29.340). It listens in the CAPTURE phase so it runs before a listener the highlight
 * registered earlier on the same target.
 */
export function ScopeMultiSelect(p: {
  label: string;
  options: readonly Option[];
  value: readonly string[];
  allLabel: string;
  minOne?: boolean;
  onChange: (v: string[]) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus(); // the panel unmounts with focus on a checkbox: hand it back to the button that opened it
      }
    };
    const onDown = (e: MouseEvent): void => {
      if (root.current !== null && !root.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open]);
  const everyOne = p.minOne !== true && p.value.length === 0; // an empty list means "all" where one may be empty
  const all = everyOne || p.value.length === p.options.length;
  const summary = all ? p.allLabel : p.value.length === 1 ? (p.options.find((o) => o.value === p.value[0])?.label ?? p.allLabel) : `${p.value.length} selected`;
  const toggle = (v: string): void => {
    const base = everyOne ? p.options.map((o) => o.value) : [...p.value];
    const next = base.includes(v) ? base.filter((x) => x !== v) : [...base, v];
    if (p.minOne === true && next.length === 0) return; // at least one workspace stays selected
    p.onChange(next.length === p.options.length && p.minOne !== true ? [] : next); // every project is stored as "all projects"
  };
  return (
    <div
      className="gn-home__multi"
      ref={root}
      // Focus leaving the panel for somewhere outside closes it (Tab past the last row). A null `relatedTarget` (a click on a checkbox Safari does not focus) is not leaving.
      onBlur={(e) => {
        if (open && e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button type="button" className="gn-home__multi-btn" ref={trigger} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(!open)}>
        <span className="gn-home__multi-label">{p.label}</span> <span className="gn-home__multi-value">{summary}</span>
      </button>
      {open && (
        <div className="gn-home__multi-panel" id={panelId} role="group" aria-label={p.label}>
          {p.options.map((o) => (
            <label key={o.value} className="gn-home__multi-row">
              <input type="checkbox" checked={everyOne ? true : p.value.includes(o.value)} onChange={() => toggle(o.value)} /> {o.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Home's ONE scope bar (HM-1, D-W4-22): Workspaces, Projects, Start from. `Home views` sits under the numbers (`HomeBody`). */
export function HomeScopeBar(p: { workspaces: readonly WorkspaceRef[]; scope: HomeScope; onChange: (s: HomeScope) => void }): ReactElement {
  const picked = p.workspaces.filter((w) => p.scope.workspaceIds.includes(w.id));
  const many = picked.length > 1;
  // Archived projects are not offered, but stay in the numbers (D-W4-7).
  const projectOptions: Option[] = picked.flatMap((w) =>
    w.projects.filter((pr) => !pr.archived).map((pr) => ({ value: pr.id, label: many ? `${w.name} / ${pr.name}` : pr.name })),
  );
  return (
    <div className="gn-home__scope" aria-label="Home scope" role="group">
      <ScopeMultiSelect
        label="Workspaces"
        minOne
        allLabel="All"
        value={p.scope.workspaceIds}
        options={p.workspaces.map((w) => ({ value: w.id, label: w.name }))}
        onChange={(ids) => p.onChange({ ...p.scope, workspaceIds: ids, projectIds: [] })}
      />
      <ScopeMultiSelect label="Projects" allLabel="All" value={p.scope.projectIds} options={projectOptions} onChange={(ids) => p.onChange({ ...p.scope, projectIds: ids })} />
      <div className="gn-home__from">
        <span className="gn-home__from-label" aria-hidden="true">
          Start from
        </span>
        <SegmentedControl<StartFrom>
          variant="radio"
          aria-label="Start from"
          value={p.scope.start}
          onChange={(start) => p.onChange({ ...p.scope, start })}
          options={[
            { value: 'me', label: 'Me' },
            { value: 'everyone', label: 'Everyone' },
          ]}
        />
      </div>
    </div>
  );
}
