import '../styles/chrome-hero-grid.css';
import { clamp, easeInOutCubic, easeOutQuint, lerp, remap, sliceTextByProgress } from '../engine/math';
import {
  type AgentTrack,
  type SectionChoreography,
  type SectionModule,
  type SectionUpdateContext,
} from '../types/choreography';

const HEADING = 'First, the frame locks to the grid.';
const COPY = 'Columns snap into place before copy or surfaces settle.';

const PRESETS = {
  12: { span: 7, gutter: '16px' },
  8: { span: 5, gutter: '14px' },
  4: { span: 2, gutter: '12px' },
} as const;

type Density = keyof typeof PRESETS;

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      {
        at: 0,
        targetId: 'grid-primary',
        anchor: 'top-left',
        action: 'drag',
        label: 'Drag canvas frame',
        marqueeTargetId: 'grid-primary',
      },
      {
        at: 0.28,
        targetId: 'grid-primary',
        anchor: 'bottom-right',
        action: 'drag',
        label: 'Lock 12-col module',
        marqueeTargetId: 'grid-primary',
        snapAxis: 'both',
      },
      { at: 0.55, targetId: 'grid-columns', anchor: 'top-mid', action: 'move', label: 'Hold the grid' },
      { at: 1, targetId: 'grid-columns', anchor: 'center', action: 'idle', label: 'Frame held' },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      { at: 0, targetId: 'grid-heading', anchor: 'left-mid', action: 'idle', label: 'Waiting for the frame' },
      { at: 0.28, targetId: 'grid-heading', anchor: 'left-mid', action: 'type', label: 'Set the heading' },
      { at: 0.42, targetId: 'grid-copy', anchor: 'left-mid', action: 'type', label: 'Set the note' },
      { at: 0.55, targetId: 'grid-copy', anchor: 'right-mid', action: 'type', label: 'Finish the note' },
      { at: 1, targetId: 'grid-heading', anchor: 'bottom-mid', action: 'idle', label: 'Copy resting' },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      { at: 0, targetId: 'grid-primary', anchor: 'center', action: 'idle', label: 'Surfaces waiting' },
      { at: 0.55, targetId: 'grid-primary', anchor: 'top-left', action: 'polish', label: 'Raise the canvas' },
      { at: 0.68, targetId: 'grid-secondary-top', anchor: 'center', action: 'polish', label: 'Raise the gutter' },
      {
        at: 0.82,
        targetId: 'grid-secondary-bottom',
        anchor: 'bottom-right',
        action: 'polish',
        label: 'Settle the surfaces',
      },
      { at: 1, targetId: 'grid-primary', anchor: 'center', action: 'idle', label: 'Surfaces set' },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      { at: 0, targetId: 'grid-density-controls', anchor: 'left-mid', action: 'idle', label: 'Switcher waiting' },
      { at: 0.82, targetId: 'grid-density-controls', anchor: 'left-mid', action: 'move', label: 'Approach density' },
      { at: 0.92, targetId: 'grid-density-controls', anchor: 'center', action: 'click', label: 'Arm the switcher' },
      { at: 1, targetId: 'grid-density-controls', anchor: 'right-mid', action: 'idle', label: 'Density live' },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      { at: 0, targetId: 'grid-secondary-bottom', anchor: 'bottom-mid', action: 'idle', label: 'Standing by' },
      { at: 0.82, targetId: 'grid-primary', anchor: 'bottom-right', action: 'verify', label: 'Check the canvas' },
      { at: 0.92, targetId: 'grid-secondary-top', anchor: 'top-right', action: 'verify', label: 'Check the gutter' },
      { at: 1, targetId: 'grid-density-controls', anchor: 'center', action: 'verify', label: 'Zones verified' },
    ],
  },
];

function unit(start: number, end: number, value: number): number {
  return remap(start, end, 0, 1, value);
}

interface GridFrame {
  layout: HTMLElement;
  board: HTMLElement;
  columns: HTMLElement;
  primary: HTMLElement;
  secondaryTop: HTMLElement;
  secondaryBottom: HTMLElement;
  switcher: HTMLElement;
  measure: HTMLElement;
  spanEl: HTMLElement;
  gutterEl: HTMLElement;
  headingTyped: HTMLElement;
  headingCaret: HTMLElement;
  copyTyped: HTMLElement;
  copyCaret: HTMLElement;
  marquee: HTMLElement;
  builtNodes: HTMLElement[];
  buttons: HTMLButtonElement[];
}

