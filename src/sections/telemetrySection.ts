import '../styles/telemetry-finale.css';
import {
  clamp,
  easeOutQuint,
  remap,
  sliceTextByProgress,
} from '../engine/math';
import type {
  AgentTrack,
  AppHooks,
  SectionModule,
  SectionUpdateContext,
} from '../types/choreography';

type TokenKind = 'plain' | 'kw' | 'str' | 'num' | 'muted';

interface Token {
  text: string;
  kind: TokenKind;
}

const HEADING = 'Source code and telemetry verify the build.';
const COPY =
  'Every motion stays on GPU transforms while live DOM telemetry checks the page.';

const CODE_LINES: readonly Token[][] = [
  [{ text: '// Anchors use [data-build-id] bounds.', kind: 'muted' }],
  [],
  [
    { text: 'function', kind: 'kw' },
    { text: ' resolveAnchor(id: ', kind: 'plain' },
    { text: 'string', kind: 'kw' },
    { text: ') {', kind: 'plain' },
  ],
  [
    { text: '  ', kind: 'plain' },
    { text: 'const', kind: 'kw' },
    { text: ' node = document.querySelector(', kind: 'plain' },
  ],
  [
    { text: '    ', kind: 'plain' },
    { text: '`[data-build-id="${id}"]`', kind: 'str' },
    { text: ',', kind: 'plain' },
  ],
  [{ text: '  );', kind: 'plain' }],
  [
    { text: '  ', kind: 'plain' },
    { text: 'if', kind: 'kw' },
    { text: ' (!node) ', kind: 'plain' },
    { text: 'return', kind: 'kw' },
    { text: ' ', kind: 'plain' },
    { text: 'null', kind: 'kw' },
    { text: ';', kind: 'plain' },
  ],
  [
    { text: '  ', kind: 'plain' },
    { text: 'const', kind: 'kw' },
    { text: ' rect = node.getBoundingClientRect();', kind: 'plain' },
  ],
  [
    { text: '  ', kind: 'plain' },
    { text: 'return', kind: 'kw' },
    { text: ' { x: rect.left, y: rect.top };', kind: 'plain' },
  ],
  [{ text: '}', kind: 'plain' }],
  [],
  [
    { text: 'function', kind: 'kw' },
    { text: ' placeCursor(x: ', kind: 'plain' },
    { text: 'number', kind: 'kw' },
    { text: ', y: ', kind: 'plain' },
    { text: 'number', kind: 'kw' },
    { text: ') {', kind: 'plain' },
  ],
  [{ text: '  cursor.style.transform =', kind: 'plain' }],
  [
    { text: '    ', kind: 'plain' },
    { text: '`translate3d(${x}px, ${y}px, 0)`', kind: 'str' },
    { text: ';', kind: 'plain' },
  ],
  [{ text: '}', kind: 'plain' }],
  [],
  [{ text: '.cursor {', kind: 'plain' }],
  [
    { text: '  transform: ', kind: 'plain' },
    { text: 'translate3d', kind: 'kw' },
    { text: '(', kind: 'plain' },
    { text: '0', kind: 'num' },
    { text: 'px, ', kind: 'plain' },
    { text: '0', kind: 'num' },
    { text: 'px, ', kind: 'plain' },
    { text: '0', kind: 'num' },
    { text: ');', kind: 'plain' },
  ],
  [{ text: '  will-change: transform;', kind: 'muted' }],
  [{ text: '}', kind: 'plain' }],
];

const SOURCE = CODE_LINES.map((line) => line.map((token) => token.text).join('')).join('\n');

const PIPE_NODES = [
  { id: 'telemetry-node-tokens', label: 'Tokens', tone: 'sora' },
  { id: 'telemetry-node-grid', label: 'Grid', tone: 'lin' },
  { id: 'telemetry-node-type', label: 'Type', tone: 'maren' },
  { id: 'telemetry-node-controls', label: 'Controls', tone: 'kaito' },
  { id: 'telemetry-node-ship', label: 'Ship', tone: 'devon' },
] as const;

