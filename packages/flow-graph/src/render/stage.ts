import type { DrawnEdge, DrawnNode, DrawnNote, DrawnPill, Scene } from '../scene/types.js';
import type { Point } from '../types.js';
import { centreCamera, centreOf, fitCamera, type Camera, ZOOM } from './fit.js';
import { handleRect, nodeAt, pickAt, type Pick } from './pick.js';

const SVG = 'http://www.w3.org/2000/svg';
/** A node that moves glides this long (spec §9.3); a new node or edge fades in over the same time. */
export const GLIDE_MS = 240;
const FLASH_MS = 1200;
const TAP_PX = 6;
const TAP_MS = 600;
const DOUBLE_MS = 350;

/** What the stage needs of a camera. `CameraAdapter` (`@gisik-nokma/viewport`) satisfies it; a test passes a fake. */
export interface FlowCamera {
  toWorld(px: Point): Point;
  getCamera(): Camera;
  camera(target: Partial<Camera>, options?: { instant?: boolean; maxMs?: number }): void;
}

export type StageEvents = {
  onPick?: (pick: Pick | null) => void;
  onOpen?: (id: string) => void;
  onAdd?: (id: string) => void;
  onHover?: (pick: Pick | null) => void;
  /** A link dragged from a node's "+" handle onto another node (WG-4). Leave it unset where dragging is off (the phone): the handle then only taps. */
  onLink?: (fromId: string, toId: string) => void;
};

export type StageOptions = {
  reducedMotion?: () => boolean;
  /** Replaced in tests so a flash can be waited out without a clock. */
  schedule?: (callback: () => void, ms: number) => void;
};

let stageCount = 0;

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function place(node: HTMLElement, rect: { x: number; y: number; width: number; height: number }): void {
  node.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
  node.style.width = `${rect.width}px`;
  node.style.height = `${rect.height}px`;
}

/**
 * The Workflow graph's renderer (spec §9.2, option B): SVG paths for the edges and the dotted note lines, DOM boxes for nodes,
 * notes, pills and edge labels, all inside ONE transformed layer that the shared camera moves. Colours are CSS classes over
 * token variables (`ui.css`), so a theme change repaints without this class being told; `refreshTheme` is therefore not needed.
 *
 * The camera captures the pointer while it pans, so no `click` ever reaches a node: taps are recognised here from the
 * down/up pair and resolved by geometry (`pickAt`).
 */
export class FlowStage {
  readonly viewport: HTMLElement;
  readonly layer: HTMLElement;
  private readonly doc: Document;
  private readonly svg: SVGSVGElement;
  private readonly overlay: HTMLElement;
  private readonly markerId: string;
  private scene: Scene | null = null;
  private selected: string | null = null;
  private hovered: string | null = null;
  private camera: FlowCamera | null = null;
  private events: StageEvents = {};
  private down: { x: number; y: number; t: number } | null = null;
  private lastTap: { id: string; t: number } | null = null;
  private linking: { from: string; moved: boolean; pointerId: number } | null = null;
  private readonly rubber: SVGPathElement;
  private readonly nodes = new Map<string, HTMLElement>();
  private readonly notes = new Map<string, HTMLElement>();
  private readonly pills = new Map<string, HTMLElement>();
  private readonly labels = new Map<string, HTMLElement>();
  private readonly paths = new Map<string, SVGPathElement>();
  private readonly lines = new Map<string, SVGPolylineElement>();
  private handle: HTMLElement;
  private readonly removers: Array<() => void> = [];
  private readonly reduced: () => boolean;
  private readonly schedule: (callback: () => void, ms: number) => void;

