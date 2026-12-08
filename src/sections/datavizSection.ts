import '../styles/extra-sections.css';
import {
  clamp,
  easeInOutCubic,
  easeOutQuint,
  lerp,
  remap,
  sampleQuadraticBezier,
  sliceTextByProgress,
  stepSpring,
} from '../engine/math';
import type {
  AgentTrack,
  SectionChoreography,
  SectionModule,
  SectionUpdateContext,
} from '../types/choreography';

const HEADING = 'Curves and geometry plot themselves on scroll.';
const COPY = 'Inspect real easing math, spring settling, and cursor trajectories.';

type CurveMode = 'easing' | 'spring' | 'bezier';

interface CurveSeries {
  labelA: string;
  labelB: string;
  labelC: string;
  fnA: (t: number) => number;
  fnB: (t: number) => number;
  fnC: (t: number) => number;
}

const PAD_X = 28;
const PAD_Y = 18;
const PLOT_W = 420;
const PLOT_H = 174;
const SAMPLE_TS = [0.2, 0.4, 0.6, 0.8, 1.0] as const;

function buildSpringCurve(dampingRatio: number): (t: number) => number {
  const omega = 9;
  const k = omega * omega;
  const c = 2 * dampingRatio * omega;
  const points: number[] = [0];
  let state = { value: 0, velocity: 0 };
  const steps = 60;
  for (let i = 1; i <= steps; i += 1) {
    state = stepSpring(state, 1, k, c, 1 / steps);
    points.push(state.value);
  }
  return (t: number) => {
    const idx = clamp(t, 0, 1) * steps;
    const lo = Math.floor(idx);
    const hi = Math.min(steps, lo + 1);
    return lerp(points[lo], points[hi], idx - lo);
  };
}

const SERIES: Record<CurveMode, CurveSeries> = {
  easing: {
    labelA: 'easeOutQuint',
    labelB: 'easeInOutCubic',
    labelC: 'Linear reference',
    fnA: (t) => easeOutQuint(t),
    fnB: (t) => easeInOutCubic(t),
    fnC: (t) => t,
  },
  spring: {
    labelA: 'Critical (z = 1.02)',
    labelB: 'Light bounce (z = 0.65)',
    labelC: 'Slow settle (z = 1.4)',
    fnA: buildSpringCurve(1.02),
    fnB: buildSpringCurve(0.65),
    fnC: buildSpringCurve(1.4),
  },
  bezier: {
    labelA: 'Arc lift y(t)',
    labelB: 'Arc progress x(t)',
    labelC: 'Chord blend',
    fnA: (t) =>
      sampleQuadraticBezier({ x: 0, y: 0 }, { x: 0.45, y: 1.05 }, { x: 1, y: 1 }, t).y,
    fnB: (t) =>
      sampleQuadraticBezier({ x: 0, y: 0 }, { x: 0.25, y: 0.9 }, { x: 1, y: 1 }, t).x,
    fnC: (t) => lerp(t, easeInOutCubic(t), 0.5),
  },
};

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      { at: 0, targetId: 'viz-chart', anchor: 'top-left', action: 'drag', label: 'Drag plot frame', marqueeTargetId: 'viz-chart' },
      { at: 0.26, targetId: 'viz-chart', anchor: 'bottom-right', action: 'drag', label: 'Lock chart bounds', marqueeTargetId: 'viz-chart', snapAxis: 'both' },
      { at: 0.28, targetId: 'viz-bars', anchor: 'top-left', action: 'drag', label: 'Drag bar inspector', marqueeTargetId: 'viz-bars' },
      { at: 0.48, targetId: 'viz-bars', anchor: 'bottom-right', action: 'click', label: 'Space sample bars', snapAxis: 'both' },
      { at: 1, targetId: 'viz-axes', anchor: 'top-left', action: 'idle', label: 'Grid calibrated' },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      { at: 0, targetId: 'viz-heading', anchor: 'left-mid', action: 'idle', label: 'Prepare chart title' },
      { at: 0.18, targetId: 'viz-heading', anchor: 'left-mid', action: 'type', label: 'Type chart heading' },
      { at: 0.46, targetId: 'viz-copy', anchor: 'left-mid', action: 'type', label: 'Label math curves' },
      { at: 1, targetId: 'viz-readout', anchor: 'left-mid', action: 'idle', label: 'Values annotated' },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      { at: 0, targetId: 'viz-chart', anchor: 'left-mid', action: 'move', label: 'Ready curve paths' },
      { at: 0.24, targetId: 'viz-tracer', anchor: 'center', action: 'polish', label: 'Plot easing curve' },
      { at: 0.56, targetId: 'viz-tracer', anchor: 'center', action: 'polish', label: 'Draw spring settle' },
      { at: 0.86, targetId: 'viz-tracer', anchor: 'center', action: 'polish', label: 'Finish plot trace' },
      { at: 1, targetId: 'viz-bars', anchor: 'center', action: 'polish', label: 'Bars settled' },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      { at: 0, targetId: 'viz-modes', anchor: 'left-mid', action: 'idle', label: 'Wait on mode switch' },
      { at: 0.55, targetId: 'viz-modes', anchor: 'center', action: 'click', label: 'Wire curve mode switch' },
      { at: 0.85, targetId: 'viz-bars', anchor: 'bottom-mid', action: 'click', label: 'Bind bar inspector' },
      { at: 1, targetId: 'viz-modes', anchor: 'right-mid', action: 'verify', label: 'Controls ready' },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      { at: 0, targetId: 'viz-readout', anchor: 'right-mid', action: 'idle', label: 'Awaiting samples' },
      { at: 0.65, targetId: 'viz-readout', anchor: 'center', action: 'verify', label: 'Verify sample math' },
      { at: 1, targetId: 'viz-readout', anchor: 'right-mid', action: 'verify', label: 'Curves verified' },
    ],
  },
];

