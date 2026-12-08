import {
  AGENTS,
  type AgentId,
  type AgentProfile,
  type AnchorPoint,
  type CursorKeyframe,
} from '../types/choreography';
import type { ActiveTrackState } from './scrollTimeline';
import {
  clamp,
  easeInOutCubic,
  inverseLerp,
  lerp,
  sampleCatmullRom,
  stepSpring,
} from './math';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CORNER = 14;
const HANDLE = 6;

interface SpringAxis {
  value: number;
  velocity: number;
}

interface Point {
  x: number;
  y: number;
}

interface FrameSpan {
  index: number;
  t: number;
  prev: CursorKeyframe;
  from: CursorKeyframe;
  to: CursorKeyframe;
  next: CursorKeyframe;
}

interface Summon {
  x: number;
  y: number;
  label: string;
  until: number;
}

interface AgentRuntime {
  id: AgentId;
  profile: AgentProfile;
  root: HTMLDivElement;
  arrow: SVGSVGElement;
  whisper: HTMLSpanElement;
  ripple: HTMLSpanElement;
  ring: HTMLSpanElement;
  caret: HTMLSpanElement;
  verifyBadge: HTMLSpanElement;
  marquee: HTMLDivElement;
  marqueeFill: HTMLDivElement;
  marqueeReadout: HTMLDivElement;
  corners: HTMLSpanElement[];
  selection: HTMLDivElement;
  selectionFill: HTMLDivElement;
  selectionHandles: HTMLSpanElement[];
  x: SpringAxis;
  y: SpringAxis;
  placed: boolean;
  lastKeyframeIndex: number;
  mqActive: boolean;
  mqLeft: number;
  mqTop: number;
  mqWidth: number;
  mqHeight: number;
  rippleTimer: number;
  highlightTimer: number;
  verifyTimer: number;
}

export interface CursorLayerOptions {
  getCursorSpeed: () => number;
  getReducedMotion: () => boolean;
}