const CONNECTORS = ['M 10 10 H 30', 'M 30 10 H 50', 'M 50 10 H 70', 'M 70 10 H 90'];

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      { at: 0, targetId: 'telemetry-code', anchor: 'top-left', action: 'drag', label: 'Drag the code panel', marqueeTargetId: 'telemetry-code' },
      { at: 0.16, targetId: 'telemetry-code', anchor: 'bottom-right', action: 'click', label: 'Lock code bounds', snapAxis: 'both' },
      { at: 0.22, targetId: 'telemetry-readout', anchor: 'top-left', action: 'drag', label: 'Drag the telemetry panel', marqueeTargetId: 'telemetry-readout' },
      { at: 0.38, targetId: 'telemetry-readout', anchor: 'bottom-right', action: 'click', label: 'Lock telemetry bounds', snapAxis: 'both' },
      { at: 0.64, targetId: 'telemetry-pipeline', anchor: 'left-mid', action: 'idle', label: 'Hold the pipeline frame', offsetY: -4 },
      { at: 1, targetId: 'telemetry-code', anchor: 'bottom-left', action: 'verify', label: 'Code panel framed', offsetX: 10, offsetY: -6 },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      { at: 0, targetId: 'telemetry-code', anchor: 'top-mid', action: 'move', label: 'Open anchor.ts', offsetY: 16 },
      { at: 0.36, targetId: 'telemetry-code', anchor: 'left-mid', action: 'type', label: 'Type the anchor resolver', offsetX: 18 },
      { at: 0.52, targetId: 'telemetry-pipeline', anchor: 'center', action: 'polish', label: 'Draw pipeline connectors' },
      { at: 0.65, targetId: 'telemetry-code', anchor: 'bottom-right', action: 'type', label: 'Set translate3d', offsetX: -12, offsetY: -10 },
      { at: 0.9, targetId: 'telemetry-status', anchor: 'right-mid', action: 'verify', label: 'Lock verified status', offsetX: -4 },
      { at: 1, targetId: 'telemetry-readout', anchor: 'bottom-right', action: 'verify', label: 'Telemetry verified', offsetX: -8, offsetY: -6 },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      { at: 0, targetId: 'telemetry-heading', anchor: 'left-mid', action: 'move', label: 'Find the heading', offsetX: 4 },
      { at: 0.58, targetId: 'telemetry-heading', anchor: 'left-mid', action: 'type', label: 'Type the heading', offsetX: 12, offsetY: 4 },
      { at: 0.72, targetId: 'telemetry-copy', anchor: 'left-mid', action: 'type', label: 'Type the subtitle', offsetX: 10, offsetY: 2 },
      { at: 0.85, targetId: 'telemetry-node-type', anchor: 'top-mid', action: 'polish', label: 'Mark the type node', offsetY: 6 },
      { at: 1, targetId: 'telemetry-heading', anchor: 'right-mid', action: 'idle', label: 'Copy is set', offsetX: -8 },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      { at: 0, targetId: 'telemetry-pipeline', anchor: 'top-left', action: 'move', label: 'Survey the pipeline', offsetX: 8, offsetY: 8 },
      { at: 0.58, targetId: 'telemetry-node-tokens', anchor: 'center', action: 'polish', label: 'Finish Tokens' },
      { at: 0.68, targetId: 'telemetry-node-grid', anchor: 'center', action: 'polish', label: 'Finish Grid' },
      { at: 0.76, targetId: 'telemetry-node-controls', anchor: 'center', action: 'polish', label: 'Finish Controls' },
      { at: 0.85, targetId: 'telemetry-node-ship', anchor: 'center', action: 'polish', label: 'Finish Ship' },
      { at: 1, targetId: 'telemetry-pipeline', anchor: 'bottom-mid', action: 'idle', label: 'Pipeline surfaced', offsetY: -4 },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      { at: 0, targetId: 'telemetry-readout', anchor: 'top-right', action: 'move', label: 'Read the instruments', offsetX: -8, offsetY: 8 },
      { at: 0.4, targetId: 'telemetry-readout', anchor: 'left-mid', action: 'idle', label: 'Watch the live viewport', offsetX: 8 },
      { at: 0.84, targetId: 'telemetry-status', anchor: 'center', action: 'click', label: 'Lock verified status' },
      { at: 1, targetId: 'telemetry-readout', anchor: 'bottom-mid', action: 'verify', label: 'Readout verified', offsetY: -6 },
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

function lineLength(line: readonly Token[]): number {
  return line.reduce((total, token) => total + token.text.length, 0);
}

