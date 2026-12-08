import '../styles/chrome-hero-grid.css';
import { clamp, easeInOutCubic, easeOutQuint, lerp, remap, sliceTextByProgress } from '../engine/math';
import {
  AGENTS,
  type AgentTrack,
  type AppHooks,
  type SectionChoreography,
  type SectionModule,
  type SectionUpdateContext,
} from '../types/choreography';

const HEADLINE = 'Watch this page build itself.';
const SUBCOPY = 'Five specialist agents assemble every grid, type layer, and control as you scroll.';

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      { at: 0, targetId: 'hero-stage', anchor: 'top-left', action: 'move', label: 'Survey the sheet' },
      {
        at: 0.12,
        targetId: 'hero-layer-grid',
        anchor: 'top-left',
        action: 'drag',
        label: 'Draw the frame',
        marqueeTargetId: 'hero-stage',
        snapAxis: 'both',
      },
      {
        at: 0.28,
        targetId: 'hero-layer-grid',
        anchor: 'bottom-right',
        action: 'drag',
        label: 'Lock the grid',
        marqueeTargetId: 'hero-layer-grid',
        snapAxis: 'y',
      },
      { at: 1, targetId: 'hero-stage', anchor: 'top-mid', action: 'idle', label: 'Frame holding' },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      { at: 0, targetId: 'hero-subcopy', anchor: 'left-mid', action: 'idle', label: 'Waiting on the line' },
      { at: 0.15, targetId: 'hero-headline', anchor: 'left-mid', action: 'type', label: 'Set the headline' },
      { at: 0.42, targetId: 'hero-headline', anchor: 'right-mid', action: 'type', label: 'Finish the headline' },
      { at: 0.6, targetId: 'hero-subcopy', anchor: 'left-mid', action: 'type', label: 'Set the sentence' },
      { at: 1, targetId: 'hero-headline', anchor: 'bottom-left', action: 'idle', label: 'Copy resting' },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      { at: 0, targetId: 'hero-actions', anchor: 'left-mid', action: 'idle', label: 'Controls queued' },
      { at: 0.45, targetId: 'hero-actions', anchor: 'left-mid', action: 'move', label: 'Approach the actions' },
      { at: 0.68, targetId: 'hero-actions', anchor: 'center', action: 'click', label: 'Arm the buttons' },
      { at: 1, targetId: 'hero-actions', anchor: 'right-mid', action: 'idle', label: 'Controls live' },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      { at: 0, targetId: 'hero-layer-type', anchor: 'top-left', action: 'idle', label: 'Surfaces queued' },
      { at: 0.45, targetId: 'hero-layer-type', anchor: 'left-mid', action: 'polish', label: 'Wipe the type layer' },
      { at: 0.66, targetId: 'hero-layer-controls', anchor: 'bottom-left', action: 'polish', label: 'Wipe the controls' },
      { at: 0.85, targetId: 'hero-stage', anchor: 'center', action: 'polish', label: 'Elevation solid' },
      { at: 1, targetId: 'hero-layer-type', anchor: 'top-right', action: 'idle', label: 'Surfaces set' },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      { at: 0, targetId: 'hero-scroll-cue', anchor: 'bottom-left', action: 'idle', label: 'Standing by' },
      { at: 0.8, targetId: 'hero-stage', anchor: 'bottom-right', action: 'verify', label: 'Check the sheet' },
      { at: 0.92, targetId: 'hero-scroll-cue', anchor: 'center', action: 'verify', label: 'Light the cue' },
      { at: 1, targetId: 'hero-scroll-cue', anchor: 'bottom-mid', action: 'idle', label: 'Ready to scroll' },
    ],
  },
];

function unit(start: number, end: number, value: number): number {
  return remap(start, end, 0, 1, value);
}

