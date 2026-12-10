import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB = resolve(__dirname, '../..');
const HOSTS = ['app/my-work/page.tsx', 'app/w/[workspaceId]/p/[projectId]/page.tsx', 'src/notes/note-document.tsx'];

/**
 * The text of every `<TicketSheet ... />` element in a file (the first `/>` at depth zero after the tag), with comments blanked
 * first: the project page's attribute-position comment on the editor prop QUOTES `<TicketSheet editorSlot={TicketEditorSlot} />`,
 * and a raw scan ends the real element at that `/>`, before every prop declared after the comment.
 */
function ticketSheetElements(source: string): string[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out: string[] = [];
  let from = 0;
  for (;;) {
    const start = text.indexOf('<TicketSheet', from);
    if (start === -1) return out;
    let depth = 0;
    let i = start;
    for (; i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      else if (text[i] === '}') depth -= 1;
      else if (depth === 0 && text.startsWith('/>', i)) break;
    }
    out.push(text.slice(start, i + 2));
    from = i + 2;
  }
}

describe('29.259 every TicketSheet host mounts the Workflow view', () => {
  it('29.259 each host passes workflowGraphSlot={TicketWorkflowTab} in every <TicketSheet> it renders; control: the reader finds at least one element per host', () => {
    for (const host of HOSTS) {
      const elements = ticketSheetElements(readFileSync(join(WEB, host), 'utf8'));
      expect(elements.length, host).toBeGreaterThan(0);
      for (const element of elements) {
        // control: the span is the WHOLE element. `onDeleted={` sits late in all three, so a reader that stops early fails
        // here rather than on the prop under test.
        expect(element, host).toContain('onDeleted={');
        expect(element, host).toContain('workflowGraphSlot={TicketWorkflowTab}');
      }
    }
  });
});