function renderCode(host: HTMLElement, visible: string, showCaret: boolean): void {
  const fragment = document.createDocumentFragment();
  let cursor = 0;

  CODE_LINES.forEach((line, index) => {
    const start = cursor;
    const length = lineLength(line);
    const end = start + length;
    cursor = end + (index < CODE_LINES.length - 1 ? 1 : 0);
    if (visible.length < start && !(showCaret && index === 0 && visible.length === 0)) return;
    if (visible.length < start) return;

    const shown = visible.slice(start, Math.min(visible.length, end));
    const row = el('span', 'telemetry-code-line');
    let offset = 0;
    for (const token of line) {
      if (offset >= shown.length) break;
      const part = token.text.slice(0, shown.length - offset);
      const span = el('span', `tok tok-${token.kind}`);
      span.textContent = part;
      row.appendChild(span);
      offset += part.length;
    }
    const caretHere =
      showCaret &&
      visible.length >= start &&
      visible.length <= end &&
      (visible.length < SOURCE.length || visible.length === 0);
    if (caretHere) {
      row.appendChild(el('span', 'telemetry-caret', { 'aria-hidden': 'true' }));
    }
    fragment.appendChild(row);
  });

  if (showCaret && visible.length === 0 && fragment.childNodes.length === 0) {
    const row = el('span', 'telemetry-code-line');
    row.appendChild(el('span', 'telemetry-caret', { 'aria-hidden': 'true' }));
    fragment.appendChild(row);
  }

  host.replaceChildren(fragment);
}

function makeCheck(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('telemetry-node-check');
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.setAttribute('cx', '8');
  circle.setAttribute('cy', '8');
  circle.setAttribute('r', '6.25');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M4.6 8.2 L7 10.4 L11.4 5.6');
  svg.append(circle, path);
  return svg;
}

function setBuilt(node: HTMLElement, built: boolean): void {
  if (built) node.setAttribute('data-built', 'true');
  else node.removeAttribute('data-built');
}

