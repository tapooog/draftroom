import '../styles/extra-sections.css';
import { clamp, easeOutQuint, remap, sliceTextByProgress } from '../engine/math';
import type {
  AgentId,
  AgentTrack,
  SectionChoreography,
  SectionModule,
  SectionUpdateContext,
} from '../types/choreography';

const HEADING = 'Breakpoints and choreography lock into place.';
const COPY = 'Preview responsive reflow and scrub the four-stage assembly sequence.';

type BreakpointMode = 'desktop' | 'tablet' | 'mobile';

const BP_LABELS: Record<BreakpointMode, { label: string; size: string }> = {
  desktop: { label: 'Desktop 1280', size: '3 columns' },
  tablet: { label: 'Tablet 820', size: '2 columns' },
  mobile: { label: 'Mobile 375', size: '1 column' },
};

interface LaneDef {
  agent: AgentId;
  agentName: string;
  task: string;
  start: number;
  end: number;
}

const LANES: readonly LaneDef[] = [
  { agent: 'lin', agentName: 'Lin', task: 'Frame', start: 0, end: 0.35 },
  { agent: 'maren', agentName: 'Maren', task: 'Copy', start: 0.2, end: 0.58 },
  { agent: 'kaito', agentName: 'Kaito', task: 'Wire', start: 0.45, end: 0.82 },
  { agent: 'sora', agentName: 'Sora', task: 'Ship', start: 0.65, end: 1.0 },
];

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      { at: 0, targetId: 'motion-viewport', anchor: 'top-left', action: 'drag', label: 'Drag viewport simulator', marqueeTargetId: 'motion-viewport' },
      { at: 0.3, targetId: 'motion-viewport', anchor: 'bottom-right', action: 'drag', label: 'Frame sequence tracks', marqueeTargetId: 'motion-timeline', snapAxis: 'both' },
      { at: 0.32, targetId: 'motion-timeline', anchor: 'top-left', action: 'drag', label: 'Drag choreography track', marqueeTargetId: 'motion-timeline' },
      { at: 0.54, targetId: 'motion-timeline', anchor: 'bottom-right', action: 'click', label: 'Lock track lanes', snapAxis: 'both' },
      { at: 1, targetId: 'motion-viewport', anchor: 'bottom-left', action: 'idle', label: 'Breakpoints locked' },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      { at: 0, targetId: 'motion-heading', anchor: 'left-mid', action: 'idle', label: 'Wait for frame' },
      { at: 0.24, targetId: 'motion-heading', anchor: 'left-mid', action: 'type', label: 'Type motion heading' },
      { at: 0.52, targetId: 'motion-copy', anchor: 'left-mid', action: 'type', label: 'Set timeline note' },
      { at: 1, targetId: 'motion-heading', anchor: 'right-mid', action: 'idle', label: 'Copy ready' },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      { at: 0, targetId: 'motion-breakpoints', anchor: 'center', action: 'idle', label: 'Prepare controls' },
      { at: 0.46, targetId: 'motion-breakpoints', anchor: 'center', action: 'click', label: 'Switch viewport width' },
      { at: 0.78, targetId: 'motion-scrubber', anchor: 'center', action: 'drag', label: 'Bind timeline scrubber' },
      { at: 1, targetId: 'motion-scrubber', anchor: 'right-mid', action: 'verify', label: 'Scrubber live' },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      { at: 0, targetId: 'motion-timeline', anchor: 'left-mid', action: 'move', label: 'Stage choreography lanes' },
      { at: 0.5, targetId: 'motion-timeline', anchor: 'left-mid', action: 'polish', label: 'Sweep assembly lanes' },
      { at: 0.9, targetId: 'motion-timeline', anchor: 'right-mid', action: 'polish', label: 'Finish lane tracks' },
      { at: 1, targetId: 'motion-timeline', anchor: 'bottom-right', action: 'idle', label: 'Motion smoothed' },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      { at: 0, targetId: 'motion-timeline', anchor: 'bottom-left', action: 'idle', label: 'Check reduced motion' },
      { at: 0.75, targetId: 'motion-viewport', anchor: 'bottom-right', action: 'verify', label: 'Verify mobile reflow' },
      { at: 1, targetId: 'motion-timeline', anchor: 'bottom-mid', action: 'verify', label: 'Sequence verified' },
    ],
  },
];

function unit(start: number, end: number, value: number): number {
  return remap(start, end, 0, 1, value);
}

function phaseName(p: number): string {
  if (p < 0.25) return 'Phase 1: Wireframe';
  if (p < 0.55) return 'Phase 2: Copy';
  if (p < 0.82) return 'Phase 3: Wire';
  return 'Phase 4: Ship';
}