export const heroSection: SectionModule = {
  id: 'hero',
  title: 'Blank canvas',
  mount(container, hooks): SectionChoreography {
    const abort = new AbortController();
    const reducedAtMount = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const section = buildHero(hooks, abort.signal);
    const refs = collect(section);

    const apply = (progress: number, ctx: Pick<SectionUpdateContext, 'reducedMotion' | 'blueprintMode'>) => {
      const p = ctx.reducedMotion ? 1 : clamp(progress, 0, 1);
      const lin = easeOutQuint(unit(0, 0.35, p));
      const typed = ctx.reducedMotion ? 1 : unit(0.15, 0.6, p);
      const sub = easeOutQuint(unit(0.34, 0.62, p));
      const typeWipe = easeInOutCubic(unit(0.45, 0.72, p));
      const controlWipe = easeInOutCubic(unit(0.55, 0.85, p));
      const actionsIn = easeOutQuint(unit(0.45, 0.85, p));
      const devon = easeOutQuint(unit(0.8, 1, p));

      const frameInset = (1 - lin) * 100;
      refs.stage.style.clipPath = lin >= 1 ? 'none' : `inset(0% ${frameInset}% 0% 0%)`;
      refs.stage.style.transform = `scale(${lerp(0.94, 1, lin)})`;
      refs.stage.classList.toggle('is-wireframe', ctx.blueprintMode || lin < 0.92);

      refs.gridLayer.style.opacity = String(lin);
      refs.gridLayer.style.transform = `scaleY(${lerp(0.94, 1, lin)})`;

      const headline = ctx.reducedMotion ? HEADLINE : sliceTextByProgress(HEADLINE, typed);
      refs.typed.textContent = headline;
      refs.caret.hidden = ctx.reducedMotion || headline.length >= HEADLINE.length;

      refs.subcopy.style.opacity = String(sub);
      refs.subcopy.style.transform = `translate3d(0, ${lerp(10, 0, sub)}px, 0)`;

      refs.typeLayer.style.clipPath = typeWipe >= 1 ? 'none' : `inset(${(1 - typeWipe) * 100}% 0% 0% 0%)`;
      refs.controlsLayer.style.clipPath =
        controlWipe >= 1 ? 'none' : `inset(0% 0% ${(1 - controlWipe) * 100}% 0%)`;

      refs.actions.style.opacity = String(actionsIn);
      refs.actions.style.transform = `translate3d(0, ${lerp(12, 0, actionsIn)}px, 0) scale(${lerp(0.94, 1, actionsIn)})`;

      refs.cue.style.opacity = String(lerp(0.28, 1, devon));
      refs.cue.style.transform = `translate3d(0, ${lerp(8, 0, devon)}px, 0)`;
      refs.cue.dataset.lit = devon > 0.72 ? 'true' : 'false';

      const liveAgent =
        p < 0.15 ? 'lin' : p < 0.45 ? 'maren' : p < 0.8 ? (p < 0.62 ? 'sora' : 'kaito') : 'devon';
      for (const badge of refs.badges) {
        badge.dataset.live = badge.dataset.agent === liveAgent ? 'true' : 'false';
      }

      const built = ctx.reducedMotion || devon > 0.62;
      for (const node of refs.builtNodes) {
        if (built) node.setAttribute('data-built', 'true');
        else node.removeAttribute('data-built');
      }
    };

    apply(reducedAtMount ? 1 : 0, { reducedMotion: reducedAtMount, blueprintMode: hooks.getState().blueprintMode });
    container.append(section);
    requestAnimationFrame(() => centerCrosshair(refs));

    section.addEventListener(
      'pointermove',
      (event) => {
        const rect = refs.stage.getBoundingClientRect();
        const x = clamp(event.clientX - rect.left, 0, rect.width);
        const y = clamp(event.clientY - rect.top, 0, rect.height);
        placeCrosshair(refs, x, y);
      },
      { signal: abort.signal },
    );
    section.addEventListener(
      'pointerleave',
      () => {
        centerCrosshair(refs);
      },
      { signal: abort.signal },
    );

    return {
      sectionId: 'hero',
      title: 'Blank canvas',
      index: 0,
      trackEl: section,
      tracks,
      onProgress(progress, ctx) {
        apply(progress, ctx);
      },
      destroy() {
        abort.abort();
        section.remove();
      },
    };
  },
};