export const gridSection: SectionModule = {
  id: 'grid',
  title: 'Grid & layout',
  mount(container, hooks): SectionChoreography {
    const abort = new AbortController();
    const reducedAtMount = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = buildFrame();
    const section = document.createElement('section');
    section.id = 'grid';
    section.className = 'scroll-stage grid-section';
    section.setAttribute('aria-labelledby', 'grid-heading');

    const sticky = document.createElement('div');
    sticky.className = 'stage-sticky';
    sticky.append(frame.layout);
    section.append(sticky);

    let lastProgress = reducedAtMount ? 1 : 0;
    let lastCtx: Pick<SectionUpdateContext, 'reducedMotion' | 'blueprintMode'> = {
      reducedMotion: reducedAtMount,
      blueprintMode: hooks.getState().blueprintMode,
    };

    const apply = (progress: number, ctx: Pick<SectionUpdateContext, 'reducedMotion' | 'blueprintMode'>) => {
      lastProgress = progress;
      lastCtx = ctx;
      const p = ctx.reducedMotion ? 1 : clamp(progress, 0, 1);
      const lin = easeOutQuint(unit(0, 0.28, p));
      const headP = ctx.reducedMotion ? 1 : unit(0.28, 0.42, p);
      const copyP = ctx.reducedMotion ? 1 : unit(0.4, 0.55, p);
      const kaito = easeOutQuint(unit(0.82, 1, p));
      const devon = unit(0.82, 1, p);

      const columns = [...frame.columns.querySelectorAll<HTMLElement>('.guide-col')];
      columns.forEach((col, index) => {
        const delay = columns.length <= 1 ? 0 : (index / (columns.length - 1)) * 0.35;
        const local = clamp(delay >= 1 ? lin : (lin - delay) / (1 - delay), 0, 1);
        const eased = easeOutQuint(local);
        col.style.opacity = String(eased);
        col.style.transform = `scaleY(${lerp(0.94, 1, eased)})`;
      });

      const marqueeFade = lin < 0.98 ? lin : lerp(1, 0, unit(0.28, 0.42, p));
      frame.marquee.style.opacity = String(marqueeFade);
      frame.marquee.style.transform = `scale(${lerp(0.94, 1, lin)})`;

      const heading = ctx.reducedMotion ? HEADING : sliceTextByProgress(HEADING, headP);
      const copy = ctx.reducedMotion ? COPY : sliceTextByProgress(COPY, copyP);
      frame.headingTyped.textContent = heading;
      frame.copyTyped.textContent = copy;
      frame.headingCaret.hidden = ctx.reducedMotion || heading.length >= HEADING.length || copyP > 0;
      frame.copyCaret.hidden = ctx.reducedMotion || copy.length >= COPY.length || copyP === 0;

      const zones = [frame.primary, frame.secondaryTop, frame.secondaryBottom];
      zones.forEach((zone, index) => {
        const sweep = easeInOutCubic(unit(0.55 + index * 0.06, 0.7 + index * 0.04, p));
        const fill = zone.querySelector<HTMLElement>('[data-zone-fill]');
        const body = zone.querySelector<HTMLElement>('[data-zone-body]');
        if (index === 0) {
          const reveal = ctx.reducedMotion ? 1 : Math.max(lin, sweep);
          zone.style.clipPath =
            reveal >= 0.995
              ? 'none'
              : `inset(0% ${((1 - reveal) * 100).toFixed(2)}% ${((1 - reveal) * 100).toFixed(2)}% 0%)`;
          zone.style.transform = `translate3d(${lerp(8, 0, reveal)}px, 0, 0)`;
        } else {
          zone.style.clipPath =
            sweep >= 0.995
              ? 'none'
              : `inset(0% ${((1 - sweep) * 100).toFixed(2)}% ${((1 - sweep) * 100).toFixed(2)}% 0%)`;
          zone.style.transform = `translate3d(${lerp(14, 0, sweep)}px, 0, 0)`;
        }
        if (fill) fill.style.clipPath = sweep >= 1 ? 'none' : `inset(0% ${(1 - sweep) * 100}% 0% 0%)`;
        if (body) body.style.opacity = String(sweep);
        zone.classList.toggle('is-wireframe', ctx.blueprintMode || sweep < 0.98);
      });

      frame.switcher.style.transform = `scale(${lerp(0.94, 1, kaito)})`;
      frame.switcher.dataset.live = kaito > 0.8 ? 'true' : 'false';

      const built = ctx.reducedMotion || devon > 0.55;
      for (const node of frame.builtNodes) {
        if (built) node.setAttribute('data-built', 'true');
        else node.removeAttribute('data-built');
      }
    };

    let retuneTimer = 0;
    const setDensity = (columns: Density, origin?: { x: number; y: number }) => {
      paintDensity(frame, columns);
      apply(lastProgress, lastCtx);
      frame.board.classList.remove('is-retuning');
      void frame.board.offsetWidth;
      frame.board.classList.add('is-retuning');
      window.clearTimeout(retuneTimer);
      retuneTimer = window.setTimeout(() => frame.board.classList.remove('is-retuning'), 360);
      if (origin) hooks.summonAgentToPoint('lin', origin.x, origin.y, `${columns} columns`, 720);
    };

    frame.switcher.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest<HTMLButtonElement>('[data-density]');
        if (!button || !frame.switcher.contains(button)) return;
        const columns = Number(button.dataset.density);
        if (columns !== 12 && columns !== 8 && columns !== 4) return;
        setDensity(columns, { x: event.clientX, y: event.clientY });
      },
      { signal: abort.signal },
    );

    frame.board.addEventListener(
      'animationend',
      () => {
        frame.board.classList.remove('is-retuning');
      },
      { signal: abort.signal },
    );

    const observer = new ResizeObserver(() => {
      const rect = frame.primary.getBoundingClientRect();
      frame.measure.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
    });
    observer.observe(frame.primary);

    container.append(section);
    paintDensity(frame, 12);
    apply(lastProgress, lastCtx);

    return {
      sectionId: 'grid',
      title: 'Grid & layout',
      index: 1,
      trackEl: section,
      tracks,
      onProgress(progress, ctx) {
        apply(progress, ctx);
      },
      destroy() {
        window.clearTimeout(retuneTimer);
        abort.abort();
        observer.disconnect();
        section.remove();
      },
    };
  },
};