export const motionSection: SectionModule = {
  id: 'motion',
  title: 'Responsive & motion',
  mount(container, hooks): SectionChoreography {
    const abort = new AbortController();
    const { signal } = abort;

    const stage = document.createElement('section');
    stage.id = 'motion';
    stage.className = 'scroll-stage motion-stage';
    stage.setAttribute('aria-labelledby', 'motion-heading');

    const sticky = document.createElement('div');
    sticky.className = 'stage-sticky';

    const layout = document.createElement('div');
    layout.className = 'container extra-layout';

    const head = document.createElement('div');
    head.className = 'extra-head';
    const heading = document.createElement('h2');
    heading.id = 'motion-heading';
    heading.className = 'extra-heading';
    heading.dataset.buildId = 'motion-heading';
    heading.setAttribute('aria-label', HEADING);
    heading.textContent = HEADING;

    const copy = document.createElement('p');
    copy.className = 'extra-copy';
    copy.dataset.buildId = 'motion-copy';
    copy.setAttribute('aria-label', COPY);
    copy.textContent = COPY;
    head.append(heading, copy);

    const grid = document.createElement('div');
    grid.className = 'motion-grid';

    // Left: Breakpoint Frame Simulator
    const vpCard = document.createElement('article');
    vpCard.className = 'extra-card motion-viewport-card';
    vpCard.dataset.buildId = 'motion-viewport';
    vpCard.style.setProperty('--shift-x', '-14px');

    const bpBar = document.createElement('div');
    bpBar.className = 'motion-bp-bar';

    const bpGroup = document.createElement('div');
    bpGroup.className = 'motion-bp-group';
    bpGroup.dataset.buildId = 'motion-breakpoints';
    bpGroup.setAttribute('role', 'radiogroup');
    bpGroup.setAttribute('aria-label', 'Preview breakpoint');

    const bpButtons: HTMLButtonElement[] = (['desktop', 'tablet', 'mobile'] as const).map((bp, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'motion-bp-btn';
      btn.setAttribute('role', 'radio');
      btn.dataset.bp = bp;
      btn.setAttribute('aria-checked', idx === 0 ? 'true' : 'false');
      btn.textContent = BP_LABELS[bp].label;
      bpGroup.append(btn);
      return btn;
    });

    const bpSize = document.createElement('span');
    bpSize.className = 'motion-bp-size';
    bpSize.textContent = BP_LABELS.desktop.size;
    bpBar.append(bpGroup, bpSize);

    const previewShell = document.createElement('div');
    previewShell.className = 'motion-preview-shell';
    const previewFrame = document.createElement('div');
    previewFrame.className = 'motion-preview-frame';
    previewFrame.dataset.bp = 'desktop';

    const miniNav = document.createElement('div');
    miniNav.className = 'motion-mini-nav';
    const miniPill = document.createElement('span');
    miniPill.className = 'motion-mini-pill';
    const miniDots = document.createElement('div');
    miniDots.className = 'motion-mini-dots';
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'motion-mini-dot';
      miniDots.append(dot);
    }
    miniNav.append(miniPill, miniDots);

    const miniHero = document.createElement('div');
    miniHero.className = 'motion-mini-hero';
    const bar1 = document.createElement('span');
    bar1.className = 'motion-mini-bar is-strong';
    const bar2 = document.createElement('span');
    bar2.className = 'motion-mini-bar is-short';
    miniHero.append(bar1, bar2);

    const miniCols = document.createElement('div');
    miniCols.className = 'motion-mini-cols';
    for (const label of ['Grid', 'Type', 'State']) {
      const cell = document.createElement('div');
      cell.className = 'motion-mini-cell';
      const tag = document.createElement('span');
      tag.className = 'motion-mini-cell-tag';
      tag.textContent = label;
      const bar = document.createElement('span');
      bar.className = 'motion-mini-bar';
      cell.append(tag, bar);
      miniCols.append(cell);
    }

    previewFrame.append(miniNav, miniHero, miniCols);
    previewShell.append(previewFrame);
    vpCard.append(bpBar, previewShell);

    // Right: 4-Track Visual Timeline Sequencer
    const tlCard = document.createElement('article');
    tlCard.className = 'extra-card motion-timeline-card';
    tlCard.dataset.buildId = 'motion-timeline';
    tlCard.style.setProperty('--shift-x', '14px');

    const tlTitle = document.createElement('p');
    tlTitle.className = 'extra-card-title';
    tlTitle.textContent = 'Assembly sequence';

    const lanesWrap = document.createElement('div');
    lanesWrap.className = 'motion-lanes';

    const laneFills: Array<{ lane: LaneDef; fill: HTMLElement }> = LANES.map((lane) => {
      const row = document.createElement('div');
      row.className = 'motion-lane';
      row.dataset.agent = lane.agent;

      const meta = document.createElement('div');
      meta.className = 'motion-lane-meta';
      const name = document.createElement('span');
      name.className = 'motion-lane-agent';
      name.textContent = lane.agentName;
      const task = document.createElement('span');
      task.className = 'motion-lane-task';
      task.textContent = lane.task;
      meta.append(name, task);

      const track = document.createElement('div');
      track.className = 'motion-lane-track';
      const fill = document.createElement('span');
      fill.className = 'motion-lane-fill';
      track.append(fill);

      row.append(meta, track);
      lanesWrap.append(row);
      return { lane, fill };
    });

    const scrubberRow = document.createElement('div');
    scrubberRow.className = 'motion-scrubber-row';
    const scrubberHead = document.createElement('div');
    scrubberHead.className = 'motion-scrubber-head';
    const scrubberLabel = document.createElement('label');
    scrubberLabel.setAttribute('for', 'motion-scrubber-input');
    scrubberLabel.textContent = 'Scrub assembly';
    const phaseLabel = document.createElement('span');
    phaseLabel.className = 'motion-phase-label';
    phaseLabel.textContent = phaseName(0);
    scrubberHead.append(scrubberLabel, phaseLabel);

    const scrubber = document.createElement('input');
    scrubber.id = 'motion-scrubber-input';
    scrubber.type = 'range';
    scrubber.className = 'motion-scrubber-input';
    scrubber.dataset.buildId = 'motion-scrubber';
    scrubber.min = '0';
    scrubber.max = '100';
    scrubber.value = '0';
    scrubberRow.append(scrubberHead, scrubber);

    tlCard.append(tlTitle, lanesWrap, scrubberRow);
    grid.append(vpCard, tlCard);
    layout.append(head, grid);
    sticky.append(layout);
    stage.append(sticky);
    container.append(stage);

    let manualBp: BreakpointMode | null = null;
    let manualScrub: number | null = null;
    let lastScrollP = 0;
    let lastReduced = false;

    const setBreakpoint = (bp: BreakpointMode) => {
      previewFrame.dataset.bp = bp;
      bpSize.textContent = BP_LABELS[bp].size;
      bpButtons.forEach((btn) => {
        btn.setAttribute('aria-checked', btn.dataset.bp === bp ? 'true' : 'false');
      });
    };

    const renderPhase = (p: number) => {
      const clamped = clamp(p, 0, 1);
      phaseLabel.textContent = phaseName(clamped);
      scrubber.value = String(Math.round(clamped * 100));
      for (const { lane, fill } of laneFills) {
        const local = easeOutQuint(unit(lane.start, lane.end, clamped));
        fill.style.setProperty('--lane-fill', local.toFixed(4));
      }
      if (!manualBp) {
        const autoBp: BreakpointMode =
          clamped < 0.42 ? 'desktop' : clamped < 0.72 ? 'tablet' : 'desktop';
        setBreakpoint(autoBp);
      }
    };

    const apply = (progress: number, ctx: Pick<SectionUpdateContext, 'reducedMotion' | 'blueprintMode'>) => {
      lastScrollP = progress;
      lastReduced = ctx.reducedMotion;
      const p = ctx.reducedMotion ? 1 : clamp(progress, 0, 1);

      const lockVp = easeOutQuint(unit(0, 0.32, p));
      const lockTl = easeOutQuint(unit(0.28, 0.56, p));
      vpCard.style.setProperty('--lock', lockVp.toFixed(4));
      tlCard.style.setProperty('--lock', lockTl.toFixed(4));

      heading.textContent = ctx.reducedMotion ? HEADING : sliceTextByProgress(HEADING, unit(0.14, 0.44, p));
      copy.textContent = ctx.reducedMotion ? COPY : sliceTextByProgress(COPY, unit(0.32, 0.6, p));

      const effectiveP = manualScrub !== null ? manualScrub : p;
      renderPhase(effectiveP);

      vpCard.classList.toggle('is-wireframe', ctx.blueprintMode || lockVp < 0.9);
      tlCard.classList.toggle('is-wireframe', ctx.blueprintMode || lockTl < 0.9);

      const built = ctx.reducedMotion || p > 0.78;
      stage.querySelectorAll<HTMLElement>('[data-build-id]').forEach((node) => {
        if (built) node.setAttribute('data-built', 'true');
        else node.removeAttribute('data-built');
      });
    };

    bpGroup.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('[data-bp]');
        if (!btn) return;
        const bp = btn.dataset.bp as BreakpointMode;
        if (!(bp in BP_LABELS)) return;
        manualBp = bp;
        setBreakpoint(bp);
        hooks.summonAgentToPoint('lin', event.clientX, event.clientY, BP_LABELS[bp].label, 800);
      },
      { signal },
    );

    scrubber.addEventListener(
      'input',
      () => {
        manualScrub = clamp(Number(scrubber.value) / 100, 0, 1);
        renderPhase(manualScrub);
      },
      { signal },
    );

    scrubber.addEventListener(
      'dblclick',
      () => {
        manualScrub = null;
        apply(lastScrollP, { reducedMotion: lastReduced, blueprintMode: hooks.getState().blueprintMode });
      },
      { signal },
    );

    const reducedAtMount =
      hooks.getState().reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    apply(reducedAtMount ? 1 : 0, {
      reducedMotion: reducedAtMount,
      blueprintMode: hooks.getState().blueprintMode,
    });

    return {
      sectionId: 'motion',
      title: 'Responsive & motion',
      index: 6,
      trackEl: stage,
      tracks,
      onProgress(progress, ctx) {
        apply(progress, ctx);
      },
      destroy() {
        abort.abort();
        stage.remove();
      },
    };
  },
};
