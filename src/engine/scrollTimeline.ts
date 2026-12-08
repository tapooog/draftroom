import type { AgentTrack, SectionChoreography, SectionUpdateContext } from '../types/choreography';
import { clamp, easeOutQuint, inverseLerp, lerp } from './math';

const HERO_INTRO_MS = 1400;
const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End']);

export interface ScrollTimelineUpdateInfo {
  progress: number;
  activeSectionIndex: number;
  activeSectionTitle: string;
  builtCount: number;
  totalBuildCount: number;
  scrollVelocity: number;
}

export interface ScrollTimelineOptions {
  getCursorSpeed: () => number;
  onUpdate?: (info: ScrollTimelineUpdateInfo) => void;
  onFrame?: (trackState: ActiveTrackState, dt: number) => void;
  onAutoScrollChange?: (enabled: boolean) => void;
  reducedMotion?: boolean;
  blueprintMode?: boolean;
}

export interface ActiveTrackState {
  activeSection: SectionChoreography;
  sectionProgress: number;
  tracks: readonly AgentTrack[];
  snap: boolean;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Scroll-scrubbed section timeline.
 * Hero (index 0) plays a 1.4s intro and blends with scroll.
 * Taller sections scrub while pinned; short sections ramp in to center.
 */
export class ScrollTimeline {
  private readonly sections: SectionChoreography[];
  private readonly options: ScrollTimelineOptions;
  private readonly displayed: number[];
  private readonly targetDisplayed: number[];
  private readonly heroSlot: number;

  private reducedMotion: boolean;
  private blueprintMode: boolean;
  private running = false;
  private destroyed = false;
  private bound = false;
  private measuring = false;
  private hasMeasured = false;
  private raf = 0;
  private lastNow = 0;
  private lastScrollY = 0;
  private scrollVelocity = 0;
  private globalProgress = 0;
  private activeIndex = 0;
  private snapUntil = 0;

  private autoScroll = false;
  private autoScrollY = 0;
  private glanceUntil = 0;
  private lastAutoSection = -1;

  private heroIntroStart = 0;
  private heroIntroProgress = 0;
  private heroActive = false;
  private heroShown = 0;
  private heroIgnoreScroll = false;
  private pendingHeroReplay = false;

  constructor(sections: SectionChoreography[], options: ScrollTimelineOptions) {
    if (sections.length === 0) {
      throw new Error('ScrollTimeline requires at least one section');
    }
    this.sections = [...sections].sort((a, b) => a.index - b.index);
    this.options = options;
    this.reducedMotion = options.reducedMotion ?? prefersReducedMotion();
    this.blueprintMode = options.blueprintMode ?? false;
    this.heroSlot = this.sections.findIndex((section) => section.index === 0);
    this.displayed = this.sections.map(() => 0);
    this.targetDisplayed = this.sections.map(() => 0);
    if (this.reducedMotion && this.heroSlot >= 0) {
      this.heroIntroProgress = 1;
      this.heroShown = 1;
      this.displayed[this.heroSlot] = 1;
      this.targetDisplayed[this.heroSlot] = 1;
    }
  }

  start(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.bind();
    this.playHeroIntro();
    this.lastNow = performance.now();
    this.lastScrollY = window.scrollY;
    this.raf = requestAnimationFrame(this.tick);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.running = false;
    this.autoScroll = false;
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.unbind();
    document.documentElement.style.scrollBehavior = '';
    for (const section of this.sections) section.destroy?.();
  }

  playHeroIntro(): void {
    this.heroIntroStart = performance.now();
    if (this.reducedMotion) {
      this.heroIntroProgress = 1;
      this.heroShown = 1;
      this.heroActive = false;
      if (this.heroSlot >= 0) this.displayed[this.heroSlot] = 1;
      return;
    }
    this.heroIntroProgress = 0;
    this.heroActive = true;
  }

  setBlueprintMode(enabled: boolean): void {
    this.blueprintMode = enabled;
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (!reduced) return;
    this.heroIntroProgress = 1;
    this.heroShown = 1;
    this.heroActive = false;
    this.heroIgnoreScroll = false;
    this.pendingHeroReplay = false;
    if (this.heroSlot >= 0) this.displayed[this.heroSlot] = 1;
  }

