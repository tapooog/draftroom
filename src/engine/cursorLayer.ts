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
  sampleQuadraticBezier,
  stepSpring,
} from './math';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CORNER = 14;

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
  from: CursorKeyframe;
  to: CursorKeyframe;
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
  whisper: HTMLSpanElement;
  ripple: HTMLSpanElement;
  ring: HTMLSpanElement;
  marquee: HTMLDivElement;
  marqueeFill: HTMLDivElement;
  marqueeReadout: HTMLDivElement;
  corners: HTMLSpanElement[];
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
}

export interface CursorLayerOptions {
  getCursorSpeed: () => number;
  getReducedMotion: () => boolean;
}

function translate3d(x: number, y: number): string {
  return `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
}

function buildIdSelector(id: string): string {
  const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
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
    return { index: 0, t: 0, from: sorted[0], to: sorted[0] };
  }
  const last = sorted.length - 1;
  if (p >= sorted[last].at) {
    return { index: last, t: 1, from: sorted[last], to: sorted[last] };
  }
  for (let i = 0; i < last; i += 1) {
    const from = sorted[i];
    const to = sorted[i + 1];
    if (p >= from.at && p <= to.at) {
      const t = clamp(inverseLerp(from.at, to.at, p), 0, 1);
      return { index: i, t, from, to };
    }
  }
  return { index: last, t: 1, from: sorted[last], to: sorted[last] };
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

/**
 * Fixed overlay of the five Draftroom cursors.
 * Positions move only through translate3d. Springs follow scroll tracks,
 * with a short quadratic arc between distant anchors.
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
      root.append(agent.marquee, agent.root);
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
    const omega = 10.5 * effectiveSpeed;
    const stiffness = omega * omega;
    const damping = 2.04 * omega;

    const { activeSection, sectionProgress, tracks, snap } = trackState;
    const progress = clamp(sectionProgress, 0, 1);
    if (this.lastSectionId !== activeSection.sectionId) {
      this.lastSectionId = activeSection.sectionId;
      for (const agent of this.agents) agent.lastKeyframeIndex = -1;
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
      if (summon) {
        live = { x: summon.x, y: summon.y };
        label = summon.label;
      } else if (span) {
        const from = this.safePoint(this.keyframePoint(activeSection, span.from));
        const to = this.safePoint(this.keyframePoint(activeSection, span.to));
        live = this.safePoint(this.pathPoint(from, to, span.t, reduced, i));
        label = span.from.label;
      } else {
        live = this.dockPoint(i);
      }

      const snapNow = snap || reduced || !agent.placed;
      if (snapNow) {
        agent.x = { value: live.x, velocity: 0 };
        agent.y = { value: live.y, velocity: 0 };
        agent.placed = true;
      } else if (dt > 0) {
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
      agent.root.style.transform = translate3d(agent.x.value, agent.y.value);
      if (agent.whisper.textContent !== label) agent.whisper.textContent = label;

      if (span && !summon) {
        const reached = progress + 1e-4 >= span.from.at;
        if (reached && agent.lastKeyframeIndex !== span.index) {
          this.onEnterKeyframe(agent, span.from, live, reduced || snap);
          agent.lastKeyframeIndex = span.index;
        }
        this.placeMarquee(agent, activeSection, span, reached, dt, reduced || snap);
      } else {
        this.hideMarquee(agent);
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

    const ripple = document.createElement('span');
    ripple.className = 'cursor-ripple';
    const ring = document.createElement('span');
    ring.className = 'cursor-ring';

    const face = document.createElement('div');
    face.className = 'cursor-face';
    const meta = document.createElement('div');
    meta.className = 'cursor-meta';
    const pill = document.createElement('span');
    pill.className = 'cursor-pill';
    const pillLabel = document.createElement('span');
    pillLabel.className = 'cursor-pill-label';
    pillLabel.textContent = profile.name;
    pill.append(pillLabel);
    const whisper = document.createElement('span');
    whisper.className = 'cursor-whisper';
    meta.append(pill, whisper);
    face.append(createPointer(), meta);
    root.append(ripple, ring, face);

    const dock = this.dockPoint(AGENTS.findIndex((item) => item.id === profile.id));
    root.style.transform = translate3d(dock.x, dock.y);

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

    return {
      id: profile.id,
      profile,
      root,
      whisper,
      ripple,
      ring,
      marquee,
      marqueeFill,
      marqueeReadout,
      corners,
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
    };
  }

  private onEnterKeyframe(agent: AgentRuntime, frame: CursorKeyframe, point: Point, quiet: boolean): void {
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
    }
    if (frame.snapAxis) this.flashHairline(frame.snapAxis, point.x, point.y, agent.id);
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

    if (!agent.mqActive || snapNow || dt <= 0) {
      agent.mqLeft = rect.left;
      agent.mqTop = rect.top;
      agent.mqWidth = rect.width;
      agent.mqHeight = rect.height;
      agent.mqActive = true;
    } else {
      const alpha = 1 - Math.exp(-16 * dt);
      agent.mqLeft += (rect.left - agent.mqLeft) * alpha;
      agent.mqTop += (rect.top - agent.mqTop) * alpha;
      agent.mqWidth += (rect.width - agent.mqWidth) * alpha;
      agent.mqHeight += (rect.height - agent.mqHeight) * alpha;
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
    const labelX = clamp(left, 8, Math.max(8, window.innerWidth - 96));
    const labelY = clamp(top - 22, 8, Math.max(8, window.innerHeight - 24));
    agent.marqueeReadout.style.transform = translate3d(labelX, labelY);
  }

  private hideMarquee(agent: AgentRuntime): void {
    agent.mqActive = false;
    if (!agent.marquee.hidden) agent.marquee.hidden = true;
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

  private pathPoint(from: Point, to: Point, t: number, linear: boolean, agentIndex: number): Point {
    const amount = clamp(t, 0, 1);
    if (from.x === to.x && from.y === to.y) return { x: from.x, y: from.y };
    if (linear) {
      return { x: lerp(from.x, to.x, amount), y: lerp(from.y, to.y, amount) };
    }
    const blend = lerp(amount, easeInOutCubic(amount), 0.5);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-3) return { x: to.x, y: to.y };
    const rawW = clamp((dist - 32) / 120, 0, 1);
    const arcW = rawW * rawW * (3 - 2 * rawW);
    const dir = agentIndex % 2 === 0 ? 1 : -1;
    const lift = Math.min(26, dist * 0.09) * arcW * dir;
    const control = {
      x: (from.x + to.x) / 2 + (-dy / dist) * lift,
      y: (from.y + to.y) / 2 + (dx / dist) * lift,
    };
    return sampleQuadraticBezier(from, control, to, blend);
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
