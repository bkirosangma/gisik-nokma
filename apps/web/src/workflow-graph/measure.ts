import type { SceneContext } from '@gisik-nokma/flow-graph';

/** Wide enough that a missed measurement over-wraps rather than overlaps. */
const FALLBACK_PX_PER_CHAR = 6.4;

/**
 * Text measurement for the blocks, from a canvas in the page's own font. The widths feed the layout (spec §9.3: ELK is given the
 * measured sizes), so they must match what the CSS draws: 13 px / 600 for a title, 11 px / 600 for an edge label (`ui.css`,
 * `.gn-flow-node__title`, `.gn-flow-edge-label`). Without a 2D context (no canvas) a fixed width per character is used.
 */
export function browserContext(doc: Document = document): SceneContext {
  const family = doc.defaultView?.getComputedStyle(doc.body).fontFamily || 'system-ui, sans-serif';
  const context = doc.createElement('canvas').getContext('2d');
  const widthIn =
    (font: string) =>
    (text: string): number => {
      if (context === null) return text.length * FALLBACK_PX_PER_CHAR;
      context.font = font;
      return context.measureText(text).width;
    };
  const title = widthIn(`600 13px ${family}`);
  const label = widthIn(`600 11px ${family}`);
  return { measure: title, labelSize: (text) => ({ width: Math.ceil(label(text)) + 16, height: 22 }) };
}