  constructor(host: HTMLElement, options: StageOptions = {}) {
    this.doc = host.ownerDocument;
    this.reduced = options.reducedMotion ?? ((): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.schedule = options.schedule ?? ((callback, ms): void => void setTimeout(callback, ms));
    stageCount += 1;
    this.markerId = `gn-flow-arrow-${stageCount}`;
    this.viewport = el(this.doc, 'div', 'gn-flow');
    this.viewport.tabIndex = 0;
    this.viewport.setAttribute('role', 'img');
    this.layer = el(this.doc, 'div', 'gn-flow__layer');
    this.svg = this.doc.createElementNS(SVG, 'svg');
    this.svg.setAttribute('class', 'gn-flow__edges');
    this.svg.setAttribute('aria-hidden', 'true');
    this.svg.innerHTML = [
      '<defs>',
      `<marker id="${this.markerId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="gn-flow__arrow" d="M0 0 L10 5 L0 10 z"/></marker>`,
      '</defs>',
    ].join('');
    this.rubber = this.doc.createElementNS(SVG, 'path');
    this.rubber.setAttribute('class', 'gn-flow-rubber');
    this.rubber.style.display = 'none';
    this.svg.append(this.rubber);
    this.overlay = el(this.doc, 'div', 'gn-flow__nodes');
    this.handle = el(this.doc, 'div', 'gn-flow__add', '+');
    this.handle.hidden = true;
    this.layer.append(this.svg, this.overlay);
    this.viewport.append(this.layer);
    host.append(this.viewport);
    this.listen('pointerdown', (e) => this.onDown(e as PointerEvent));
    this.listen('pointerup', (e) => this.onUp(e as PointerEvent));
    this.listen('pointermove', (e) => this.onMove(e as PointerEvent));
    this.listen('pointercancel', () => this.abandonLink());
    this.listen('keydown', (e) => this.onKey(e as KeyboardEvent));
  }

  setLabel(text: string): void {
    this.viewport.setAttribute('aria-label', text);
  }
  on(events: StageEvents): void {
    this.events = events;
    this.moveHandle();
  }
  attachCamera(camera: FlowCamera | null): void {
    this.camera = camera;
  }
  get current(): Scene | null {
    return this.scene;
  }

  /**
   * Draws a scene. Elements are keyed by id and reused, so a live event touches only what changed. `glide` makes nodes that moved
   * slide to their new place and new things fade in; `first` and reduced motion draw at once.
   */
  setScene(scene: Scene, mode: 'first' | 'glide' = 'first'): void {
    const animate = mode === 'glide' && !this.reduced();
    this.layer.classList.toggle('gn-flow__layer--glide', animate);
    this.scene = scene;
    this.svg.setAttribute('width', String(scene.width));
    this.svg.setAttribute('height', String(scene.height));
    this.layer.dataset['orientation'] = scene.orientation;
    this.sync(this.nodes, scene.nodes.map((n) => [n.node.id, n] as const), (d, existing) => this.drawNode(d, existing), animate, this.overlay);
    this.sync(this.notes, scene.notes.map((n) => [`${n.ticketId}:${n.id}`, n] as const), (d, existing) => this.drawNote(d, existing), animate, this.overlay);
    this.sync(this.pills, scene.pills.map((p) => [`${p.nodeId}:${p.kind}`, p] as const), (d, existing) => this.drawPill(d, existing), animate, this.overlay);
    this.syncEdges(scene.edges, animate);
    this.syncLines(scene);
    this.moveHandle();
    if (animate) this.schedule(() => this.layer.classList.remove('gn-flow__layer--glide'), GLIDE_MS + 20);
  }

  setSelected(id: string | null): void {
    this.selected = id;
    for (const [nodeId, node] of this.nodes) {
      if (nodeId === id) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
    }
    this.moveHandle();
  }

  /** A brief ring on the nodes that just changed by a live event (WG-5). Instant under reduced motion: no ring. */
  highlight(ids: readonly string[]): void {
    if (this.reduced()) return;
    for (const id of ids) {
      const node = this.nodes.get(id);
      if (node === undefined) continue;
      node.classList.add('gn-flow-node--flash');
      this.schedule(() => node.classList.remove('gn-flow-node--flash'), FLASH_MS);
    }
  }

  fit(instant = false): void {
    if (this.scene === null || this.camera === null) return;
    const target = fitCamera(this.scene, { width: this.viewport.clientWidth, height: this.viewport.clientHeight });
    this.camera.camera(target, { instant, maxMs: 450 });
  }
  focusNode(id: string, instant = false): void {
    const drawn = this.scene?.nodes.find((n) => n.node.id === id);
    if (drawn === undefined || this.camera === null) return;
    const zoom = Math.max(this.camera.getCamera().zoom, 0.8);
    this.camera.camera(centreCamera(drawn.rect, { width: this.viewport.clientWidth, height: this.viewport.clientHeight }, zoom), { instant });
  }
  zoomBy(factor: number): void {
    if (this.camera === null) return;
    const cam = this.camera.getCamera();
    this.camera.camera({ zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, cam.zoom * factor)) });
  }

  destroy(): void {
    for (const remove of this.removers.splice(0)) remove();
    this.viewport.remove();
    this.nodes.clear();
    this.notes.clear();
    this.pills.clear();
    this.labels.clear();
    this.paths.clear();
    this.lines.clear();
    this.scene = null;
    this.camera = null;
  }

  // ---- drawing ----
  private sync<T>(cache: Map<string, HTMLElement>, entries: ReadonlyArray<readonly [string, T]>, draw: (item: T, existing: HTMLElement | null) => HTMLElement, animate: boolean, parent: HTMLElement): void {
    const keep = new Set<string>();
    for (const [key, item] of entries) {
      keep.add(key);
      const existing = cache.get(key) ?? null;
      const node = draw(item, existing);
      if (existing === null) {
        cache.set(key, node);
        parent.append(node);
        if (animate) node.classList.add('gn-flow__enter');
      }
    }
    for (const [key, node] of cache) {
      if (keep.has(key)) continue;
      node.remove();
      cache.delete(key);
    }
  }

  private drawNode(d: DrawnNode, existing: HTMLElement | null): HTMLElement {
    const node = existing ?? el(this.doc, 'div', 'gn-flow-node');
    const { node: n } = d;
    node.dataset['nodeId'] = n.id;
    node.dataset['shape'] = n.shape;
    node.dataset['category'] = n.category;
    if (n.draft) node.dataset['draft'] = 'true';
    else delete node.dataset['draft'];
    if (n.notTaken !== null) node.dataset['notTaken'] = 'true';
    else delete node.dataset['notTaken'];
    place(node, d.rect);
    node.replaceChildren();
    if (n.shape === 'decision') {
      const diamond = this.doc.createElementNS(SVG, 'svg');
      diamond.setAttribute('class', 'gn-flow-node__diamond');
      diamond.setAttribute('viewBox', `0 0 ${d.rect.width} ${d.rect.height}`);
      diamond.setAttribute('preserveAspectRatio', 'none');
      const w = d.rect.width;
      const h = d.rect.height;
      diamond.innerHTML = `<polygon points="${w / 2},1 ${w - 1},${h / 2} ${w / 2},${h - 1} 1,${h / 2}"/>`;
      node.append(diamond);
    }
    const head = el(this.doc, 'div', 'gn-flow-node__head');
    head.append(el(this.doc, 'span', 'gn-flow-node__dot'));
    head.append(el(this.doc, 'span', 'gn-flow-node__status', n.notTaken !== null ? n.notTaken.chip : n.statusWord));
    const key = n.draft ? 'Draft' : `${n.key ?? ''}${n.round >= 2 ? ` ↺${n.round}` : ''}`;
    head.append(el(this.doc, 'span', 'gn-flow-node__key', key));
    if (n.waitForAll) {
      const glyph = el(this.doc, 'span', 'gn-flow-node__wait', '⋂');
      glyph.title = 'Waits for all incoming';
      head.append(glyph);
    }
    if (n.assigneeInitials !== null) head.append(el(this.doc, 'span', 'gn-flow-node__who', n.assigneeInitials));
    node.append(head);
    const title = el(this.doc, 'div', 'gn-flow-node__title');
    for (const line of d.lines) title.append(el(this.doc, 'span', 'gn-flow-node__line', line));
    node.append(title);
    if (n.shape === 'decision' && (n.outcome !== null || n.passCount >= 2)) {
      // Two chips, never one string joined with a middle dot: the product has no " · " in anything a person reads.
      const chips = el(this.doc, 'div', 'gn-flow-node__chips');
      if (n.outcome !== null) chips.append(el(this.doc, 'span', 'gn-flow-node__outcome', n.outcome));
      if (n.passCount >= 2) chips.append(el(this.doc, 'span', 'gn-flow-node__outcome gn-flow-node__outcome--pass', `Pass ${n.passCount}`));
      node.append(chips);
    }
    node.title = n.notTaken?.tooltip ?? '';
    if (n.id === this.selected) node.setAttribute('aria-current', 'true');
    return node;
  }

  private drawNote(d: DrawnNote, existing: HTMLElement | null): HTMLElement {
    const node = existing ?? el(this.doc, 'div', 'gn-flow-note');
    if (existing === null) {
      // Keyboard (WG-7, WG-10): a note block is a tab stop; Enter or Space picks it as a tap would. The viewport's own Enter is for the selected ticket, so this one stops there.
      node.tabIndex = 0;
      node.setAttribute('role', 'button');
      node.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        const more = node.dataset['moreCount'];
        this.events.onPick?.({ kind: 'note', id: node.dataset['noteId'] ?? '', ticketId: node.dataset['ticketId'] ?? '', more: more === undefined || more === '' ? null : Number(more) });
      });
    }
    node.setAttribute('aria-label', d.lines.join(' '));
    node.dataset['noteId'] = d.id;
    node.dataset['ticketId'] = d.ticketId;
    node.dataset['more'] = d.more === null ? 'false' : 'true';
    node.dataset['moreCount'] = d.more === null ? '' : String(d.more);
    place(node, d.rect);
    node.replaceChildren(el(this.doc, 'span', 'gn-flow-note__glyph'), el(this.doc, 'span', 'gn-flow-note__title', d.lines.join(' ')));
    return node;
  }

  private drawPill(d: DrawnPill, existing: HTMLElement | null): HTMLElement {
    const node = existing ?? el(this.doc, 'div', `gn-flow-pill gn-flow-pill--${d.kind}`, d.kind === 'start' ? 'Start' : 'End');
    place(node, d.rect);
    return node;
  }

  private syncEdges(edges: readonly DrawnEdge[], animate: boolean): void {
    const keep = new Set<string>();
    const redrawn: SVGPathElement[] = [];
    for (const drawn of edges) {
      const id = drawn.edge.id;
      keep.add(id);
      let path = this.paths.get(id);
      if (path === undefined) {
        path = this.doc.createElementNS(SVG, 'path');
        this.paths.set(id, path);
        this.svg.append(path);
        if (animate) redrawn.push(path);
      } else if (animate && path.getAttribute('d') !== drawn.path) redrawn.push(path);
      path.setAttribute('d', drawn.path);
      path.setAttribute('class', this.edgeClass(drawn));
      if (drawn.edge.kind === 'leads_to') path.setAttribute('marker-end', `url(#${this.markerId})`);
      else path.removeAttribute('marker-end');
      path.dataset['edgeId'] = id;
      path.replaceChildren();
      if (drawn.edge.tooltip !== null) {
        const title = this.doc.createElementNS(SVG, 'title');
        title.textContent = drawn.edge.tooltip;
        path.append(title);
      }
      const label = this.labels.get(id);
      if (drawn.label === null) {
        label?.remove();
        this.labels.delete(id);
      } else {
        const pill = label ?? el(this.doc, 'div', 'gn-flow-edge-label');
        pill.textContent = drawn.label.text;
        pill.dataset['edgeId'] = id;
        pill.dataset['kind'] = drawn.edge.kind;
        if (drawn.muted) pill.dataset['muted'] = 'true';
        else delete pill.dataset['muted'];
        pill.title = drawn.edge.tooltip ?? '';
        place(pill, drawn.label.rect);
        if (label === undefined) {
          this.labels.set(id, pill);
          this.overlay.append(pill);
        }
      }
    }
    for (const [id, path] of this.paths) {
      if (keep.has(id)) continue;
      path.remove();
      this.paths.delete(id);
      this.labels.get(id)?.remove();
      this.labels.delete(id);
    }
    // An edge whose route changed fades in again (a path cannot glide in every browser); one reflow restarts all the animations.
    for (const path of redrawn) path.classList.remove('gn-flow__enter');
    if (redrawn.length > 0) void this.layer.getBoundingClientRect();
    for (const path of redrawn) path.classList.add('gn-flow__enter');
  }

  private edgeClass(drawn: DrawnEdge): string {
    const parts = ['gn-flow-edge', `gn-flow-edge--${drawn.edge.kind === 'blocks' ? 'blocks' : 'flow'}`];
    if (drawn.edge.loop) parts.push('gn-flow-edge--loop');
    if (drawn.muted) parts.push('gn-flow-edge--muted');
    if (drawn.edge.chosen === false) parts.push('gn-flow-edge--unchosen');
    return parts.join(' ');
  }

  /** The dotted note lines: one polyline each, dash `2 4`, round caps, no arrowhead (WG-7). */
  private syncLines(scene: Scene): void {
    const keep = new Set<string>();
    for (const c of scene.connectors) {
      keep.add(c.ticketId);
      let line = this.lines.get(c.ticketId);
      if (line === undefined) {
        line = this.doc.createElementNS(SVG, 'polyline');
        line.setAttribute('class', 'gn-flow-note-line');
        this.lines.set(c.ticketId, line);
        this.svg.append(line);
      }
      line.setAttribute('points', c.points.map((p) => `${p.x},${p.y}`).join(' '));
    }
    for (const [id, line] of this.lines) {
      if (keep.has(id)) continue;
      line.remove();
      this.lines.delete(id);
    }
  }

  private moveHandle(): void {
    const id = this.hovered ?? this.selected;
    const drawn = id === null ? undefined : this.scene?.nodes.find((n) => n.node.id === id);
    // No `onAdd`, no handle: a control that does nothing when pressed is not drawn.
    if (drawn === undefined || this.scene === null || this.events.onAdd === undefined) {
      this.handle.hidden = true;
      this.handle.remove();
      return;
    }
    place(this.handle, handleRect(drawn.rect, this.scene.orientation));
    this.handle.hidden = false;
    if (this.handle.parentElement === null) this.overlay.append(this.handle);
  }

  // ---- input ----
  private listen(type: string, handler: (e: Event) => void): void {
    this.viewport.addEventListener(type, handler);
    this.removers.push(() => this.viewport.removeEventListener(type, handler));
  }

  private local(e: { clientX: number; clientY: number }): Point {
    const rect = this.viewport.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private pickAtEvent(e: { clientX: number; clientY: number }): Pick | null {
    if (this.scene === null || this.camera === null) return null;
    return pickAt(this.scene, this.camera.toWorld(this.local(e)), this.events.onAdd === undefined ? null : (this.hovered ?? this.selected), this.camera.getCamera().zoom);
  }

  private onDown(e: PointerEvent): void {
    this.down = { ...this.local(e), t: e.timeStamp };
    const pick = this.events.onLink === undefined ? null : this.pickAtEvent(e);
    if (pick?.kind !== 'add') return;
    // The "+" handle starts a link. The camera listens on this same element and was attached after the stage, so stopping the
    // event here is what keeps it from starting a pan (stopImmediatePropagation skips the listeners added later).
    e.stopImmediatePropagation();
    this.linking = { from: pick.id, moved: false, pointerId: e.pointerId };
    this.viewport.setPointerCapture?.(e.pointerId);
  }

  private dragLink(e: PointerEvent): void {
    const link = this.linking;
    const scene = this.scene;
    if (link === null || scene === null || this.camera === null) return;
    const here = this.local(e);
    if (!link.moved && this.down !== null && Math.hypot(here.x - this.down.x, here.y - this.down.y) <= TAP_PX) return;
    link.moved = true;
    const world = this.camera.toWorld(here);
    const from = scene.nodes.find((n) => n.node.id === link.from);
    if (from === undefined) return;
    const start = centreOf(handleRect(from.rect, scene.orientation));
    this.rubber.setAttribute('d', `M${start.x} ${start.y} L${world.x} ${world.y}`);
    this.rubber.style.display = '';
    this.markLinkTarget(nodeAt(scene, world, link.from));
  }

  private markLinkTarget(id: string | null): void {
    for (const [nodeId, node] of this.nodes) {
      if (nodeId === id) node.dataset['linkTarget'] = 'true';
      else delete node.dataset['linkTarget'];
    }
  }

  /** Esc and pointercancel: end the drag, give the pointer back and forget the press, so the release that follows is not a tap. */
  private abandonLink(): void {
    this.endLink();
    this.down = null;
  }

  private endLink(): void {
    if (this.linking !== null) this.viewport.releasePointerCapture?.(this.linking.pointerId);
    this.linking = null;
    this.rubber.style.display = 'none';
    this.markLinkTarget(null);
  }

  private onUp(e: PointerEvent): void {
    const link = this.linking;
    if (link !== null) {
      const dropped = link.moved && this.scene !== null && this.camera !== null ? nodeAt(this.scene, this.camera.toWorld(this.local(e)), link.from) : null;
      this.endLink();
      if (link.moved) {
        this.down = null;
        if (dropped !== null) this.events.onLink?.(link.from, dropped);
        return;
      }
    }
    const down = this.down;
    this.down = null;
    if (down === null) return;
    const up = this.local(e);
    if (Math.hypot(up.x - down.x, up.y - down.y) > TAP_PX || e.timeStamp - down.t > TAP_MS) return;
    const pick = this.pickAtEvent(e);
    if (pick?.kind === 'add') {
      this.events.onAdd?.(pick.id);
      return;
    }
    this.events.onPick?.(pick);
    if (pick?.kind === 'node') {
      const again = this.lastTap?.id === pick.id && e.timeStamp - this.lastTap.t < DOUBLE_MS;
      this.lastTap = again ? null : { id: pick.id, t: e.timeStamp };
      if (again) this.events.onOpen?.(pick.id);
    } else this.lastTap = null;
  }

  private onMove(e: PointerEvent): void {
    if (this.linking !== null) {
      this.dragLink(e);
      return;
    }
    if (e.buttons !== 0) return;
    const pick = this.pickAtEvent(e);
    const id = pick?.kind === 'node' ? pick.id : pick?.kind === 'add' ? pick.id : null;
    this.viewport.style.cursor = pick === null ? '' : 'pointer';
    if (id === this.hovered) return;
    // The handle belongs to the node it follows: leaving the node for the handle must not drop it.
    this.hovered = id;
    this.moveHandle();
    this.events.onHover?.(pick);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.linking !== null) {
      this.abandonLink();
      return;
    }
    if (this.selected === null || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      this.events.onOpen?.(this.selected);
    } else if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      this.events.onAdd?.(this.selected);
    }
  }
}
