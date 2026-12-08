import '../styles/tokens-workbench.css';
import {
  clamp,
  easeInOutCubic,
  easeOutQuint,
  remap,
  sliceTextByProgress,
  stepSpring,
} from '../engine/math';
import type { AgentTrack, AppHooks, SectionModule, SectionUpdateContext } from '../types/choreography';

const HEADING = 'Controls wire themselves to live state.';
const COPY = 'Adjust spring physics or tune agent speed directly on the canvas.';
const LABEL_STIFFNESS = 'Spring stiffness';
const LABEL_DAMPING = 'Spring damping';
const LABEL_PACE = 'Agent pace';

const PUCK = 28;
const TARGET = 16;

const PACES = [
  { id: 'calm', label: 'Calm', speed: 0.65 },
  { id: 'balanced', label: 'Balanced', speed: 1 },
  { id: 'brisk', label: 'Brisk', speed: 1.55 },
] as const;

function scrub(
  progress: number,
  start: number,
  end: number,
  ease: (t: number) => number = easeOutQuint,
): number {
  return ease(remap(start, end, 0, 1, progress));
}

function visibleText(full: string, amount: number): string {
  return sliceTextByProgress(full, amount);
}

function setBuilt(el: HTMLElement, built: boolean): void {
  if (built) el.setAttribute('data-built', 'true');
  else el.removeAttribute('data-built');
}

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      {
        at: 0.04,
        targetId: 'workbench-controls',
        anchor: 'top-left',
        action: 'move',
        label: 'Frame the control deck',
      },
      {
        at: 0.14,
        targetId: 'workbench-controls',
        anchor: 'bottom-right',
        action: 'drag',
        label: 'Lock the deck edges',
        marqueeTargetId: 'workbench-controls',
        snapAxis: 'both',
      },
      {
        at: 0.2,
        targetId: 'workbench-arena',
        anchor: 'top-left',
        action: 'move',
        label: 'Frame the puck arena',
      },
      {
        at: 0.28,
        targetId: 'workbench-arena',
        anchor: 'bottom-right',
        action: 'click',
        label: 'Lock the arena frame',
        marqueeTargetId: 'workbench-arena',
        snapAxis: 'both',
      },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      {
        at: 0.26,
        targetId: 'workbench-heading',
        anchor: 'left-mid',
        action: 'type',
        label: 'Type the heading',
      },
      {
        at: 0.36,
        targetId: 'workbench-copy',
        anchor: 'left-mid',
        action: 'type',
        label: 'Type the subtitle',
      },
      {
        at: 0.44,
        targetId: 'workbench-label-stiffness',
        anchor: 'left-mid',
        action: 'type',
        label: 'Label spring stiffness',
      },
      {
        at: 0.5,
        targetId: 'workbench-label-damping',
        anchor: 'left-mid',
        action: 'type',
        label: 'Label spring damping',
      },
      {
        at: 0.55,
        targetId: 'workbench-label-pace',
        anchor: 'left-mid',
        action: 'type',
        label: 'Label agent pace',
      },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      {
        at: 0.48,
        targetId: 'workbench-stiffness',
        anchor: 'right-mid',
        action: 'drag',
        label: 'Wire stiffness',
      },
      {
        at: 0.6,
        targetId: 'workbench-trace-stiffness',
        anchor: 'center',
        action: 'drag',
        label: 'Draw the stiffness trace',
      },
      {
        at: 0.7,
        targetId: 'workbench-damping',
        anchor: 'right-mid',
        action: 'drag',
        label: 'Wire damping',
      },
      {
        at: 0.8,
        targetId: 'workbench-wiring',
        anchor: 'center',
        action: 'click',
        label: 'Connect the signal traces',
      },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      {
        at: 0.76,
        targetId: 'workbench-arena',
        anchor: 'center',
        action: 'polish',
        label: 'Polish the arena surface',
      },
      {
        at: 0.86,
        targetId: 'workbench-puck',
        anchor: 'center',
        action: 'drag',
        label: 'Settle the spring puck',
      },
      {
        at: 0.96,
        targetId: 'workbench-target',
        anchor: 'center',
        action: 'polish',
        label: 'Sharpen the target mark',
      },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      {
        at: 0.84,
        targetId: 'workbench-controls',
        anchor: 'left-mid',
        action: 'verify',
        label: 'Verify the live sliders',
      },
      {
        at: 0.92,
        targetId: 'workbench-pace',
        anchor: 'center',
        action: 'verify',
        label: 'Verify agent pace',
      },
      {
        at: 0.98,
        targetId: 'workbench-board',
        anchor: 'bottom-right',
        action: 'verify',
        label: 'Controls are live',
      },
    ],
  },
];