  setAutoScroll(enabled: boolean): void {
    if (this.autoScroll === enabled) return;
    this.autoScroll = enabled;
    if (enabled) {
      this.autoScrollY = window.scrollY;
      this.glanceUntil = 0;
      this.lastAutoSection = -1;
      document.documentElement.style.scrollBehavior = 'auto';
    } else {
      document.documentElement.style.scrollBehavior = '';
    }
    this.options.onAutoScrollChange?.(enabled);
  }

  scrollToSection(sectionId: string): void {
    const section = this.sections.find((item) => item.sectionId === sectionId);
    if (!section) return;
    if (this.autoScroll) this.setAutoScroll(false);
    this.pendingHeroReplay = false;
    this.heroIgnoreScroll = false;
    const top = window.scrollY + section.trackEl.getBoundingClientRect().top - this.readHeader();
    window.scrollTo({
      top: Math.max(0, top),
      behavior: this.reducedMotion ? 'auto' : 'smooth',
    });
  }

  replayBuild(): void {
    if (this.autoScroll) this.setAutoScroll(false);
    this.pendingHeroReplay = true;
    this.heroIgnoreScroll = true;
    this.heroActive = false;
    this.heroIntroProgress = this.reducedMotion ? 1 : 0;
    this.heroShown = 0;
    if (this.heroSlot >= 0) {
      const heroVal = this.reducedMotion ? 1 : 0;
      this.displayed[this.heroSlot] = heroVal;
      this.targetDisplayed[this.heroSlot] = heroVal;
    }
    window.scrollTo({
      top: 0,
      behavior: this.reducedMotion ? 'auto' : 'smooth',
    });
    if (this.reducedMotion || window.scrollY <= 4) {
      this.pendingHeroReplay = false;
      this.playHeroIntro();
    }
    this.armSnap();
    this.measure(performance.now(), 0);
  }

  forceUpdate(snap = false): void {
    if (snap) this.armSnap();
    const now = performance.now();
    this.updateHeroIntro(now);
    this.measure(now, 0);
  }

  getActiveTrackState(): ActiveTrackState {
    if (!this.hasMeasured) {
      const now = performance.now();
      this.updateHeroIntro(now);
      this.measure(now, 0);
    }
    const section = this.sections[this.activeIndex] ?? this.sections[0];
    return {
      activeSection: section,
      sectionProgress: this.displayed[this.activeIndex] ?? 0,
      tracks: section.tracks,
      snap: this.isSnap(),
    };
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    try {
      this.updateHeroIntro(now);
      if (this.autoScroll) this.stepAutoScroll(now, dt);
      this.measure(now, dt);
      if (this.autoScroll) this.noteCheckpoints(now);
    } finally {
      if (this.running) this.raf = requestAnimationFrame(this.tick);
    }
  };

  private updateHeroIntro(now: number): void {
    if (this.reducedMotion) {
      this.heroIntroProgress = 1;
      this.heroActive = false;
      return;
    }
    if (!this.heroActive) return;
    const t = clamp((now - this.heroIntroStart) / HERO_INTRO_MS, 0, 1);
    this.heroIntroProgress = easeOutQuint(t);
    if (t >= 1) {
      this.heroActive = false;
      this.heroIgnoreScroll = false;
    }
  }