function unit(start: number, end: number, value: number): number {
  return remap(start, end, 0, 1, value);
}

function toPlotPoint(t: number, yVal: number): { x: number; y: number } {
  const x = PAD_X + clamp(t, 0, 1) * PLOT_W;
  const y = PAD_Y + (1 - clamp(yVal, -0.1, 1.18)) * PLOT_H;
  return { x, y };
}

function buildPath(fn: (t: number) => number): string {
  const steps = 48;
  const coords: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const pt = toPlotPoint(t, fn(t));
    coords.push(`${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
  }
  return coords.join(' ');
}

export const datavizSection: SectionModule = {
  id: 'dataviz',
  title: 'Curves & charts',
  mount(container, hooks): SectionChoreography {
    const abort = new AbortController();
    const { signal } = abort;

    const stage = document.createElement('section');
    stage.id = 'dataviz';
    stage.className = 'scroll-stage dataviz-stage';
    stage.setAttribute('aria-labelledby', 'viz-heading');

    const sticky = document.createElement('div');
    sticky.className = 'stage-sticky';

    const layout = document.createElement('div');
    layout.className = 'container extra-layout';

    const head = document.createElement('div');
    head.className = 'extra-head';
    const heading = document.createElement('h2');
    heading.id = 'viz-heading';
    heading.className = 'extra-heading';
    heading.dataset.buildId = 'viz-heading';
    heading.setAttribute('aria-label', HEADING);
    heading.textContent = HEADING;

    const copy = document.createElement('p');
    copy.className = 'extra-copy';
    copy.dataset.buildId = 'viz-copy';
    copy.setAttribute('aria-label', COPY);
    copy.textContent = COPY;
    head.append(heading, copy);

    const grid = document.createElement('div');
    grid.className = 'viz-grid';

    // Left: SVG Curve Plotter
    const chartCard = document.createElement('article');
    chartCard.className = 'extra-card viz-chart-card';
    chartCard.dataset.buildId = 'viz-chart';
    chartCard.style.setProperty('--shift-x', '-14px');

    const toolbar = document.createElement('div');
    toolbar.className = 'viz-toolbar';

    const modesWrap = document.createElement('div');
    modesWrap.className = 'viz-modes';
    modesWrap.dataset.buildId = 'viz-modes';
    modesWrap.setAttribute('role', 'radiogroup');
    modesWrap.setAttribute('aria-label', 'Curve family');

    const modeDefs: Array<{ id: CurveMode; label: string }> = [
      { id: 'easing', label: 'Easing' },
      { id: 'spring', label: 'Spring settle' },
      { id: 'bezier', label: 'Bezier arc' },
    ];
    const modeButtons: HTMLButtonElement[] = modeDefs.map((mode, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'viz-mode-btn';
      btn.setAttribute('role', 'radio');
      btn.dataset.mode = mode.id;
      btn.setAttribute('aria-checked', idx === 0 ? 'true' : 'false');
      btn.textContent = mode.label;
      modesWrap.append(btn);
      return btn;
    });

    const legend = document.createElement('div');
    legend.className = 'viz-legend';
    const makeLegend = (cls: string) => {
      const item = document.createElement('span');
      item.className = 'viz-legend-item';
      const swatch = document.createElement('span');
      swatch.className = `viz-legend-swatch ${cls}`;
      swatch.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      item.append(swatch, label);
      legend.append(item);
      return label;
    };
    const legendA = makeLegend('is-a');
    const legendB = makeLegend('is-b');
    const legendC = makeLegend('is-c');
    toolbar.append(modesWrap, legend);

    const svgWrap = document.createElement('div');
    svgWrap.className = 'viz-svg-wrap';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 476 210');
    svg.classList.add('viz-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Computed motion curves');

    const axesGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    axesGroup.dataset.buildId = 'viz-axes';
    for (const frac of [0.25, 0.5, 0.75, 1]) {
      const y = PAD_Y + (1 - frac) * PLOT_H;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(PAD_X));
      line.setAttribute('y1', y.toFixed(1));
      line.setAttribute('x2', String(PAD_X + PLOT_W));
      line.setAttribute('y2', y.toFixed(1));
      line.classList.add('viz-grid-line');
      axesGroup.append(line);
    }
    const xAxis = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    xAxis.setAttribute('x1', String(PAD_X));
    xAxis.setAttribute('y1', String(PAD_Y + PLOT_H));
    xAxis.setAttribute('x2', String(PAD_X + PLOT_W));
    xAxis.setAttribute('y2', String(PAD_Y + PLOT_H));
    xAxis.classList.add('viz-axis');
    const yAxis = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    yAxis.setAttribute('x1', String(PAD_X));
    yAxis.setAttribute('y1', String(PAD_Y));
    yAxis.setAttribute('x2', String(PAD_X));
    yAxis.setAttribute('y2', String(PAD_Y + PLOT_H));
    yAxis.classList.add('viz-axis');
    axesGroup.append(xAxis, yAxis);

    const makeCurvePath = (cls: string) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('pathLength', '1');
      path.classList.add('viz-curve', cls);
      return path;
    };
    const pathC = makeCurvePath('viz-curve-c');
    const pathB = makeCurvePath('viz-curve-b');
    const pathA = makeCurvePath('viz-curve-a');

    const sampleMarker = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    sampleMarker.setAttribute('r', '4.5');
    sampleMarker.classList.add('viz-sample-marker');

    const tracer = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    tracer.setAttribute('r', '5');
    tracer.dataset.buildId = 'viz-tracer';
    tracer.classList.add('viz-tracer');

    svg.append(axesGroup, pathC, pathB, pathA, sampleMarker, tracer);
    svgWrap.append(svg);
    chartCard.append(toolbar, svgWrap);

    // Right: Sample Bar Inspector
    const barsCard = document.createElement('article');
    barsCard.className = 'extra-card viz-bars-card';
    barsCard.dataset.buildId = 'viz-bars';
    barsCard.style.setProperty('--shift-x', '14px');

    const barsTitle = document.createElement('p');
    barsTitle.className = 'extra-card-title';
    barsTitle.textContent = 'Sample outputs';

    const barsPlot = document.createElement('div');
    barsPlot.className = 'viz-bars-plot';

    interface BarSlot {
      t: number;
      btn: HTMLButtonElement;
      valEl: HTMLElement;
      fillEl: HTMLElement;
    }

    const barSlots: BarSlot[] = SAMPLE_TS.map((t, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'viz-bar-btn';
      btn.dataset.sampleIndex = String(idx);
      btn.setAttribute('aria-pressed', idx === 2 ? 'true' : 'false');

      const valEl = document.createElement('span');
      valEl.className = 'viz-bar-val';
      const track = document.createElement('span');
      track.className = 'viz-bar-track';
      const fillEl = document.createElement('span');
      fillEl.className = 'viz-bar-fill';
      track.append(fillEl);
      const keyEl = document.createElement('span');
      keyEl.className = 'viz-bar-key';
      keyEl.textContent = `t=${t.toFixed(1)}`;

      btn.append(valEl, track, keyEl);
      barsPlot.append(btn);
      return { t, btn, valEl, fillEl };
    });

    const readout = document.createElement('p');
    readout.className = 'viz-readout';
    readout.dataset.buildId = 'viz-readout';
    barsCard.append(barsTitle, barsPlot, readout);

    grid.append(chartCard, barsCard);
    layout.append(head, grid);
    sticky.append(layout);
    stage.append(sticky);
    container.append(stage);

    let activeMode: CurveMode = 'easing';
    let selectedSample = 2;
    let lastProgress = 0;
    let lastReduced = false;

    const refreshGeometry = () => {
      const series = SERIES[activeMode];
      legendA.textContent = series.labelA;
      legendB.textContent = series.labelB;
      legendC.textContent = series.labelC;

      pathA.setAttribute('d', buildPath(series.fnA));
      pathB.setAttribute('d', buildPath(series.fnB));
      pathC.setAttribute('d', buildPath(series.fnC));

      const sampleT = SAMPLE_TS[selectedSample];
      const outA = series.fnA(sampleT);
      const outB = series.fnB(sampleT);
      const markerPt = toPlotPoint(sampleT, outA);
      sampleMarker.setAttribute('cx', markerPt.x.toFixed(1));
      sampleMarker.setAttribute('cy', markerPt.y.toFixed(1));

      readout.textContent = `t ${sampleT.toFixed(1)} | ${series.labelA}: ${outA.toFixed(3)} | ${series.labelB}: ${outB.toFixed(3)}`;
    };

    const apply = (progress: number, ctx: Pick<SectionUpdateContext, 'reducedMotion' | 'blueprintMode'>) => {
      lastProgress = progress;
      lastReduced = ctx.reducedMotion;
      const p = ctx.reducedMotion ? 1 : clamp(progress, 0, 1);

      const lockChart = easeOutQuint(unit(0, 0.28, p));
      const lockBars = easeOutQuint(unit(0.24, 0.5, p));
      chartCard.style.setProperty('--lock', lockChart.toFixed(4));
      barsCard.style.setProperty('--lock', lockBars.toFixed(4));

      heading.textContent = ctx.reducedMotion ? HEADING : sliceTextByProgress(HEADING, unit(0.15, 0.42, p));
      copy.textContent = ctx.reducedMotion ? COPY : sliceTextByProgress(COPY, unit(0.32, 0.6, p));

      const drawT = ctx.reducedMotion ? 1 : easeInOutCubic(unit(0.24, 0.85, p));
      pathA.style.strokeDashoffset = (1 - drawT).toFixed(4);
      pathB.style.strokeDashoffset = (1 - clamp(drawT * 1.04 - 0.04, 0, 1)).toFixed(4);
      pathC.style.strokeDashoffset = (1 - clamp(drawT * 1.1, 0, 1)).toFixed(4);

      const series = SERIES[activeMode];
      const tracerPt = toPlotPoint(drawT, series.fnA(drawT));
      tracer.setAttribute('cx', tracerPt.x.toFixed(1));
      tracer.setAttribute('cy', tracerPt.y.toFixed(1));

      const barGrow = ctx.reducedMotion ? 1 : easeOutQuint(unit(0.45, 0.92, p));
      barSlots.forEach((slot, idx) => {
        const val = series.fnA(slot.t);
        slot.valEl.textContent = val.toFixed(2);
        const scaled = clamp((val / 1.15) * barGrow, 0.04, 1);
        slot.fillEl.style.setProperty('--bar-scale', scaled.toFixed(4));
        slot.btn.setAttribute('aria-pressed', idx === selectedSample ? 'true' : 'false');
      });

      chartCard.classList.toggle('is-wireframe', ctx.blueprintMode || lockChart < 0.9);
      barsCard.classList.toggle('is-wireframe', ctx.blueprintMode || lockBars < 0.9);

      const built = ctx.reducedMotion || p > 0.78;
      stage.querySelectorAll<HTMLElement>('[data-build-id]').forEach((node) => {
        if (built) node.setAttribute('data-built', 'true');
        else node.removeAttribute('data-built');
      });
    };

    modesWrap.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('[data-mode]');
        if (!btn) return;
        const nextMode = btn.dataset.mode as CurveMode;
        if (!(nextMode in SERIES)) return;
        activeMode = nextMode;
        modeButtons.forEach((b) => b.setAttribute('aria-checked', b === btn ? 'true' : 'false'));
        refreshGeometry();
        apply(lastProgress, { reducedMotion: lastReduced, blueprintMode: hooks.getState().blueprintMode });
        hooks.summonAgentToPoint('sora', event.clientX, event.clientY, `Plot ${btn.textContent}`, 800);
      },
      { signal },
    );

    barsPlot.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('[data-sample-index]');
        if (!btn) return;
        selectedSample = Number(btn.dataset.sampleIndex ?? '2');
        refreshGeometry();
        apply(lastProgress, { reducedMotion: lastReduced, blueprintMode: hooks.getState().blueprintMode });
        hooks.summonAgentToPoint('devon', event.clientX, event.clientY, `Sample t=${SAMPLE_TS[selectedSample].toFixed(1)}`, 750);
      },
      { signal },
    );

    refreshGeometry();
    const reducedAtMount =
      hooks.getState().reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    apply(reducedAtMount ? 1 : 0, {
      reducedMotion: reducedAtMount,
      blueprintMode: hooks.getState().blueprintMode,
    });

    return {
      sectionId: 'dataviz',
      title: 'Curves & charts',
      index: 4,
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