export const workbenchSection: SectionModule = {
  id: 'workbench',
  title: 'Live controls',
  mount(container, hooks: AppHooks) {
    const stage = document.createElement('section');
    stage.className = 'scroll-stage workbench-stage';
    stage.id = 'workbench';
    stage.setAttribute('aria-labelledby', 'workbench-heading');

    const paceMarkup = PACES.map(
      (pace) => `
        <button
          type="button"
          class="pace-btn"
          role="radio"
          data-build-id="workbench-pace-${pace.id}"
          data-speed="${pace.speed}"
          aria-checked="false"
        >${pace.label}</button>
      `,
    ).join('');

    stage.innerHTML = `
      <div class="stage-sticky">
        <div class="container workbench-studio">
          <div class="workbench-head">
            <h2 id="workbench-heading" class="workbench-heading" data-build-id="workbench-heading" aria-label="${HEADING}">${HEADING}</h2>
            <p class="workbench-copy" data-build-id="workbench-copy" aria-label="${COPY}">${COPY}</p>
          </div>
          <div class="workbench-board" data-build-id="workbench-board">
            <div class="control-deck" data-build-id="workbench-controls" style="--shift-x: -16px">
              <label class="control" data-build-id="workbench-stiffness">
                <span class="control-top">
                  <span class="control-label" data-build-id="workbench-label-stiffness">${LABEL_STIFFNESS}</span>
                  <output class="control-readout" for="workbench-stiffness-input" data-build-id="workbench-value-stiffness">190</output>
                </span>
                <input
                  id="workbench-stiffness-input"
                  class="control-range"
                  type="range"
                  min="80"
                  max="360"
                  step="1"
                  value="190"
                />
              </label>
              <label class="control" data-build-id="workbench-damping">
                <span class="control-top">
                  <span class="control-label" data-build-id="workbench-label-damping">${LABEL_DAMPING}</span>
                  <output class="control-readout" for="workbench-damping-input" data-build-id="workbench-value-damping">18</output>
                </span>
                <input
                  id="workbench-damping-input"
                  class="control-range"
                  type="range"
                  min="8"
                  max="34"
                  step="1"
                  value="18"
                />
              </label>
              <div class="pace-block">
                <span class="control-label" id="workbench-pace-label" data-build-id="workbench-label-pace">${LABEL_PACE}</span>
                <div class="pace" data-build-id="workbench-pace" role="radiogroup" aria-labelledby="workbench-pace-label">
                  ${paceMarkup}
                </div>
              </div>
            </div>
            <div class="wiring" data-build-id="workbench-wiring-slot">
              <svg class="wiring-svg" data-build-id="workbench-wiring" viewBox="0 0 80 320" preserveAspectRatio="none" aria-hidden="true">
                <path class="signal-trace trace-a" data-build-id="workbench-trace-stiffness" pathLength="1" d="M0 58 H26 C40 58 36 92 80 108" />
                <path class="signal-trace trace-b" data-build-id="workbench-trace-damping" pathLength="1" d="M0 156 H30 C48 156 44 168 80 176" />
                <path class="signal-trace trace-c" data-build-id="workbench-trace-pace" pathLength="1" d="M0 248 H22 C38 248 42 220 80 232" />
              </svg>
            </div>
            <div class="spring-arena" data-build-id="workbench-arena" style="--shift-x: 16px" role="group" aria-label="Spring puck arena. Click to move the target, or drag the puck.">
              <svg class="arena-link" data-build-id="workbench-vector" aria-hidden="true">
                <line x1="0" y1="0" x2="0" y2="0"></line>
              </svg>
              <div class="arena-target" data-build-id="workbench-target"></div>
              <div class="arena-puck" data-build-id="workbench-puck" role="presentation"></div>
              <p class="arena-readout" data-build-id="workbench-readout">x 0.0  y 0.0  v 0.0</p>
            </div>
          </div>
        </div>
      </div>
    `;

    container.appendChild(stage);

    const heading = stage.querySelector<HTMLElement>('[data-build-id="workbench-heading"]')!;
    const copy = stage.querySelector<HTMLElement>('[data-build-id="workbench-copy"]')!;
    const labelStiffness = stage.querySelector<HTMLElement>('[data-build-id="workbench-label-stiffness"]')!;
    const labelDamping = stage.querySelector<HTMLElement>('[data-build-id="workbench-label-damping"]')!;
    const labelPace = stage.querySelector<HTMLElement>('[data-build-id="workbench-label-pace"]')!;
    const deck = stage.querySelector<HTMLElement>('[data-build-id="workbench-controls"]')!;
    const wiring = stage.querySelector<HTMLElement>('[data-build-id="workbench-wiring"]')!;
    const arena = stage.querySelector<HTMLElement>('[data-build-id="workbench-arena"]')!;
    const puckEl = stage.querySelector<HTMLElement>('[data-build-id="workbench-puck"]')!;
    const targetEl = stage.querySelector<HTMLElement>('[data-build-id="workbench-target"]')!;
    const readout = stage.querySelector<HTMLElement>('[data-build-id="workbench-readout"]')!;
    const stiffnessInput = stage.querySelector<HTMLInputElement>('#workbench-stiffness-input')!;
    const dampingInput = stage.querySelector<HTMLInputElement>('#workbench-damping-input')!;
    const stiffnessOut = stage.querySelector<HTMLOutputElement>('[data-build-id="workbench-value-stiffness"]')!;
    const dampingOut = stage.querySelector<HTMLOutputElement>('[data-build-id="workbench-value-damping"]')!;
    const paceButtons = [...stage.querySelectorAll<HTMLButtonElement>('.pace-btn')];
    const traceA = stage.querySelector<SVGPathElement>('[data-build-id="workbench-trace-stiffness"]')!;
    const traceB = stage.querySelector<SVGPathElement>('[data-build-id="workbench-trace-damping"]')!;
    const traceC = stage.querySelector<SVGPathElement>('[data-build-id="workbench-trace-pace"]')!;
    const link = stage.querySelector<SVGSVGElement>('[data-build-id="workbench-vector"]')!;
    const line = link.querySelector('line')!;

    const abort = new AbortController();
    const { signal } = abort;

    const puck = { x: 0, y: 0, vx: 0, vy: 0 };
    const target = { x: 0, y: 0 };
    let polish = 1;
    let dragging = false;
    let placed = false;
    let alive = true;
    let raf = 0;
    let lastTime = 0;
    let lastProgress = 0;
    let lastReduced = hooks.getState().reducedMotion;

    function syncPace(speed: number): void {
      let best: (typeof PACES)[number] = PACES[0];
      let bestDist = Infinity;
      PACES.forEach((pace) => {
        const dist = Math.abs(pace.speed - speed);
        if (dist < bestDist) {
          best = pace;
          bestDist = dist;
        }
      });
      paceButtons.forEach((button) => {
        button.setAttribute('aria-checked', Number(button.dataset.speed) === best.speed ? 'true' : 'false');
      });
    }

    function render(): void {
      const scale = 0.94 + polish * 0.06;
      puckEl.style.transform = `translate3d(${puck.x}px, ${puck.y}px, 0) scale(${scale})`;
      const targetX = target.x + (PUCK - TARGET) / 2;
      const targetY = target.y + (PUCK - TARGET) / 2;
      targetEl.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      const rect = arena.getBoundingClientRect();
      const width = Math.max(rect.width, 1);
      const height = Math.max(rect.height, 1);
      link.setAttribute('viewBox', `0 0 ${width} ${height}`);
      const x1 = puck.x + PUCK / 2;
      const y1 = puck.y + PUCK / 2;
      const x2 = target.x + PUCK / 2;
      const y2 = target.y + PUCK / 2;
      line.setAttribute('x1', x1.toFixed(2));
      line.setAttribute('y1', y1.toFixed(2));
      line.setAttribute('x2', x2.toFixed(2));
      line.setAttribute('y2', y2.toFixed(2));
      const speed = Math.hypot(puck.vx, puck.vy);
      readout.textContent = `x ${x1.toFixed(1)}  y ${y1.toFixed(1)}  v ${speed.toFixed(1)}`;
    }

    function placeAtCenter(): void {
      const rect = arena.getBoundingClientRect();
      const x = Math.max(0, (rect.width - PUCK) / 2);
      const y = Math.max(0, (rect.height - PUCK) / 2);
      target.x = x;
      target.y = y;
      puck.x = x;
      puck.y = y;
      puck.vx = 0;
      puck.vy = 0;
      placed = rect.width > 0 && rect.height > 0;
    }

    function springConstants(): { stiffness: number; damping: number } {
      return {
        stiffness: clamp(Number(stiffnessInput.value) || 190, 80, 360),
        damping: clamp(Number(dampingInput.value) || 18, 8, 34),
      };
    }

    function tick(now: number): void {
      if (!alive) return;
      const dt = Math.min(1 / 30, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const reducedNow = hooks.getState().reducedMotion;
      if (reducedNow) {
        puck.x = target.x;
        puck.y = target.y;
        puck.vx = 0;
        puck.vy = 0;
      } else if (dt > 0) {
        const { stiffness, damping } = springConstants();
        const nextX = stepSpring({ value: puck.x, velocity: puck.vx }, target.x, stiffness, damping, dt);
        const nextY = stepSpring({ value: puck.y, velocity: puck.vy }, target.y, stiffness, damping, dt);
        puck.x = nextX.value;
        puck.vx = nextX.velocity;
        puck.y = nextY.value;
        puck.vy = nextY.velocity;
      }
      render();
      const distance = Math.hypot(puck.x - target.x, puck.y - target.y);
      const speed = Math.hypot(puck.vx, puck.vy);
      if (!reducedNow && (distance > 0.08 || speed > 0.08)) {
        raf = requestAnimationFrame(tick);
      } else {
        puck.vx = 0;
        puck.vy = 0;
        render();
        raf = 0;
      }
    }

    function startLoop(): void {
      if (!alive || raf) return;
      lastTime = performance.now();
      raf = requestAnimationFrame(tick);
    }

    function pointFromClient(clientX: number, clientY: number): { x: number; y: number } {
      const rect = arena.getBoundingClientRect();
      return {
        x: clamp(clientX - rect.left - PUCK / 2, 0, Math.max(0, rect.width - PUCK)),
        y: clamp(clientY - rect.top - PUCK / 2, 0, Math.max(0, rect.height - PUCK)),
      };
    }

    arena.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        const point = pointFromClient(event.clientX, event.clientY);
        target.x = point.x;
        target.y = point.y;
        const onPuck = event.target instanceof Element && !!event.target.closest('[data-build-id="workbench-puck"]');
        if (onPuck) {
          dragging = true;
          arena.setPointerCapture(event.pointerId);
        }
        startLoop();
      },
      { signal },
    );

    arena.addEventListener(
      'pointermove',
      (event) => {
        if (!dragging) return;
        const point = pointFromClient(event.clientX, event.clientY);
        target.x = point.x;
        target.y = point.y;
        startLoop();
      },
      { signal },
    );

    const endDrag = (): void => {
      dragging = false;
    };
    arena.addEventListener('pointerup', endDrag, { signal });
    arena.addEventListener('pointercancel', endDrag, { signal });

    stiffnessInput.addEventListener(
      'input',
      () => {
        stiffnessOut.textContent = stiffnessInput.value;
        startLoop();
      },
      { signal },
    );
    dampingInput.addEventListener(
      'input',
      () => {
        dampingOut.textContent = dampingInput.value;
        startLoop();
      },
      { signal },
    );

    paceButtons.forEach((button, index) => {
      button.addEventListener(
        'click',
        () => {
          const speed = Number(button.dataset.speed);
          if (Number.isFinite(speed)) hooks.setCursorSpeed(speed);
        },
        { signal },
      );
      button.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
            return;
          }
          event.preventDefault();
          const dir = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
          const next = paceButtons[(index + dir + paceButtons.length) % paceButtons.length];
          next?.focus();
          next?.click();
        },
        { signal },
      );
    });

    syncPace(hooks.getState().cursorSpeed);

    const unsubscribe = hooks.onStateChange((state) => {
      syncPace(state.cursorSpeed);
      if (state.reducedMotion !== lastReduced) {
        lastReduced = state.reducedMotion;
        apply(lastProgress, state.reducedMotion);
        if (state.reducedMotion) {
          puck.x = target.x;
          puck.y = target.y;
          puck.vx = 0;
          puck.vy = 0;
          render();
        } else {
          startLoop();
        }
      }
    });

    const observer = new ResizeObserver(() => {
      if (!placed) {
        placeAtCenter();
        render();
        return;
      }
      const rect = arena.getBoundingClientRect();
      target.x = clamp(target.x, 0, Math.max(0, rect.width - PUCK));
      target.y = clamp(target.y, 0, Math.max(0, rect.height - PUCK));
      if (hooks.getState().reducedMotion) {
        puck.x = target.x;
        puck.y = target.y;
        puck.vx = 0;
        puck.vy = 0;
      }
      render();
    });
    observer.observe(arena);
    placeAtCenter();
    render();

    function apply(progress: number, reducedMotion: boolean): void {
      const p = reducedMotion ? 1 : progress;
      lastProgress = progress;

      deck.style.setProperty('--lock', scrub(p, 0, 0.18).toFixed(4));
      arena.style.setProperty('--lock', scrub(p, 0.08, 0.28).toFixed(4));

      heading.textContent = visibleText(HEADING, scrub(p, 0.25, 0.36));
      copy.textContent = visibleText(COPY, scrub(p, 0.32, 0.44));
      labelStiffness.textContent = visibleText(LABEL_STIFFNESS, scrub(p, 0.4, 0.48));
      labelDamping.textContent = visibleText(LABEL_DAMPING, scrub(p, 0.46, 0.52));
      labelPace.textContent = visibleText(LABEL_PACE, scrub(p, 0.5, 0.55));

      const wire = scrub(p, 0.45, 0.82, easeInOutCubic);
      deck.style.setProperty('--wire', wire.toFixed(4));
      wiring.style.setProperty('--wire', wire.toFixed(4));
      traceA.style.setProperty('--trace', (1 - scrub(p, 0.45, 0.68, easeInOutCubic)).toFixed(4));
      traceB.style.setProperty('--trace', (1 - scrub(p, 0.52, 0.74, easeInOutCubic)).toFixed(4));
      traceC.style.setProperty('--trace', (1 - scrub(p, 0.6, 0.82, easeInOutCubic)).toFixed(4));

      polish = scrub(p, 0.75, 1);
      arena.style.setProperty('--polish', polish.toFixed(4));
      render();

      const built = polish > 0.55;
      stage.querySelectorAll<HTMLElement>('[data-build-id]').forEach((node) => setBuilt(node, built));
    }

    function onProgress(progress: number, ctx: SectionUpdateContext): void {
      lastReduced = ctx.reducedMotion;
      apply(progress, ctx.reducedMotion);
    }

    const reducedAtMount =
      hooks.getState().reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    apply(reducedAtMount ? 1 : 0, reducedAtMount);

    return {
      sectionId: 'workbench',
      title: 'Live controls',
      index: 5,
      trackEl: stage,
      tracks,
      onProgress,
      destroy() {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        observer.disconnect();
        unsubscribe();
        abort.abort();
        stage.remove();
      },
    };
  },
};
