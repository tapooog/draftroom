import '../styles/telemetry-finale.css';
import { clamp, easeOutQuint, remap, sliceTextByProgress } from '../engine/math';
import {
  AGENTS,
  type AgentId,
  type AgentTrack,
  type AppHooks,
  type SectionModule,
  type SectionUpdateContext,
} from '../types/choreography';

const HEADING = 'Built in real time, one scroll at a time.';
const COPY = 'Drop a block below and summon the five agents to refine it.';
const GRID = 16;

type BlockKind = 'frame' | 'headline' | 'note' | 'button' | 'chart';

interface BlockRecord {
  el: HTMLElement;
  kind: BlockKind;
  x: number;
  y: number;
  starter: boolean;
  userMoved: boolean;
}

const AGENT_ORDER: readonly AgentId[] = ['lin', 'maren', 'kaito', 'sora', 'devon'];

const REFINE_LABEL: Record<AgentId, string> = {
  lin: 'Snap block to grid',
  maren: 'Refine the copy',
  kaito: 'Lock the controls',
  sora: 'Polish the surface',
  devon: 'Stamp refined',
};

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      { at: 0, targetId: 'finale-heading', anchor: 'top-left', action: 'move', label: 'Approach the finale', offsetX: 8, offsetY: 8 },
      { at: 0.16, targetId: 'finale-toolbar', anchor: 'top-left', action: 'drag', label: 'Drag the palette bar', marqueeTargetId: 'finale-toolbar' },
      { at: 0.34, targetId: 'finale-toolbar', anchor: 'bottom-right', action: 'click', label: 'Lock toolbar frame', snapAxis: 'x' },
      { at: 0.38, targetId: 'finale-board', anchor: 'top-left', action: 'drag', label: 'Drag the sandbox board', marqueeTargetId: 'finale-board' },
      { at: 0.62, targetId: 'finale-board', anchor: 'bottom-right', action: 'click', label: 'Snap the board', snapAxis: 'both' },
      { at: 0.82, targetId: 'finale-footer', anchor: 'left-mid', action: 'move', label: 'Reach the footer', offsetX: 8 },
      { at: 1, targetId: 'finale-board', anchor: 'center', action: 'verify', label: 'Board aligned' },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      { at: 0, targetId: 'finale-heading', anchor: 'left-mid', action: 'type', label: 'Type the closing line', offsetX: 14 },
      { at: 0.34, targetId: 'finale-copy', anchor: 'left-mid', action: 'type', label: 'Type the invitation', offsetX: 10 },
      { at: 0.6, targetId: 'finale-board', anchor: 'center', action: 'type', label: 'Refine a headline', offsetY: -8 },
      { at: 0.84, targetId: 'finale-footer', anchor: 'bottom-left', action: 'idle', label: 'Names in the footer', offsetX: 10, offsetY: -8 },
      { at: 1, targetId: 'finale-heading', anchor: 'right-mid', action: 'verify', label: 'Finale copy set', offsetX: -6 },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      { at: 0, targetId: 'finale-toolbar', anchor: 'center', action: 'move', label: 'Open the palette' },
      { at: 0.32, targetId: 'finale-toolbar', anchor: 'right-mid', action: 'click', label: 'Summon the agents', offsetX: -8 },
      { at: 0.58, targetId: 'finale-board', anchor: 'center', action: 'click', label: 'Place a block' },
      { at: 0.84, targetId: 'finale-footer', anchor: 'right-mid', action: 'idle', label: 'Note the shortcuts', offsetX: -8 },
      { at: 1, targetId: 'finale-toolbar', anchor: 'center', action: 'verify', label: 'Controls locked' },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      { at: 0, targetId: 'finale-board', anchor: 'top-right', action: 'move', label: 'Enter the sandbox', offsetX: -10, offsetY: 10 },
      { at: 0.4, targetId: 'finale-board', anchor: 'center', action: 'polish', label: 'Polish the surface' },
      { at: 0.68, targetId: 'finale-heading', anchor: 'bottom-mid', action: 'polish', label: 'Settle the heading', offsetY: -4 },
      { at: 0.88, targetId: 'finale-footer', anchor: 'center', action: 'polish', label: 'Finish the footer' },
      { at: 1, targetId: 'finale-board', anchor: 'bottom-right', action: 'verify', label: 'Surface refined', offsetX: -12, offsetY: -10 },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      { at: 0, targetId: 'finale-footer', anchor: 'bottom-right', action: 'move', label: 'Check the roster', offsetX: -8, offsetY: -8 },
      { at: 0.36, targetId: 'finale-board', anchor: 'bottom-left', action: 'verify', label: 'Verify the board', offsetX: 14, offsetY: -12 },
      { at: 0.62, targetId: 'finale-toolbar', anchor: 'top-mid', action: 'verify', label: 'Verify the palette', offsetY: 8 },
      { at: 0.84, targetId: 'finale-heading', anchor: 'top-right', action: 'verify', label: 'Verify the heading', offsetX: -8, offsetY: 6 },
      { at: 1, targetId: 'finale-footer', anchor: 'center', action: 'verify', label: 'Canvas shipped' },
    ],
  },
];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  attrs?: Record<string, string>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  }
  return node;
}