interface HeroRefs {
  stage: HTMLElement;
  gridLayer: HTMLElement;
  typeLayer: HTMLElement;
  controlsLayer: HTMLElement;
  typed: HTMLElement;
  caret: HTMLElement;
  subcopy: HTMLElement;
  actions: HTMLElement;
  cue: HTMLElement;
  axisX: HTMLElement;
  axisY: HTMLElement;
  coordX: HTMLElement;
  coordY: HTMLElement;
  badges: HTMLElement[];
  builtNodes: HTMLElement[];
}

function collect(section: HTMLElement): HeroRefs {
  const builtNodes = [...section.querySelectorAll<HTMLElement>('[data-build-id]')];
  return {
    stage: must(section, '[data-build-id="hero-stage"]'),
    gridLayer: must(section, '[data-build-id="hero-layer-grid"]'),
    typeLayer: must(section, '[data-build-id="hero-layer-type"]'),
    controlsLayer: must(section, '[data-build-id="hero-layer-controls"]'),
    typed: must(section, '[data-typed]'),
    caret: must(section, '[data-caret]'),
    subcopy: must(section, '[data-build-id="hero-subcopy"]'),
    actions: must(section, '[data-build-id="hero-actions"]'),
    cue: must(section, '[data-build-id="hero-scroll-cue"]'),
    axisX: must(section, '[data-axis="x"]'),
    axisY: must(section, '[data-axis="y"]'),
    coordX: must(section, '[data-coord-x]'),
    coordY: must(section, '[data-coord-y]'),
    badges: [...section.querySelectorAll<HTMLElement>('[data-agent]')],
    builtNodes,
  };
}

function centerCrosshair(refs: HeroRefs): void {
  const rect = refs.stage.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    refs.axisX.style.transform = 'translate3d(0, 50%, 0)';
    refs.axisY.style.transform = 'translate3d(50%, 0, 0)';
    refs.coordX.textContent = 'X 0';
    refs.coordY.textContent = 'Y 0';
    return;
  }
  placeCrosshair(refs, rect.width / 2, rect.height / 2);
}

function placeCrosshair(refs: HeroRefs, x: number, y: number): void {
  refs.axisX.style.transform = `translate3d(0, ${y}px, 0)`;
  refs.axisY.style.transform = `translate3d(${x}px, 0, 0)`;
  refs.coordX.textContent = `X ${Math.round(x)}`;
  refs.coordY.textContent = `Y ${Math.round(y)}`;
}

function must(root: ParentNode, selector: string): HTMLElement {
  const node = root.querySelector(selector);
  if (!(node instanceof HTMLElement)) throw new Error(`Hero missing ${selector}`);
  return node;
}

function buildHero(hooks: AppHooks, signal: AbortSignal): HTMLElement {
  const section = document.createElement('section');
  section.id = 'hero';
  section.className = 'hero-section';
  section.setAttribute('aria-labelledby', 'hero-headline');

  const container = document.createElement('div');
  container.className = 'container hero-grid';

  const copy = document.createElement('div');
  copy.className = 'hero-copy';

  const heading = document.createElement('h1');
  heading.id = 'hero-headline';
  heading.className = 'hero-title';
  heading.dataset.buildId = 'hero-headline';
  heading.setAttribute('aria-label', HEADLINE);
  const typed = document.createElement('span');
  typed.dataset.typed = '';
  typed.setAttribute('aria-hidden', 'true');
  const caret = document.createElement('span');
  caret.className = 'typed-caret';
  caret.dataset.caret = '';
  caret.setAttribute('aria-hidden', 'true');
  heading.append(typed, caret);

  const subcopy = document.createElement('p');
  subcopy.className = 'hero-subcopy';
  subcopy.dataset.buildId = 'hero-subcopy';
  subcopy.textContent = SUBCOPY;

  const actions = document.createElement('div');
  actions.className = 'hero-actions';
  actions.dataset.buildId = 'hero-actions';

  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'btn btn-primary';
  start.textContent = 'Start auto-build';
  start.addEventListener('click', () => hooks.setAutoScroll(true), { signal });

  const inspect = document.createElement('button');
  inspect.type = 'button';
  inspect.className = 'btn btn-secondary';
  inspect.textContent = 'Inspect blueprint';
  inspect.addEventListener(
    'click',
    () => hooks.setBlueprintMode(!hooks.getState().blueprintMode),
    { signal },
  );

  actions.append(start, inspect);
  copy.append(heading, subcopy, actions);

  const stage = document.createElement('div');
  stage.className = 'draft-sheet';
  stage.dataset.buildId = 'hero-stage';

  stage.append(
    corner('tl'),
    corner('tr'),
    corner('bl'),
    corner('br'),
    layerGrid(),
    layerType(),
    layerControls(),
    crosshair(),
    anchors(),
    titleBlock(),
    scrollCue(),
  );

  container.append(copy, stage);
  section.append(container);
  return section;
}