function translate3d(x: number, y: number): string {
  return `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
}

function buildIdSelector(id: string): string {
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(id)
      : id.replace(/"/g, '\\"');
  return `[data-build-id="${escaped}"]`;
}

function pointOnRect(rect: DOMRect, anchor: AnchorPoint, offsetX = 0, offsetY = 0): Point {
  const midX = rect.left + rect.width / 2;
  const midY = rect.top + rect.height / 2;
  switch (anchor) {
    case 'top-left':
      return { x: rect.left + offsetX, y: rect.top + offsetY };
    case 'top-right':
      return { x: rect.right + offsetX, y: rect.top + offsetY };
    case 'bottom-left':
      return { x: rect.left + offsetX, y: rect.bottom + offsetY };
    case 'bottom-right':
      return { x: rect.right + offsetX, y: rect.bottom + offsetY };
    case 'left-mid':
      return { x: rect.left + offsetX, y: midY + offsetY };
    case 'right-mid':
      return { x: rect.right + offsetX, y: midY + offsetY };
    case 'top-mid':
      return { x: midX + offsetX, y: rect.top + offsetY };
    case 'bottom-mid':
      return { x: midX + offsetX, y: rect.bottom + offsetY };
    case 'center':
    default:
      return { x: midX + offsetX, y: midY + offsetY };
  }
}

function frameSpan(progress: number, frames: readonly CursorKeyframe[]): FrameSpan | null {
  if (frames.length === 0) return null;
  const sorted = frames.length > 1 ? [...frames].sort((a, b) => a.at - b.at) : frames;
  const p = clamp(progress, 0, 1);
  if (sorted.length === 1 || p <= sorted[0].at) {
    const f = sorted[0];
    const next = sorted[Math.min(sorted.length - 1, 1)];
    return { index: 0, t: 0, prev: f, from: f, to: f, next };
  }
  const last = sorted.length - 1;
  if (p >= sorted[last].at) {
    const prev = sorted[Math.max(0, last - 1)];
    const f = sorted[last];
    return { index: last, t: 1, prev, from: f, to: f, next: f };
  }
  for (let i = 0; i < last; i += 1) {
    const from = sorted[i];
    const to = sorted[i + 1];
    if (p >= from.at && p <= to.at) {
      const t = clamp(inverseLerp(from.at, to.at, p), 0, 1);
      return {
        index: i,
        t,
        prev: sorted[Math.max(0, i - 1)],
        from,
        to,
        next: sorted[Math.min(last, i + 2)],
      };
    }
  }
  const f = sorted[last];
  return { index: last, t: 1, prev: sorted[Math.max(0, last - 1)], from: f, to: f, next: f };
}

function createPointer(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '-1.4 -1.4 16 20');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('cursor-arrow');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    'M0.15 0.15 L0.15 14.5 L4.35 11.05 L7.25 17.35 L9.45 16.25 L6.55 9.95 L11.85 9.55 Z',
  );
  svg.append(path);
  return svg;
}

function createVerifyCheckSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M2.5 7.2 L5.6 10.2 L11.5 3.8');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

function findLastTextNode(root: HTMLElement): Text | null {
  const preferred = root.querySelector<HTMLElement>('.build-typed, [data-typed], .typed-text');
  const searchRoot = preferred ?? root;
  const walker = document.createTreeWalker(searchRoot, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.textContent || node.textContent.length === 0) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (parent && parent.closest('.build-sizer, .typed-caret, .sr-only')) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let last: Text | null = null;
  let current = walker.nextNode();
  while (current) {
    last = current as Text;
    current = walker.nextNode();
  }
  return last;
}

/**
 * Fixed overlay of the five Draftroom cursors.
 * Positions move only through translate3d along smooth Catmull-Rom splines
 * filtered by critically-damped springs, with live marquees, selection handles,
 * typing carets, and verification badges.
 */
export class CursorLayer {
  private readonly mountParent: HTMLElement;
  private readonly options: CursorLayerOptions;
  private readonly summons = new Map<AgentId, Summon>();
  private readonly agents: AgentRuntime[] = [];
  private readonly agentById = new Map<AgentId, AgentRuntime>();

  private root: HTMLDivElement | null = null;
  private lineH: HTMLDivElement | null = null;
  private lineV: HTMLDivElement | null = null;
  private lastSectionId = '';
  private prevSectionTop: number | null = null;
  private hairTimer = 0;
  private pendingHighlight: AgentId | null = null;
  private destroyed = false;

  constructor(mountParent: HTMLElement, options: CursorLayerOptions) {
    this.mountParent = mountParent;
    this.options = options;
  }

  mount(): void {
    if (this.root || this.destroyed) return;
    const root = document.createElement('div');
    root.className = 'cursor-layer';
    root.setAttribute('aria-hidden', 'true');

    const lineH = document.createElement('div');
    lineH.className = 'cursor-hairline cursor-hairline-x';
    const lineV = document.createElement('div');
    lineV.className = 'cursor-hairline cursor-hairline-y';
    root.append(lineH, lineV);

    for (const profile of AGENTS) {
      const agent = this.buildAgent(profile);
      this.agents.push(agent);
      this.agentById.set(profile.id, agent);
      root.append(
        agent.selection,
        agent.marquee,
        agent.caret,
        agent.verifyBadge,
        agent.root,
      );
    }

    this.root = root;
    this.lineH = lineH;
    this.lineV = lineV;
    this.syncMotionClass();
    this.mountParent.append(root);

    if (this.pendingHighlight) {
      const id = this.pendingHighlight;
      this.pendingHighlight = null;
      this.highlightAgent(id);
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.hairTimer) window.clearTimeout(this.hairTimer);
    for (const agent of this.agents) {
      if (agent.rippleTimer) window.clearTimeout(agent.rippleTimer);
      if (agent.highlightTimer) window.clearTimeout(agent.highlightTimer);
      if (agent.verifyTimer) window.clearTimeout(agent.verifyTimer);
    }
    this.root?.remove();
    this.root = null;
    this.lineH = null;
    this.lineV = null;
    this.agents.length = 0;
    this.agentById.clear();
    this.summons.clear();
  }

  update(trackState: ActiveTrackState, dtSeconds: number): void {
    if (this.destroyed) return;
    if (!this.root) this.mount();
    if (!this.root) return;

    const reduced = this.options.getReducedMotion();
    this.syncMotionClass();
    const dt = Number.isFinite(dtSeconds) && dtSeconds > 0 ? Math.min(dtSeconds, 0.05) : 0;
    const effectiveSpeed = clamp(this.readSpeed(), 0.45, 2.2);
    const omega = 13.5 * effectiveSpeed;
    const stiffness = omega * omega;
    const damping = 2.08 * omega;

    const { activeSection, sectionProgress, tracks, snap } = trackState;
    const progress = clamp(sectionProgress, 0, 1);

    const sectionTop = activeSection.trackEl.getBoundingClientRect().top;
    let scrollShiftY = 0;
    if (this.lastSectionId !== activeSection.sectionId) {
      this.lastSectionId = activeSection.sectionId;
      this.prevSectionTop = sectionTop;
      for (const agent of this.agents) agent.lastKeyframeIndex = -1;
    } else if (this.prevSectionTop !== null) {
      scrollShiftY = sectionTop - this.prevSectionTop;
      this.prevSectionTop = sectionTop;
    } else {
      this.prevSectionTop = sectionTop;
    }

    const now = performance.now();
    for (const [id, summon] of this.summons) {
      if (now >= summon.until) this.summons.delete(id);
    }

    for (let i = 0; i < this.agents.length; i += 1) {
      const agent = this.agents[i];
      const summon = this.summons.get(agent.id);
      const track = tracks.find((item) => item.agentId === agent.id);
      const span = summon || !track ? null : frameSpan(progress, track.keyframes);

      let live: Point;
      let label = '';
      let action = 'idle';
      let typingCaret: { x: number; y: number; h: number } | null = null;

      if (summon) {
        live = { x: summon.x, y: summon.y };
        label = summon.label;
        action = 'polish';
      } else if (span) {
        action = span.from.action;
        label = span.from.label;
        if (action === 'type') {
          const typed = this.typingPoint(activeSection.trackEl, span.from, span.t);
          if (typed) {
            live = this.safePoint({ x: typed.cursorX, y: typed.cursorY });
            typingCaret = { x: typed.caretX, y: typed.caretY, h: typed.caretH };
          } else {
            const fromPt = this.safePoint(this.keyframePoint(activeSection, span.from));
            const toPt = this.safePoint(this.keyframePoint(activeSection, span.to));
            live = this.safePoint(this.flightPoint(fromPt, fromPt, toPt, toPt, span.t, reduced, 'move'));
          }
        } else {
          const prevPt = this.safePoint(this.keyframePoint(activeSection, span.prev));
          const fromPt = this.safePoint(this.keyframePoint(activeSection, span.from));
          const toPt = this.safePoint(this.keyframePoint(activeSection, span.to));
          const nextPt = this.safePoint(this.keyframePoint(activeSection, span.next));
          live = this.safePoint(
            this.flightPoint(prevPt, fromPt, toPt, nextPt, span.t, reduced, span.from.action),
          );
        }
      } else {
        live = this.dockPoint(i);
      }

      const snapNow = snap || reduced || !agent.placed;
      if (snapNow) {
        agent.x = { value: live.x, velocity: 0 };
        agent.y = { value: live.y, velocity: 0 };
        agent.placed = true;
      } else if (dt > 0) {
        if (!summon && Math.abs(scrollShiftY) > 0.001 && Math.abs(scrollShiftY) < 400) {
          agent.y = { value: agent.y.value + scrollShiftY, velocity: agent.y.velocity };
        }
        agent.x = stepSpring(agent.x, live.x, stiffness, damping, dt);
        agent.y = stepSpring(agent.y, live.y, stiffness, damping, dt);
        if (
          Math.hypot(live.x - agent.x.value, live.y - agent.y.value) < 0.15 &&
          Math.hypot(agent.x.velocity, agent.y.velocity) < 1.5
        ) {
          agent.x = { value: live.x, velocity: 0 };
          agent.y = { value: live.y, velocity: 0 };
        }
      }

      agent.root.classList.add('is-placed');
      agent.root.dataset.action = action;
      agent.root.style.transform = translate3d(agent.x.value, agent.y.value);

      const lean = reduced ? 0 : clamp(agent.x.velocity * 0.008, -8, 8);
      agent.arrow.style.transform = `rotate(${lean.toFixed(2)}deg)`;

      if (agent.whisper.textContent !== label) agent.whisper.textContent = label;

      if (typingCaret && !reduced) {
        agent.caret.hidden = false;
        agent.caret.style.transform = `${translate3d(typingCaret.x, typingCaret.y)} scaleY(${(typingCaret.h / 18).toFixed(3)})`;
      } else {
        agent.caret.hidden = true;
      }

      if (span && !summon) {
        const reached = progress + 1e-4 >= span.from.at;
        if (reached && agent.lastKeyframeIndex !== span.index) {
          this.onEnterKeyframe(agent, activeSection.trackEl, span.from, live, reduced || snap);
          agent.lastKeyframeIndex = span.index;
        }
        this.placeMarquee(agent, activeSection, span, reached, dt, reduced || snap);
        this.placeSelection(agent, activeSection, span, reached, reduced || snap);
      } else {
        this.hideMarquee(agent);
        this.hideSelection(agent);
      }
    }
  }

  summonAgent(
    agentId: AgentId,
    clientX: number,
    clientY: number,
    label: string,
    durationMs = 2000,
  ): void {
    if (this.destroyed) return;
    const duration = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 2000;
    const point = this.safePoint({ x: clientX, y: clientY });
    this.summons.set(agentId, {
      x: point.x,
      y: point.y,
      label,
      until: performance.now() + duration,
    });
  }

  highlightAgent(agentId: AgentId): void {
    if (this.destroyed) return;
    const agent = this.agentById.get(agentId);
    if (!agent || !this.root) {
      this.pendingHighlight = agentId;
      return;
    }
    this.syncMotionClass();
    if (agent.highlightTimer) window.clearTimeout(agent.highlightTimer);
    agent.root.classList.add('is-hot');
    if (typeof agent.ring.animate === 'function' && !this.options.getReducedMotion()) {
      for (const anim of agent.ring.getAnimations?.() ?? []) anim.cancel();
      agent.ring.animate(
        [
          { opacity: 0.9, transform: 'translate3d(-14px, -14px, 0) scale(0.94)' },
          { opacity: 0, transform: 'translate3d(-14px, -14px, 0) scale(1.25)' },
        ],
        { duration: 720, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'none' },
      );
    }
    agent.highlightTimer = window.setTimeout(() => {
      agent.root.classList.remove('is-hot');
      agent.highlightTimer = 0;
    }, 760);
  }

  private buildAgent(profile: AgentProfile): AgentRuntime {
    const root = document.createElement('div');
    root.className = 'agent-cursor';
    root.dataset.agent = profile.id;
    root.dataset.action = 'idle';

    const ripple = document.createElement('span');
    ripple.className = 'cursor-ripple';
    const ring = document.createElement('span');
    ring.className = 'cursor-ring';

    const face = document.createElement('div');
    face.className = 'cursor-face';
    const arrow = createPointer();
    const meta = document.createElement('div');
    meta.className = 'cursor-meta';
    const pill = document.createElement('span');
    pill.className = 'cursor-pill';
    const modeDot = document.createElement('span');
    modeDot.className = 'cursor-mode-dot';
    const pillLabel = document.createElement('span');
    pillLabel.className = 'cursor-pill-label';
    pillLabel.textContent = profile.name;
    pill.append(modeDot, pillLabel);
    const whisper = document.createElement('span');
    whisper.className = 'cursor-whisper';
    meta.append(pill, whisper);
    face.append(arrow, meta);
    root.append(ripple, ring, face);

    const dock = this.dockPoint(AGENTS.findIndex((item) => item.id === profile.id));
    root.style.transform = translate3d(dock.x, dock.y);

    const caret = document.createElement('span');
    caret.className = 'cursor-caret';
    caret.dataset.agent = profile.id;
    caret.hidden = true;

    const verifyBadge = document.createElement('span');
    verifyBadge.className = 'cursor-verify-badge';
    verifyBadge.dataset.agent = profile.id;
    verifyBadge.hidden = true;
    verifyBadge.append(createVerifyCheckSvg());

    const marquee = document.createElement('div');
    marquee.className = 'cursor-marquee';
    marquee.dataset.agent = profile.id;
    marquee.hidden = true;
    const marqueeFill = document.createElement('div');
    marqueeFill.className = 'cursor-marquee-fill';
    const corners = ['tl', 'tr', 'bl', 'br'].map((corner) => {
      const node = document.createElement('span');
      node.className = `mq-corner mq-${corner}`;
      return node;
    });
    const marqueeReadout = document.createElement('div');
    marqueeReadout.className = 'cursor-marquee-readout';
    marquee.append(marqueeFill, ...corners, marqueeReadout);

    const selection = document.createElement('div');
    selection.className = 'cursor-selection';
    selection.dataset.agent = profile.id;
    selection.hidden = true;
    const selectionFill = document.createElement('div');
    selectionFill.className = 'cursor-selection-fill';
    const selectionHandles = ['tl', 'tr', 'bl', 'br'].map((pos) => {
      const h = document.createElement('span');
      h.className = `sel-handle sel-${pos}`;
      return h;
    });
    selection.append(selectionFill, ...selectionHandles);

    return {
      id: profile.id,
      profile,
      root,
      arrow,
      whisper,
      ripple,
      ring,
      caret,
      verifyBadge,
      marquee,
      marqueeFill,
      marqueeReadout,
      corners,
      selection,
      selectionFill,
      selectionHandles,
      x: { value: dock.x, velocity: 0 },
      y: { value: dock.y, velocity: 0 },
      placed: false,
      lastKeyframeIndex: -1,
      mqActive: false,
      mqLeft: 0,
      mqTop: 0,
      mqWidth: 0,
      mqHeight: 0,
      rippleTimer: 0,
      highlightTimer: 0,
      verifyTimer: 0,
    };
  }

  private onEnterKeyframe(
    agent: AgentRuntime,
    trackEl: HTMLElement,
    frame: CursorKeyframe,
    point: Point,
    quiet: boolean,
  ): void {
    if (quiet) return;
    if (frame.action === 'click') {
      if (agent.rippleTimer) window.clearTimeout(agent.rippleTimer);
      if (typeof agent.ripple.animate === 'function') {
        for (const anim of agent.ripple.getAnimations?.() ?? []) anim.cancel();
        agent.ripple.animate(
          [
            { opacity: 0.42, transform: 'translate3d(-9px, -9px, 0) scale(0.94)' },
            { opacity: 0, transform: 'translate3d(-9px, -9px, 0) scale(1.25)' },
          ],
          { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'none' },
        );
      } else {
        agent.ripple.classList.add('is-on');
        agent.rippleTimer = window.setTimeout(() => {
          agent.ripple.classList.remove('is-on');
          agent.rippleTimer = 0;
        }, 540);
      }
      if (typeof agent.arrow.animate === 'function') {
        agent.arrow.animate(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(0.86)', offset: 0.35 },
            { transform: 'scale(1)' },
          ],
          { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        );
      }
    } else if (frame.action === 'verify') {
      this.flashVerifyBadge(agent, trackEl, frame.targetId);
    } else if (frame.action === 'polish') {
      const targetEl = this.resolveBuildElement(trackEl, frame.targetId);
      if (targetEl && typeof targetEl.animate === 'function') {
        targetEl.animate(
          [{ opacity: 0.88 }, { opacity: 1 }],
          { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        );
      }
    }
    if (frame.snapAxis) this.flashHairline(frame.snapAxis, point.x, point.y, agent.id);
  }

  private flashVerifyBadge(agent: AgentRuntime, trackEl: HTMLElement, targetId: string): void {
    const targetEl = this.resolveBuildElement(trackEl, targetId);
    if (!targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const bx = clamp(rect.right - 10, 8, Math.max(8, window.innerWidth - 28));
    const by = clamp(rect.top - 10, 8, Math.max(8, window.innerHeight - 28));
    agent.verifyBadge.hidden = false;
    agent.verifyBadge.style.transform = translate3d(bx, by);
    if (agent.verifyTimer) window.clearTimeout(agent.verifyTimer);
    if (typeof agent.verifyBadge.animate === 'function') {
      for (const anim of agent.verifyBadge.getAnimations?.() ?? []) anim.cancel();
      agent.verifyBadge.animate(
        [
          { opacity: 0, transform: `${translate3d(bx, by)} scale(0.9)` },
          { opacity: 1, transform: `${translate3d(bx, by)} scale(1)`, offset: 0.25 },
          { opacity: 1, transform: `${translate3d(bx, by)} scale(1)`, offset: 0.72 },
          { opacity: 0, transform: `${translate3d(bx, by)} scale(0.94)` },
        ],
        { duration: 780, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'none' },
      );
    }
    agent.verifyTimer = window.setTimeout(() => {
      agent.verifyBadge.hidden = true;
      agent.verifyTimer = 0;
    }, 800);
  }

  private flashHairline(axis: 'x' | 'y' | 'both', x: number, y: number, agentId: AgentId): void {
    const lineH = this.lineH;
    const lineV = this.lineV;
    if (!lineH || !lineV || this.options.getReducedMotion()) return;
    lineH.dataset.agent = agentId;
    lineV.dataset.agent = agentId;
    lineH.style.transform = translate3d(0, y);
    lineV.style.transform = translate3d(x, 0);
    const showH = axis === 'y' || axis === 'both';
    const showV = axis === 'x' || axis === 'both';
    const pulseLine = (el: HTMLDivElement) => {
      if (typeof el.animate === 'function') {
        for (const anim of el.getAnimations?.() ?? []) anim.cancel();
        el.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.16 }, { opacity: 0 }], {
          duration: 460,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          fill: 'none',
        });
      } else {
        el.classList.add('is-on');
      }
    };
    if (showH) pulseLine(lineH);
    if (showV) pulseLine(lineV);
    if (this.hairTimer) window.clearTimeout(this.hairTimer);
    this.hairTimer = window.setTimeout(() => {
      lineH.classList.remove('is-on');
      lineV.classList.remove('is-on');
      this.hairTimer = 0;
    }, 480);
  }

  private placeMarquee(
    agent: AgentRuntime,
    section: ActiveTrackState['activeSection'],
    span: FrameSpan,
    reached: boolean,
    dt: number,
    snapNow: boolean,
  ): void {
    const frame = span.from;
    const targetId = frame.marqueeTargetId;
    if (!reached || frame.action !== 'drag' || !targetId) {
      this.hideMarquee(agent);
      return;
    }
    const el = this.resolveBuildElement(section.trackEl, targetId);
    if (!el) {
      this.hideMarquee(agent);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      this.hideMarquee(agent);
      return;
    }

    const diagonalDrag =
      !snapNow &&
      span.from.targetId === targetId &&
      span.to.targetId === targetId &&
      span.from.anchor === 'top-left' &&
      span.to.anchor === 'bottom-right';

    let targetW = rect.width;
    let targetH = rect.height;
    if (diagonalDrag) {
      targetW = clamp(agent.x.value - rect.left, 14, rect.width);
      targetH = clamp(agent.y.value - rect.top, 14, rect.height);
    }

    if (!agent.mqActive || snapNow || dt <= 0 || diagonalDrag) {
      agent.mqLeft = rect.left;
      agent.mqTop = rect.top;
      agent.mqWidth = targetW;
      agent.mqHeight = targetH;
      agent.mqActive = true;
    } else {
      const alpha = 1 - Math.exp(-16 * dt);
      agent.mqLeft += (rect.left - agent.mqLeft) * alpha;
      agent.mqTop += (rect.top - agent.mqTop) * alpha;
      agent.mqWidth += (targetW - agent.mqWidth) * alpha;
      agent.mqHeight += (targetH - agent.mqHeight) * alpha;
    }

    const left = agent.mqLeft;
    const top = agent.mqTop;
    const w = agent.mqWidth;
    const h = agent.mqHeight;

    agent.marquee.hidden = false;
    agent.marquee.dataset.agent = agent.id;
    agent.marqueeFill.style.transform = `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0) scale(${(w / 100).toFixed(4)}, ${(h / 100).toFixed(4)})`;
    const [tl, tr, bl, br] = agent.corners;
    tl.style.transform = translate3d(left, top);
    tr.style.transform = translate3d(left + w - CORNER, top);
    bl.style.transform = translate3d(left, top + h - CORNER);
    br.style.transform = translate3d(left + w - CORNER, top + h - CORNER);
    const label = `${Math.round(w)} × ${Math.round(h)}`;
    if (agent.marqueeReadout.textContent !== label) agent.marqueeReadout.textContent = label;
    const labelX = clamp(diagonalDrag ? left + w + 8 : left, 8, Math.max(8, window.innerWidth - 96));
    const labelY = clamp(diagonalDrag ? top + h - 22 : top - 22, 8, Math.max(8, window.innerHeight - 24));
    agent.marqueeReadout.style.transform = translate3d(labelX, labelY);
  }

  private hideMarquee(agent: AgentRuntime): void {
    agent.mqActive = false;
    if (!agent.marquee.hidden) agent.marquee.hidden = true;
  }

  private placeSelection(
    agent: AgentRuntime,
    section: ActiveTrackState['activeSection'],
    span: FrameSpan,
    reached: boolean,
    quiet: boolean,
  ): void {
    const action = span.from.action;
    const activeAction = action === 'type' || action === 'click' || action === 'polish' || action === 'verify';
    if (quiet || !reached || !activeAction) {
      this.hideSelection(agent);
      return;
    }
    const el = this.resolveBuildElement(section.trackEl, span.from.targetId);
    if (!el) {
      this.hideSelection(agent);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) {
      this.hideSelection(agent);
      return;
    }
    const pad = 3;
    const left = rect.left - pad;
    const top = rect.top - pad;
    const w = rect.width + pad * 2;
    const h = rect.height + pad * 2;

    agent.selection.hidden = false;
    agent.selection.dataset.agent = agent.id;
    agent.selectionFill.style.transform = `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0) scale(${(w / 100).toFixed(4)}, ${(h / 100).toFixed(4)})`;
    const half = HANDLE / 2;
    const [tl, tr, bl, br] = agent.selectionHandles;
    tl.style.transform = translate3d(left - half, top - half);
    tr.style.transform = translate3d(left + w - half, top - half);
    bl.style.transform = translate3d(left - half, top + h - half);
    br.style.transform = translate3d(left + w - half, top + h - half);
  }

  private hideSelection(agent: AgentRuntime): void {
    if (!agent.selection.hidden) agent.selection.hidden = true;
  }

  private typingPoint(
    trackEl: HTMLElement,
    frame: CursorKeyframe,
    t: number,
  ): { cursorX: number; cursorY: number; caretX: number; caretY: number; caretH: number } | null {
    const el = this.resolveBuildElement(trackEl, frame.targetId);
    if (!el) return null;
    const elRect = el.getBoundingClientRect();
    const textNode = findLastTextNode(el);
    if (textNode && textNode.textContent && typeof document.createRange === 'function') {
      const len = textNode.textContent.length;
      if (len > 0) {
        const range = document.createRange();
        range.setStart(textNode, len - 1);
        range.setEnd(textNode, len);
        const charRect = range.getBoundingClientRect();
        if (charRect.height > 0) {
          return {
            caretX: charRect.right + 1,
            caretY: charRect.top,
            caretH: clamp(charRect.height, 14, 42),
            cursorX: charRect.right + 5,
            cursorY: charRect.top + charRect.height * 0.55,
          };
        }
      }
    }
    if (elRect.width < 1 && elRect.height < 1) return null;
    const x = lerp(elRect.left + 8, Math.max(elRect.left + 12, elRect.right - 12), clamp(t, 0, 1));
    const h = clamp(elRect.height * 0.65, 14, 28);
    const y = elRect.top + (elRect.height - h) * 0.5;
    return {
      caretX: x,
      caretY: y,
      caretH: h,
      cursorX: x + 5,
      cursorY: y + h * 0.55,
    };
  }

  private keyframePoint(section: ActiveTrackState['activeSection'], frame: CursorKeyframe): Point {
    const el = this.resolveBuildElement(section.trackEl, frame.targetId);
    if (el) {
      const rect = el.getBoundingClientRect();
      const laidOut = rect.width > 0 || rect.height > 0 || rect.left !== 0 || rect.top !== 0;
      if (laidOut) return pointOnRect(rect, frame.anchor, frame.offsetX ?? 0, frame.offsetY ?? 0);
    }
    return this.fallbackPoint(section.trackEl);
  }

  private resolveBuildElement(trackEl: HTMLElement, id: string): HTMLElement | null {
    const selector = buildIdSelector(id);
    const local = trackEl.querySelector(selector);
    if (local instanceof HTMLElement) return local;
    const global = document.querySelector(selector);
    return global instanceof HTMLElement ? global : null;
  }

  private flightPoint(
    prev: Point,
    from: Point,
    to: Point,
    next: Point,
    t: number,
    linear: boolean,
    action: string,
  ): Point {
    const amount = clamp(t, 0, 1);
    if (from.x === to.x && from.y === to.y) return { x: from.x, y: from.y };
    if (linear) {
      return { x: lerp(from.x, to.x, amount), y: lerp(from.y, to.y, amount) };
    }
    if (action === 'drag') {
      const eased = easeInOutCubic(amount);
      return { x: lerp(from.x, to.x, eased), y: lerp(from.y, to.y, eased) };
    }
    return sampleCatmullRom(prev, from, to, next, amount);
  }

  private fallbackPoint(trackEl: HTMLElement): Point {
    const rect = trackEl.getBoundingClientRect();
    if (rect.width < 1 && rect.height < 1) return this.viewportCenter();
    const point = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return this.viewportCenter();
    if (Math.abs(point.x) < 0.5 && Math.abs(point.y) < 0.5) return this.viewportCenter();
    return point;
  }

  private dockPoint(agentIndex: number): Point {
    const index = agentIndex < 0 ? 0 : agentIndex;
    const narrow = window.innerWidth < 640;
    return this.safePoint({
      x: window.innerWidth - (narrow ? 120 : 168),
      y: 72 + index * (narrow ? 36 : 44),
    });
  }

  private safePoint(point: Point): Point {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return this.clampCursor(this.viewportCenter());
    }
    return this.clampCursor(point);
  }

  private viewportCenter(): Point {
    const x = window.innerWidth * 0.5;
    const y = window.innerHeight * 0.5;
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) return { x: 24, y: 24 };
    return { x, y };
  }

  private clampCursor(point: Point): Point {
    const narrow = window.innerWidth < 640;
    const margin = 8;
    const maxX = Math.max(margin, window.innerWidth - (narrow ? 108 : 156));
    const maxY = Math.max(margin, window.innerHeight - (narrow ? 44 : 52));
    return {
      x: clamp(point.x, margin, maxX),
      y: clamp(point.y, margin, maxY),
    };
  }

  private readSpeed(): number {
    const speed = this.options.getCursorSpeed();
    if (!Number.isFinite(speed)) return 1;
    return clamp(speed, 0.15, 4);
  }

  private syncMotionClass(): void {
    this.root?.classList.toggle('is-reduced', this.options.getReducedMotion());
  }
}