function snap16(value: number): number {
  return Math.round(value / GRID) * GRID;
}

function setBuilt(node: HTMLElement, built: boolean): void {
  if (built) node.setAttribute('data-built', 'true');
  else node.removeAttribute('data-built');
}

const BLOCK_COPY: Record<BlockKind, { kind: string; title: string; detail: string }> = {
  frame: { kind: 'Frame', title: 'Open frame', detail: '8-column span' },
  headline: { kind: 'Headline', title: 'New headline', detail: 'Display size' },
  note: { kind: 'Note', title: 'Alignment note', detail: '16px grid' },
  button: { kind: 'Control', title: 'Primary action', detail: 'Interactive pill' },
  chart: { kind: 'Chart', title: 'Distribution plot', detail: '5-bar scaleY series' },
};

export const finaleSection: SectionModule = {
  id: 'finale',
  title: 'Shipped canvas',
  mount(container, hooks: AppHooks) {
    const section = el('section', 'scroll-stage finale-stage', { id: 'finale' });
    section.setAttribute('aria-labelledby', 'finale-heading');

    const sticky = el('div', 'stage-sticky');
    const layout = el('div', 'container finale-layout');

    const heading = el('h2', 'finale-heading build-line', {
      id: 'finale-heading',
      'data-build-id': 'finale-heading',
      'aria-label': HEADING,
    });
    const headingSizer = el('span', 'build-sizer', { 'aria-hidden': 'true' });
    headingSizer.textContent = HEADING;
    const headingTyped = el('span', 'build-typed', { 'aria-hidden': 'true' });
    heading.append(headingSizer, headingTyped);

    const copy = el('p', 'finale-copy build-line', {
      'data-build-id': 'finale-copy',
      'aria-label': COPY,
    });
    const copySizer = el('span', 'build-sizer', { 'aria-hidden': 'true' });
    copySizer.textContent = COPY;
    const copyTyped = el('span', 'build-typed', { 'aria-hidden': 'true' });
    copy.append(copySizer, copyTyped);

    const sandbox = el('div', 'finale-sandbox finale-reveal', {
      'data-build-id': 'finale-sandbox',
      'aria-label': 'Collaborative sandbox',
    });

    const toolbar = el('div', 'finale-toolbar', {
      'data-build-id': 'finale-toolbar',
      role: 'group',
      'aria-label': 'Board palette',
    });

    const addFrame = el('button', 'finale-tool', { type: 'button' });
    addFrame.textContent = 'Add frame';
    const addHeadline = el('button', 'finale-tool', { type: 'button' });
    addHeadline.textContent = 'Add headline';
    const addNote = el('button', 'finale-tool', { type: 'button' });
    addNote.textContent = 'Add note';
    const addButton = el('button', 'finale-tool', { type: 'button' });
    addButton.textContent = 'Add button';
    const addChart = el('button', 'finale-tool', { type: 'button' });
    addChart.textContent = 'Add chart';
    const clearBoard = el('button', 'finale-tool', { type: 'button' });
    clearBoard.textContent = 'Clear board';
    const summon = el('button', 'finale-tool is-primary', { type: 'button' });
    summon.textContent = 'Summon agents to refine';
    const replay = el('button', 'finale-tool', { type: 'button' });
    replay.textContent = 'Replay full build';
    toolbar.append(addFrame, addHeadline, addNote, addButton, addChart, clearBoard, summon, replay);

    const board = el('div', 'finale-board', {
      'data-build-id': 'finale-board',
      'aria-label': 'Sandbox board',
    });
    const plane = el('div', 'finale-board-plane');
    const empty = el('p', 'finale-empty');
    empty.textContent = 'Drop a frame, headline, or note.';
    plane.appendChild(empty);
    board.appendChild(plane);

    sandbox.append(toolbar, board);
    layout.append(heading, copy, sandbox);
    sticky.appendChild(layout);

    const footer = el('footer', 'finale-footer', { 'data-build-id': 'finale-footer' });
    const footerInner = el('div', 'container finale-footer-grid');
    const brand = el('div', 'finale-brand-block');
    const brandName = el('p', 'finale-brand');
    brandName.textContent = 'Draftroom';
    const brandCopy = el('p', 'finale-brand-copy');
    brandCopy.textContent = 'The canvas you just scrolled, assembled in place.';
    brand.append(brandName, brandCopy);

    const roster = el('ul', 'finale-roster');
    for (const agent of AGENTS) {
      const item = el('li', 'finale-agent');
      item.dataset.agent = agent.id;
      const swatch = el('span', 'finale-swatch', { 'aria-hidden': 'true' });
      const name = el('span', 'finale-agent-name');
      name.textContent = agent.name;
      const role = el('span', 'finale-agent-role');
      role.textContent = agent.role;
      item.append(swatch, name, role);
      roster.appendChild(item);
    }

    const keys = el('div', 'finale-keys');
    const keysLabel = el('p', 'finale-keys-label');
    keysLabel.textContent = 'Shortcuts';
    const keyList = el('ul', 'finale-key-list');
    const shortcuts: Array<[string, string]> = [
      ['Space', 'Auto-build'],
      ['B', 'Blueprint'],
      ['R', 'Replay'],
    ];
    for (const [key, label] of shortcuts) {
      const item = el('li');
      const kbd = el('kbd');
      kbd.textContent = key;
      const text = el('span');
      text.textContent = label;
      item.append(kbd, text);
      keyList.appendChild(item);
    }
    keys.append(keysLabel, keyList);
    footerInner.append(brand, roster, keys);
    footer.appendChild(footerInner);
    section.append(sticky, footer);
    container.appendChild(section);

    const records: BlockRecord[] = [];
    const timers: number[] = [];
    let destroyed = false;
    let lastHeading = '';
    let lastCopy = '';
    const abort = new AbortController();

    const syncEmpty = () => {
      empty.hidden = records.length > 0;
    };

    const place = (record: BlockRecord, snap: boolean) => {
      const maxX = Math.max(0, plane.clientWidth - record.el.offsetWidth);
      const maxY = Math.max(0, plane.clientHeight - record.el.offsetHeight);
      const nextX = snap ? Math.min(snap16(clamp(record.x, 0, maxX)), maxX) : clamp(record.x, 0, maxX);
      const nextY = snap ? Math.min(snap16(clamp(record.y, 0, maxY)), maxY) : clamp(record.y, 0, maxY);
      record.x = nextX;
      record.y = nextY;
      record.el.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
    };

    const layoutStarters = () => {
      const width = plane.clientWidth;
      if (width <= 0) return;
      const narrow = width < 560;
      for (const record of records) {
        if (!record.starter || record.userMoved) continue;
        if (record.kind === 'frame') {
          record.x = 32;
          record.y = 32;
        } else {
          record.x = narrow ? 32 : Math.min(320, Math.max(32, width - record.el.offsetWidth - 32));
          record.y = narrow ? 176 : 48;
        }
        place(record, true);
      }
    };

    const addBlock = (
      kind: BlockKind,
      x: number,
      y: number,
      starter: boolean,
      copyOverride?: { title: string; detail: string },
    ): BlockRecord => {
      const meta = BLOCK_COPY[kind];
      const block = el('article', `board-block is-${kind}`, { tabindex: '0' });
      block.setAttribute('aria-label', `${meta.kind}. ${copyOverride?.title ?? meta.title}`);
      const surface = el('div', 'board-block-surface');
      const kindLabel = el('p', 'block-kind');
      kindLabel.textContent = meta.kind;
      const title = el('p', 'block-title');
      title.textContent = copyOverride?.title ?? meta.title;
      const detail = el('p', 'block-detail');
      detail.textContent = copyOverride?.detail ?? meta.detail;
      surface.append(kindLabel, title, detail);
      if (kind === 'button') {
        const pill = el('span', 'block-pill');
        pill.textContent = 'Trigger action';
        surface.appendChild(pill);
      } else if (kind === 'chart') {
        const bars = el('div', 'block-mini-bars', { 'aria-hidden': 'true' });
        for (const scale of [0.42, 0.72, 0.94, 0.64, 0.85]) {
          const bar = el('span', 'block-mini-bar');
          bar.style.setProperty('--bar-h', String(scale));
          bars.appendChild(bar);
        }
        surface.appendChild(bars);
      }
      block.appendChild(surface);

      const record: BlockRecord = { el: block, kind, x, y, starter, userMoved: false };
      records.push(record);
      plane.appendChild(block);
      place(record, true);
      syncEmpty();

      block.addEventListener(
        'pointerdown',
        (event) => {
          if (event.button !== 0) return;
          event.stopPropagation();
          const pointerId = event.pointerId;
          block.setPointerCapture(pointerId);
          const originX = record.x;
          const originY = record.y;
          const startX = event.clientX;
          const startY = event.clientY;
          let moved = false;

          const move = (ev: PointerEvent) => {
            if (destroyed || ev.pointerId !== pointerId) return;
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
            record.x = originX + dx;
            record.y = originY + dy;
            block.classList.add('is-dragging');
            place(record, false);
          };
          const up = (ev: PointerEvent) => {
            if (ev.pointerId !== pointerId) return;
            block.removeEventListener('pointermove', move);
            block.removeEventListener('pointerup', up);
            block.removeEventListener('pointercancel', up);
            if (block.hasPointerCapture(pointerId)) block.releasePointerCapture(pointerId);
            if (destroyed) return;
            block.classList.remove('is-dragging');
            if (moved) {
              record.userMoved = true;
              place(record, true);
            } else {
              for (const other of records) other.el.classList.toggle('is-selected', other === record);
            }
          };
          block.addEventListener('pointermove', move);
          block.addEventListener('pointerup', up);
          block.addEventListener('pointercancel', up);
        },
        { signal: abort.signal },
      );

      return record;
    };

    const nextDrop = () => {
      const maxX = Math.max(GRID, plane.clientWidth - 220);
      const maxY = Math.max(GRID, plane.clientHeight - 140);
      for (let y = GRID * 2; y <= maxY; y += GRID * 3) {
        for (let x = GRID * 2; x <= maxX; x += GRID * 3) {
          const busy = records.some(
            (record) => Math.abs(record.x - x) < 80 && Math.abs(record.y - y) < 72,
          );
          if (!busy) return { x, y };
        }
      }
      return { x: GRID * 2, y: GRID * 2 };
    };

    const clearTimers = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const stampRefined = (record: BlockRecord) => {
      record.el.classList.add('is-polished');
      const surface = record.el.querySelector('.board-block-surface');
      if (!surface || surface.querySelector('.refined-badge')) return;
      const badge = el('span', 'refined-badge');
      badge.textContent = 'Refined';
      surface.appendChild(badge);
    };

    const refine = () => {
      clearTimers();
      records.forEach((record, blockIndex) => {
        record.userMoved = true;
        place(record, true);
        const timer = window.setTimeout(() => {
          if (destroyed) return;
          const rect = record.el.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          AGENT_ORDER.forEach((agentId, agentIndex) => {
            const follow = window.setTimeout(() => {
              if (destroyed) return;
              hooks.summonAgentToPoint(agentId, cx, cy, REFINE_LABEL[agentId], 1800);
              if (agentId === 'sora') record.el.classList.add('is-polished');
              if (agentId === 'devon') stampRefined(record);
            }, agentIndex * 160);
            timers.push(follow);
          });
        }, blockIndex * 280);
        timers.push(timer);
      });
    };

    const clear = () => {
      clearTimers();
      for (const record of records) record.el.remove();
      records.length = 0;
      syncEmpty();
    };

    addBlock('frame', 32, 32, true, { title: 'Studio lockup', detail: '8-column frame' });
    addBlock('headline', 320, 48, true, { title: 'Built while you scroll', detail: 'Display size' });
    layoutStarters();

    const resizeObserver =
      typeof ResizeObserver === 'function' ? new ResizeObserver(() => layoutStarters()) : null;
    resizeObserver?.observe(plane);
    window.addEventListener('resize', layoutStarters, { signal: abort.signal });

    const onBoardClick = (event: MouseEvent) => {
      const target = event.target;
      if (target !== board && target !== plane) return;
      const rect = plane.getBoundingClientRect();
      addBlock('note', event.clientX - rect.left - 72, event.clientY - rect.top - 24, false);
    };

    board.addEventListener('click', onBoardClick, { signal: abort.signal });
    addFrame.addEventListener('click', () => {
      const spot = nextDrop();
      addBlock('frame', spot.x, spot.y, false);
    }, { signal: abort.signal });
    addHeadline.addEventListener('click', () => {
      const spot = nextDrop();
      addBlock('headline', spot.x, spot.y, false);
    }, { signal: abort.signal });
    addNote.addEventListener('click', () => {
      const spot = nextDrop();
      addBlock('note', spot.x, spot.y, false);
    }, { signal: abort.signal });
    addButton.addEventListener('click', () => {
      const spot = nextDrop();
      addBlock('button', spot.x, spot.y, false);
    }, { signal: abort.signal });
    addChart.addEventListener('click', () => {
      const spot = nextDrop();
      addBlock('chart', spot.x, spot.y, false);
    }, { signal: abort.signal });
    clearBoard.addEventListener('click', clear, { signal: abort.signal });
    summon.addEventListener('click', refine, { signal: abort.signal });
    replay.addEventListener('click', () => hooks.replayBuild(), { signal: abort.signal });

    const buildTargets = [heading, copy, sandbox, toolbar, board, footer];

    const render = (progress: number, reducedMotion: boolean) => {
      const p = reducedMotion ? 1 : clamp(progress, 0, 1);
      const headingText = sliceTextByProgress(HEADING, remap(0.04, 0.32, 0, 1, p));
      const copyText = sliceTextByProgress(COPY, remap(0.18, 0.46, 0, 1, p));
      if (headingText !== lastHeading) {
        lastHeading = headingText;
        headingTyped.textContent = headingText;
      }
      if (copyText !== lastCopy) {
        lastCopy = copyText;
        copyTyped.textContent = copyText;
      }

      const sandboxT = easeOutQuint(remap(0.2, 0.55, 0, 1, p));
      sandbox.style.opacity = sandboxT.toFixed(3);
      sandbox.style.transform = `translate3d(0, ${((1 - sandboxT) * 14).toFixed(2)}px, 0)`;
      sandbox.style.pointerEvents = sandboxT > 0.72 ? 'auto' : 'none';

      const footerT = easeOutQuint(remap(0.58, 0.9, 0, 1, p));
      footer.style.opacity = footerT.toFixed(3);
      footer.style.transform = `translate3d(0, ${((1 - footerT) * 16).toFixed(2)}px, 0)`;

      const lockT = remap(0.75, 1, 0, 1, p);
      buildTargets.forEach((node, index) => {
        const threshold = index / Math.max(1, buildTargets.length - 1);
        setBuilt(node, lockT >= threshold && lockT > 0);
      });
    };

    const reduced = hooks.getState().reducedMotion;
    render(reduced ? 1 : 0, reduced);

    return {
      sectionId: 'finale',
      title: 'Shipped canvas',
      index: 8,
      trackEl: section,
      tracks,
      onProgress(progress: number, ctx: SectionUpdateContext) {
        render(progress, ctx.reducedMotion);
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearTimers();
        resizeObserver?.disconnect();
        abort.abort();
      },
    };
  },
};