function copyWithFallback(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '0';
    area.style.top = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export const telemetrySection: SectionModule = {
  id: 'telemetry',
  title: 'Code & verify',
  mount(container, hooks: AppHooks) {
    const section = el('section', 'scroll-stage telemetry-stage', { id: 'telemetry' });
    section.setAttribute('aria-labelledby', 'telemetry-heading');

    const sticky = el('div', 'stage-sticky');
    const layout = el('div', 'container telemetry-layout');

    const intro = el('div', 'telemetry-intro');
    const heading = el('h2', 'telemetry-heading build-line', {
      id: 'telemetry-heading',
      'data-build-id': 'telemetry-heading',
      'aria-label': HEADING,
    });
    const headingSizer = el('span', 'build-sizer', { 'aria-hidden': 'true' });
    headingSizer.textContent = HEADING;
    const headingTyped = el('span', 'build-typed', { 'aria-hidden': 'true' });
    heading.append(headingSizer, headingTyped);

    const copy = el('p', 'telemetry-copy build-line', {
      id: 'telemetry-copy',
      'data-build-id': 'telemetry-copy',
      'aria-label': COPY,
    });
    const copySizer = el('span', 'build-sizer', { 'aria-hidden': 'true' });
    copySizer.textContent = COPY;
    const copyTyped = el('span', 'build-typed', { 'aria-hidden': 'true' });
    copy.append(copySizer, copyTyped);
    intro.append(heading, copy);

    const codePanel = el('div', 'telemetry-code-panel telemetry-reveal', {
      'data-build-id': 'telemetry-code',
    });
    const codeBar = el('div', 'telemetry-code-bar');
    const codeName = el('span', 'telemetry-code-name');
    codeName.textContent = 'anchor.ts';
    const copyButton = el('button', 'telemetry-copy-btn', { type: 'button', 'data-state': 'idle' });
    copyButton.textContent = 'Copy';
    const copyLive = el('span', 'sr-only', { 'aria-live': 'polite' });
    codeBar.append(codeName, copyButton, copyLive);
    const codePre = el('pre', 'telemetry-code-pre');
    const codeHost = el('code', 'telemetry-code-host', { 'data-typed': '' });
    codePre.appendChild(codeHost);
    const codeSr = el('p', 'sr-only');
    codeSr.textContent = SOURCE;
    codePanel.append(codeBar, codePre, codeSr);

    const side = el('div', 'telemetry-side');
    const pipeline = el('div', 'telemetry-pipeline telemetry-reveal', {
      'data-build-id': 'telemetry-pipeline',
    });
    const pipelineTitle = el('p', 'telemetry-panel-title');
    pipelineTitle.textContent = 'Dependency pipeline';
    const track = el('div', 'telemetry-pipeline-track');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 20');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('telemetry-pipeline-svg');

    const connectors: SVGPathElement[] = CONNECTORS.map((d) => {
      const guide = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      guide.setAttribute('d', d);
      guide.classList.add('telemetry-pipe-guide');
      const draw = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      draw.setAttribute('d', d);
      draw.setAttribute('pathLength', '1');
      draw.classList.add('telemetry-pipe-draw');
      svg.append(guide, draw);
      return draw;
    });

    const nodeList = el('ol', 'telemetry-pipeline-nodes');
    const checks: SVGSVGElement[] = [];
    const nodeItems: HTMLElement[] = [];
    for (const node of PIPE_NODES) {
      const item = el('li', 'telemetry-node', {
        'data-build-id': node.id,
        'data-tone': node.tone,
      });
      const check = makeCheck();
      const label = el('span', 'telemetry-node-label');
      label.textContent = node.label;
      item.append(check, label);
      nodeList.appendChild(item);
      checks.push(check);
      nodeItems.push(item);
    }
    track.append(svg, nodeList);
    pipeline.append(pipelineTitle, track);

    const readout = el('div', 'telemetry-readout telemetry-reveal', {
      'data-build-id': 'telemetry-readout',
    });
    const readoutTitle = el('p', 'telemetry-panel-title');
    readoutTitle.textContent = 'Live telemetry';
    const metrics = el('dl', 'telemetry-metrics');

    const viewportValue = el('dd');
    const scrollValue = el('dd');
    const builtValue = el('dd');
    const fpsValue = el('dd');
    const metricRows: Array<[string, HTMLElement]> = [
      ['Viewport', viewportValue],
      ['Scroll', scrollValue],
      ['Built', builtValue],
      ['Frame rate', fpsValue],
    ];
    for (const [labelText, value] of metricRows) {
      const row = el('div', 'telemetry-metric');
      const label = el('dt');
      label.textContent = labelText;
      row.append(label, value);
      metrics.appendChild(row);
    }

    const status = el('p', 'telemetry-status', {
      'data-build-id': 'telemetry-status',
      'data-state': 'checking',
    });
    const statusMark = el('span', 'telemetry-status-mark', { 'aria-hidden': 'true' });
    const statusLabel = el('span', 'telemetry-status-label');
    statusLabel.textContent = 'Checking';
    status.append(statusMark, statusLabel);
    readout.append(readoutTitle, metrics, status);
    side.append(pipeline, readout);
    layout.append(intro, codePanel, side);
    sticky.appendChild(layout);
    section.appendChild(sticky);
    container.appendChild(section);

    const buildTargets = [codePanel, readout, pipeline, heading, copy, ...nodeItems, status];

    let reduced = hooks.getState().reducedMotion;
    let fpsLabel = '';
    let smoothed = 0;
    let steady = 0;
    let samples = 0;
    let lastFrame = performance.now();
    let raf = 0;
    let copyTimer = 0;
    let lastCode = '';
    let lastHeading = '';
    let lastCopy = '';
    let destroyed = false;

    const setFps = (text: string) => {
      if (text === fpsLabel) return;
      fpsLabel = text;
      fpsValue.textContent = text;
    };

    const paintFps = (paused: boolean) => {
      if (reduced) {
        setFps('Reduced');
        return;
      }
      if (samples < 2) return;
      const value = paused ? steady || smoothed : smoothed;
      if (value > 0) setFps(String(Math.round(value)));
    };

    const frame = (now: number) => {
      if (destroyed) return;
      raf = window.requestAnimationFrame(frame);
      const dt = now - lastFrame;
      lastFrame = now;
      if (document.hidden || dt > 250) {
        paintFps(true);
        return;
      }
      const instant = 1000 / dt;
      smoothed = samples === 0 ? instant : smoothed * 0.86 + instant * 0.14;
      samples += 1;
      if (samples > 10) steady = smoothed;
      paintFps(false);
    };
    if (typeof window.requestAnimationFrame === 'function') {
      raf = window.requestAnimationFrame(frame);
    }

    const paintViewport = () => {
      viewportValue.textContent = `${window.innerWidth} × ${window.innerHeight}`;
    };

    const paintState = () => {
      const state = hooks.getState();
      reduced = state.reducedMotion;
      scrollValue.textContent = `${Math.round(state.progress * 100)}%`;
      builtValue.textContent = `${state.builtCount} / ${state.totalBuildCount}`;
      paintFps(document.hidden);
    };

    paintViewport();
    paintState();

    const abort = new AbortController();
    window.addEventListener('resize', paintViewport, { signal: abort.signal });
    const unsubscribe = hooks.onStateChange((state) => {
      reduced = state.reducedMotion;
      scrollValue.textContent = `${Math.round(state.progress * 100)}%`;
      builtValue.textContent = `${state.builtCount} / ${state.totalBuildCount}`;
      paintFps(document.hidden);
    });

    const resetCopyLabel = () => {
      copyButton.dataset.state = 'idle';
      copyButton.textContent = 'Copy';
      copyLive.textContent = '';
    };

    copyButton.addEventListener(
      'click',
      () => {
        window.clearTimeout(copyTimer);
        const finish = (ok: boolean) => {
          if (destroyed) return;
          window.clearTimeout(copyTimer);
          copyButton.dataset.state = ok ? 'copied' : 'idle';
          copyButton.textContent = ok ? 'Copied' : 'Copy';
          copyLive.textContent = ok ? 'Copied anchor.ts' : '';
          if (ok) copyTimer = window.setTimeout(resetCopyLabel, 1400);
        };
        finish(true);
        const clipboard = navigator.clipboard;
        if (clipboard?.writeText) {
          void clipboard.writeText(SOURCE).then(
            () => finish(true),
            () => {
              if (!copyWithFallback(SOURCE)) finish(false);
            },
          );
          return;
        }
        if (!copyWithFallback(SOURCE)) finish(false);
      },
      { signal: abort.signal },
    );

    const render = (progress: number, reducedMotion: boolean) => {
      const p = reducedMotion ? 1 : clamp(progress, 0, 1);
      const frameT = easeOutQuint(remap(0, 0.28, 0, 1, p));
      const typeT = remap(0.25, 0.65, 0, 1, p);
      const copyT = remap(0.55, 0.85, 0, 1, p);
      const lockT = remap(0.8, 1, 0, 1, p);

      const reveal = (node: HTMLElement, amount: number) => {
        node.style.opacity = amount.toFixed(3);
        node.style.transform = `translate3d(0, ${((1 - amount) * 12).toFixed(2)}px, 0)`;
      };
      reveal(codePanel, frameT);
      reveal(readout, frameT);
      reveal(pipeline, Math.max(frameT, easeOutQuint(remap(0.22, 0.48, 0, 1, p))));

      const visibleCode = sliceTextByProgress(SOURCE, typeT);
      if (visibleCode !== lastCode) {
        lastCode = visibleCode;
        renderCode(codeHost, visibleCode, !reducedMotion && visibleCode.length < SOURCE.length);
      }

      connectors.forEach((path, index) => {
        const local = remap(index / connectors.length, (index + 1) / connectors.length, 0, 1, typeT);
        path.style.strokeDasharray = '1';
        path.style.strokeDashoffset = (1 - local).toFixed(4);
      });

      const headingText = sliceTextByProgress(HEADING, remap(0, 0.46, 0, 1, copyT));
      const copyText = sliceTextByProgress(COPY, remap(0.34, 1, 0, 1, copyT));
      if (headingText !== lastHeading) {
        lastHeading = headingText;
        headingTyped.textContent = headingText;
      }
      if (copyText !== lastCopy) {
        lastCopy = copyText;
        copyTyped.textContent = copyText;
      }

      checks.forEach((check, index) => {
        const local = easeOutQuint(remap(index / checks.length, (index + 1) / checks.length, 0, 1, copyT));
        check.style.opacity = local.toFixed(3);
        check.style.transform = `scale(${(0.94 + local * 0.06).toFixed(3)})`;
      });

      const verified = lockT > 0.62;
      status.dataset.state = verified ? 'verified' : 'checking';
      statusLabel.textContent = verified ? 'Verified' : 'Checking';
      status.style.opacity = String(Math.max(0.45, lockT));

      buildTargets.forEach((node, index) => {
        const threshold = index / Math.max(1, buildTargets.length - 1);
        setBuilt(node, lockT >= threshold && lockT > 0);
      });
    };

    render(reduced ? 1 : 0, reduced);

    return {
      sectionId: 'telemetry',
      title: 'Code & verify',
      index: 7,
      trackEl: section,
      tracks,
      onProgress(progress: number, ctx: SectionUpdateContext) {
        reduced = ctx.reducedMotion;
        render(progress, ctx.reducedMotion);
        paintFps(document.hidden);
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        unsubscribe();
        abort.abort();
        window.cancelAnimationFrame(raf);
        window.clearTimeout(copyTimer);
      },
    };
  },
};