function corner(place: 'tl' | 'tr' | 'bl' | 'br'): HTMLElement {
  const node = document.createElement('span');
  node.className = `reg reg-${place}`;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function layerGrid(): HTMLElement {
  const layer = document.createElement('div');
  layer.className = 'draft-layer draft-layer-grid';
  layer.dataset.buildId = 'hero-layer-grid';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 12; i += 1) {
    const col = document.createElement('span');
    col.className = 'draft-col';
    layer.append(col);
  }
  return layer;
}

function layerType(): HTMLElement {
  const layer = document.createElement('div');
  layer.className = 'draft-layer draft-layer-type';
  layer.dataset.buildId = 'hero-layer-type';
  layer.setAttribute('aria-hidden', 'true');
  for (const size of ['xl', 'md', 'sm'] as const) {
    const bar = document.createElement('span');
    bar.className = `type-bar type-bar-${size}`;
    layer.append(bar);
  }
  return layer;
}

function layerControls(): HTMLElement {
  const layer = document.createElement('div');
  layer.className = 'draft-layer draft-layer-controls';
  layer.dataset.buildId = 'hero-layer-controls';
  layer.setAttribute('aria-hidden', 'true');
  const solid = document.createElement('span');
  solid.className = 'ctrl-block';
  const ghost = document.createElement('span');
  ghost.className = 'ctrl-block ctrl-block-ghost';
  layer.append(solid, ghost);
  return layer;
}

function crosshair(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'draft-crosshair';
  wrap.setAttribute('aria-hidden', 'true');
  const x = document.createElement('span');
  x.className = 'draft-axis draft-axis-x';
  x.dataset.axis = 'x';
  const y = document.createElement('span');
  y.className = 'draft-axis draft-axis-y';
  y.dataset.axis = 'y';
  const coords = document.createElement('p');
  coords.className = 'draft-coords';
  const coordX = document.createElement('span');
  coordX.dataset.coordX = '';
  coordX.textContent = 'X 0';
  const coordY = document.createElement('span');
  coordY.dataset.coordY = '';
  coordY.textContent = 'Y 0';
  coords.append(coordX, coordY);
  wrap.append(x, y, coords);
  return wrap;
}

function anchors(): HTMLElement {
  const list = document.createElement('ul');
  list.className = 'stage-anchors';
  list.setAttribute('aria-hidden', 'true');
  for (const agent of AGENTS) {
    const item = document.createElement('li');
    item.className = 'stage-anchor';
    item.dataset.agent = agent.id;
    const dot = document.createElement('span');
    dot.className = 'stage-anchor-dot';
    const name = document.createElement('span');
    name.textContent = agent.name;
    item.append(dot, name);
    list.append(item);
  }
  return list;
}

function titleBlock(): HTMLElement {
  const block = document.createElement('div');
  block.className = 'draft-titleblock';
  const name = document.createElement('span');
  name.textContent = 'Elevation';
  const sheet = document.createElement('span');
  sheet.textContent = 'Sheet 01';
  const scale = document.createElement('span');
  scale.className = 'draft-scale';
  scale.textContent = '1:1';
  block.append(name, sheet, scale);
  return block;
}

function scrollCue(): HTMLElement {
  const cue = document.createElement('p');
  cue.className = 'scroll-cue';
  cue.dataset.buildId = 'hero-scroll-cue';
  cue.dataset.lit = 'false';
  const stem = document.createElement('span');
  stem.className = 'scroll-cue-stem';
  stem.setAttribute('aria-hidden', 'true');
  cue.append(stem, document.createTextNode('Scroll to construct'));
  return cue;
}