  private measure(now: number, dt: number): void {
    if (this.measuring) return;
    this.measuring = true;
    try {
      if (this.pendingHeroReplay && (this.reducedMotion || window.scrollY <= 4)) {
        this.pendingHeroReplay = false;
        this.playHeroIntro();
        this.updateHeroIntro(now);
      }

      const y = window.scrollY;
      if (!this.hasMeasured) {
        this.scrollVelocity = 0;
      } else if (dt > 0) {
        const instant = clamp((y - this.lastScrollY) / dt, -12000, 12000);
        const blend = 1 - Math.exp(-10 * dt);
        this.scrollVelocity += (instant - this.scrollVelocity) * blend;
      }
      this.lastScrollY = y;

      const scrolling = document.scrollingElement ?? document.documentElement;
      const range = scrolling.scrollHeight - window.innerHeight;
      this.globalProgress = range <= 1 ? 0 : clamp(scrolling.scrollTop / range, 0, 1);

      const viewH = window.innerHeight;
      const header = this.readHeader();
      const rects = this.sections.map((section) => section.trackEl.getBoundingClientRect());

      for (let i = 0; i < this.sections.length; i += 1) {
        const rect = rects[i];
        if (i === this.heroSlot) {
          const target = this.heroTarget(rect, viewH);
          this.targetDisplayed[i] = target;
          this.displayed[i] = this.presentHero(target, dt);
        } else {
          const target = this.progressFor(rect, viewH, header);
          this.targetDisplayed[i] = target;
          if (this.reducedMotion || this.isSnap() || !this.hasMeasured || dt <= 0) {
            this.displayed[i] = target;
          } else {
            const diff = target - this.displayed[i];
            if (Math.abs(diff) < 0.00015) {
              this.displayed[i] = target;
            } else {
              const alpha = 1 - Math.exp(-10.5 * dt);
              this.displayed[i] = clamp(this.displayed[i] + diff * alpha, 0, 1);
            }
          }
        }
      }

      this.activeIndex = this.pickActive(rects, header, viewH);
      this.hasMeasured = true;

      const ctxBase = {
        reducedMotion: this.reducedMotion,
        blueprintMode: this.blueprintMode,
        scrollVelocity: this.scrollVelocity,
        globalProgress: this.globalProgress,
      };
      for (let i = 0; i < this.sections.length; i += 1) {
        const section = this.sections[i];
        const ctx: SectionUpdateContext = { ...ctxBase, sectionEl: section.trackEl };
        try {
          section.onProgress(this.displayed[i], ctx);
        } catch (error) {
          console.error('[ScrollTimeline] section onProgress failed', section.sectionId, error);
        }
      }

      const counts = this.countBuilds();
      const active = this.sections[this.activeIndex];
      this.options.onUpdate?.({
        progress: this.globalProgress,
        activeSectionIndex: active.index,
        activeSectionTitle: active.title,
        builtCount: counts.builtCount,
        totalBuildCount: counts.totalBuildCount,
        scrollVelocity: this.scrollVelocity,
      });

      this.options.onFrame?.(
        {
          activeSection: active,
          sectionProgress: this.displayed[this.activeIndex] ?? 0,
          tracks: active.tracks,
          snap: this.isSnap(),
        },
        dt,
      );
    } finally {
      this.measuring = false;
    }
  }

  private progressFor(rect: DOMRect, viewH: number, header: number): number {
    if (rect.height < 1) return 0;
    if (rect.height <= viewH + 0.5) return shortProgress(rect, viewH);
    return stickyProgress(rect, viewH, header);
  }

  private heroTarget(rect: DOMRect, viewH: number): number {
    if (this.pendingHeroReplay) return 0;
    if (this.reducedMotion) return 1;
    if (this.heroIgnoreScroll) return this.heroIntroProgress;
    return Math.max(this.heroIntroProgress, heroScrollProgress(rect, viewH));
  }

  private armSnap(): void {
    this.snapUntil = performance.now() + 48;
  }

  private isSnap(): boolean {
    return performance.now() <= this.snapUntil;
  }

  private presentHero(target: number, dt: number): number {
    if (this.reducedMotion || this.isSnap() || dt <= 0) {
      this.heroShown = target;
      return clamp(target, 0, 1);
    }
    const gap = target - this.heroShown;
    if (gap > 0.045) {
      const k = 1 - Math.exp(-12 * dt);
      this.heroShown += gap * k;
    } else {
      this.heroShown = target;
    }
    return clamp(this.heroShown, 0, 1);
  }

