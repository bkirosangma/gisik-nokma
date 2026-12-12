import { Button, PlusIcon } from '@gisik-nokma/ui';

export interface ColumnCreateButtonProps {
  /** The column's state name; the accessible name is "Create ticket in <stateName>". */
  stateName: string;
  /** Whether this column's state can take a new ticket: the column's own `creatable` flag, never re-derived by category. */
  creatable: boolean;
  /** The shell's create handler; absent means the whole affordance is absent (no dead control). */
  onCreate: (() => void) | undefined;
}

/**
 * The one "+ Create ticket" control at the BOTTOM of a board column (spec R2, 2026-12-11), shared by the
 * project board and the My work board. It renders only for a column whose state is `creatable` and only when
 * the shell wired a handler. The ghost `Button` already carries the 44 px floor, the declared label contrast
 * pair and the focus ring; this adds no colour and no motion of its own.
 */
export function ColumnCreateButton({ stateName, creatable, onCreate }: ColumnCreateButtonProps) {
  if (onCreate === undefined || !creatable) return null;
  return (
    <div className="gn-board__column-create">
      <Button aria-label={`Create ticket in ${stateName}`} onClick={onCreate}>
        <PlusIcon />
        Create ticket
      </Button>
    </div>
  );
}