function zoneFill(): HTMLElement {
  const fill = document.createElement('span');
  fill.className = 'zone-fill';
  fill.dataset.zoneFill = '';
  fill.setAttribute('aria-hidden', 'true');
  return fill;
}

function zoneBody(): HTMLElement {
  const body = document.createElement('div');
  body.className = 'zone-body';
  body.dataset.zoneBody = '';
  return body;
}

function paintDensity(frame: GridFrame, columns: Density): void {
  const preset = PRESETS[columns];
  frame.board.dataset.columns = String(columns);
  frame.spanEl.textContent = `${preset.span} of ${columns}`;
  const measured = frame.board.isConnected
    ? getComputedStyle(frame.board).getPropertyValue('--board-gutter').trim()
    : '';
  frame.gutterEl.textContent = measured || preset.gutter;
  frame.columns.replaceChildren();
  for (let index = 0; index < columns; index += 1) {
    const col = document.createElement('span');
    col.className = 'guide-col';
    col.textContent = String(index + 1);
    frame.columns.append(col);
  }
  for (const button of frame.buttons) {
    button.setAttribute('aria-pressed', button.dataset.density === String(columns) ? 'true' : 'false');
  }
}

function buildFrame(): GridFrame {
  const layout = document.createElement('div');
  layout.className = 'container grid-layout';

  const intro = document.createElement('div');
  intro.className = 'grid-intro';

  const heading = document.createElement('h2');
  heading.id = 'grid-heading';
  heading.className = 'grid-heading';
  heading.dataset.buildId = 'grid-heading';
  heading.setAttribute('aria-label', HEADING);
  const headingTyped = document.createElement('span');
  headingTyped.dataset.typed = '';
  headingTyped.setAttribute('aria-hidden', 'true');
  const headingCaret = document.createElement('span');
  headingCaret.className = 'typed-caret';
  headingCaret.setAttribute('aria-hidden', 'true');
  heading.append(headingTyped, headingCaret);

  const copy = document.createElement('p');
  copy.className = 'grid-copy';
  copy.dataset.buildId = 'grid-copy';
  copy.setAttribute('aria-label', COPY);
  const copyTyped = document.createElement('span');
  copyTyped.dataset.typed = '';
  copyTyped.setAttribute('aria-hidden', 'true');
  const copyCaret = document.createElement('span');
  copyCaret.className = 'typed-caret';
  copyCaret.setAttribute('aria-hidden', 'true');
  copy.append(copyTyped, copyCaret);
  intro.append(heading, copy);

  const board = document.createElement('div');
  board.className = 'grid-board';
  board.id = 'grid-board';
  board.dataset.columns = '12';

  const columns = document.createElement('div');
  columns.className = 'grid-columns';
  columns.dataset.buildId = 'grid-columns';
  columns.setAttribute('aria-hidden', 'true');

  const primary = document.createElement('article');
  primary.className = 'zone zone-primary';
  primary.dataset.buildId = 'grid-primary';
  const measure = document.createElement('p');
  measure.className = 'spec-figure spec-figure-lg';
  measure.textContent = '0 × 0';
  const measureNote = document.createElement('p');
  measureNote.className = 'spec-note';
  measureNote.textContent = 'Live frame size';
  const marquee = document.createElement('span');
  marquee.className = 'zone-marquee';
  marquee.setAttribute('aria-hidden', 'true');
  const primaryBody = zoneBody();
  primaryBody.append(measure, measureNote);
  primary.append(zoneFill(), marquee, primaryBody);

  const secondaryTop = document.createElement('article');
  secondaryTop.className = 'zone zone-top';
  secondaryTop.dataset.buildId = 'grid-secondary-top';
  const spanEl = document.createElement('p');
  spanEl.className = 'spec-figure';
  spanEl.textContent = '7 of 12';
  const spanNote = document.createElement('p');
  spanNote.className = 'spec-note';
  spanNote.textContent = 'Column span';
  const gutterEl = document.createElement('p');
  gutterEl.className = 'spec-figure';
  gutterEl.textContent = '16px';
  const gutterNote = document.createElement('p');
  gutterNote.className = 'spec-note';
  gutterNote.textContent = 'Gutter';
  const topBody = zoneBody();
  topBody.append(spanEl, spanNote, gutterEl, gutterNote);
  secondaryTop.append(zoneFill(), topBody);

  const secondaryBottom = document.createElement('article');
  secondaryBottom.className = 'zone zone-bottom';
  secondaryBottom.dataset.buildId = 'grid-secondary-bottom';
  const switchNote = document.createElement('p');
  switchNote.className = 'spec-note';
  switchNote.textContent = 'Retune the module';
  const switcher = document.createElement('div');
  switcher.className = 'density-switch';
  switcher.dataset.buildId = 'grid-density-controls';
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Grid density');

  const buttons: HTMLButtonElement[] = [];
  for (const count of [12, 8, 4] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'density-btn';
    button.dataset.density = String(count);
    button.textContent = `${count} columns`;
    button.setAttribute('aria-pressed', count === 12 ? 'true' : 'false');
    button.setAttribute('aria-controls', 'grid-board');
    buttons.push(button);
    switcher.append(button);
  }
  const bottomBody = zoneBody();
  bottomBody.append(switchNote, switcher);
  secondaryBottom.append(zoneFill(), bottomBody);
  board.append(columns, primary, secondaryTop, secondaryBottom);
  layout.append(intro, board);

  return {
    layout,
    board,
    columns,
    primary,
    secondaryTop,
    secondaryBottom,
    switcher,
    measure,
    spanEl,
    gutterEl,
    headingTyped,
    headingCaret,
    copyTyped,
    copyCaret,
    marquee,
    builtNodes: [...layout.querySelectorAll<HTMLElement>('[data-build-id]')],
    buttons,
  };
}