  private pickActive(rects: DOMRect[], header: number, viewH: number): number {
    const focus = header + Math.max(0, viewH - header) * 0.4;
    let containing = -1;
    let closest = 0;
    let closestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < rects.length; i += 1) {
      const rect = rects[i];
      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - focus);
      if (dist < closestDist) {
        closestDist = dist;
        closest = i;
      }
      if (rect.top <= focus && rect.bottom >= focus) containing = i;
    }
    return containing >= 0 ? containing : closest;
  }

  private countBuilds(): { builtCount: number; totalBuildCount: number } {
    let builtCount = 0;
    let totalBuildCount = 0;
    for (let i = 0; i < this.sections.length; i += 1) {
      const complete = (this.displayed[i] ?? 0) >= 0.999;
      const nodes = this.sections[i].trackEl.querySelectorAll('[data-build-id]');
      nodes.forEach((node) => {
        totalBuildCount += 1;
        if (complete || node.getAttribute('data-built') === 'true') builtCount += 1;
      });
    }
    return { builtCount, totalBuildCount };
  }

  private stepAutoScroll(now: number, dt: number): void {
    if (dt <= 0) return;
    const scrolling = document.scrollingElement ?? document.documentElement;
    const max = Math.max(0, scrolling.scrollHeight - window.innerHeight);
    if (this.autoScrollY >= max - 0.5 || window.scrollY >= max - 0.5) {
      this.setAutoScroll(false);
      return;
    }
    const speed = this.readSpeed();
    if (speed <= 0) return;
    const glanceScale = now < this.glanceUntil ? 0.42 : 1;
    const distance = 140 * speed * glanceScale * dt;
    this.autoScrollY = Math.min(max, this.autoScrollY + distance);
    window.scrollTo({ top: this.autoScrollY, left: 0, behavior: 'instant' });
  }

  private noteCheckpoints(now: number): void {
    const section = this.sections[this.activeIndex];
    if (!section) return;
    if (this.lastAutoSection === -1) {
      this.lastAutoSection = section.index;
      return;
    }
    if (section.index !== this.lastAutoSection) {
      this.lastAutoSection = section.index;
      this.glanceUntil = now + this.pauseMs(450);
    }
  }

  private pauseMs(base: number): number {
    const speed = clamp(Math.max(this.readSpeed(), 0.35), 0.35, 3);
    return clamp(base / speed, 200, 1100);
  }

  private readSpeed(): number {
    const speed = this.options.getCursorSpeed();
    if (!Number.isFinite(speed)) return 1;
    return clamp(speed, 0, 4);
  }

  private readHeader(): number {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--header-height');
    const value = Number.parseFloat(raw);
    if (!Number.isFinite(value) || value < 0) return 52;
    return value;
  }

  private bind(): void {
    if (this.bound) return;
    this.bound = true;
    window.addEventListener('wheel', this.onUserIntent, { capture: true, passive: true });
    window.addEventListener('touchstart', this.onUserIntent, { capture: true, passive: true });
    window.addEventListener('keydown', this.onUserIntent, { capture: true });
  }

  private unbind(): void {
    if (!this.bound) return;
    this.bound = false;
    window.removeEventListener('wheel', this.onUserIntent, { capture: true });
    window.removeEventListener('touchstart', this.onUserIntent, { capture: true });
    window.removeEventListener('keydown', this.onUserIntent, { capture: true });
  }

  private onUserIntent = (event: Event): void => {
    if (event.type === 'keydown') {
      const keyEvent = event as KeyboardEvent;
      if (!SCROLL_KEYS.has(keyEvent.key) || isEditableTarget(keyEvent.target)) return;
    }
    if (this.pendingHeroReplay) {
      this.pendingHeroReplay = false;
      this.heroIgnoreScroll = false;
    }
    if (this.autoScroll) this.setAutoScroll(false);
  };
}

function heroScrollProgress(rect: DOMRect, viewH: number): number {
  if (rect.height < 1) return 0;
  const traveled = Math.max(0, -rect.top);
  const travel = Math.max(rect.height - viewH, viewH * 0.5);
  return clamp(traveled / travel, 0, 1);
}

/** 0 at the bottom edge of the viewport, 1 when the section center hits the viewport center. */
function shortProgress(rect: DOMRect, viewH: number): number {
  const startTop = viewH;
  const endTop = viewH * 0.5 - rect.height * 0.5;
  if (startTop <= endTop) return rect.top <= endTop ? 1 : 0;
  return clamp(inverseLerp(startTop, endTop, rect.top), 0, 1);
}

/**
 * 0–0.12 while the section top approaches the header,
 * 0.12–0.94 across the pinned travel (track height − viewport),
 * then 0.94–1 settle before unpinning.
 */
function stickyProgress(rect: DOMRect, viewH: number, header: number): number {
  const top = rect.top;
  const travel = rect.height - viewH;
  if (travel <= 0) return shortProgress(rect, viewH);
  if (top >= viewH) return 0;
  if (!(header < viewH - 1)) return shortProgress(rect, viewH);
  if (top >= header) {
    return lerp(0, 0.12, clamp(inverseLerp(viewH, header, top), 0, 1));
  }
  const pinEnd = header - travel;
  if (top <= pinEnd) return 1;
  const u = clamp(inverseLerp(header, pinEnd, top), 0, 1);
  if (u < 0.92) return lerp(0.12, 0.94, u / 0.92);
  return lerp(0.94, 1, (u - 0.92) / 0.08);
}
