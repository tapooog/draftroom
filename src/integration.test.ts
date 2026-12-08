// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChapterRail } from './components/ChapterRail';
import { TopBar } from './components/TopBar';
import { CursorLayer } from './engine/cursorLayer';
import { ScrollTimeline } from './engine/scrollTimeline';
import { bootstrapApp } from './main';
import { componentsSection } from './sections/componentsSection';
import { datavizSection } from './sections/datavizSection';
import { finaleSection } from './sections/finaleSection';
import { gridSection } from './sections/gridSection';
import { heroSection } from './sections/heroSection';
import { motionSection } from './sections/motionSection';
import { telemetrySection } from './sections/telemetrySection';
import { tokensSection } from './sections/tokensSection';
import { workbenchSection } from './sections/workbenchSection';
import type {
  AgentId,
  AppHooks,
  AppState,
  SectionChoreography,
  SectionModule,
  ThemeName,
} from './types/choreography';

const MODULES: readonly SectionModule[] = [
  heroSection,
  gridSection,
  tokensSection,
  componentsSection,
  datavizSection,
  workbenchSection,
  motionSection,
  telemetrySection,
  finaleSection,
];

function ensureJsdomEnvironment(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });

  if (typeof globalThis.ResizeObserver === 'undefined') {
    class MockResizeObserver {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
  }

  window.scrollTo = (() => undefined) as unknown as typeof window.scrollTo;
  window.scrollBy = (() => undefined) as unknown as typeof window.scrollBy;
}

function createMockHooks(initial: Partial<AppState> = {}) {
  let state: AppState = {
    progress: 0,
    activeSectionIndex: 0,
    activeSectionTitle: 'Blank canvas',
    autoScroll: false,
    blueprintMode: false,
    theme: 'paper',
    cursorSpeed: 1,
    reducedMotion: false,
    builtCount: 0,
    totalBuildCount: 48,
    ...initial,
  };

  const listeners = new Set<(next: AppState) => void>();
  const emit = () => {
    const snap = { ...state };
    listeners.forEach((fn) => fn(snap));
  };

  const hooks: AppHooks = {
    getState: () => ({ ...state }),
    setTheme: vi.fn((theme: ThemeName) => {
      state = { ...state, theme };
      emit();
    }),
    setAutoScroll: vi.fn((autoScroll: boolean) => {
      state = { ...state, autoScroll };
      emit();
    }),
    setBlueprintMode: vi.fn((blueprintMode: boolean) => {
      state = { ...state, blueprintMode };
      emit();
    }),
    setCursorSpeed: vi.fn((cursorSpeed: number) => {
      state = { ...state, cursorSpeed };
      emit();
    }),
    replayBuild: vi.fn(),
    scrollToSection: vi.fn(),
    focusAgent: vi.fn(),
    summonAgentToPoint: vi.fn(),
    onStateChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  return {
    hooks,
    pushState(patch: Partial<AppState>) {
      state = { ...state, ...patch };
      emit();
    },
  };
}

describe('Draftroom sections and integration', () => {
  beforeAll(() => {
    ensureJsdomEnvironment();
  });

  beforeEach(() => {
    ensureJsdomEnvironment();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-blueprint');
    document.documentElement.classList.remove('js-choreography');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('mounts all 9 sections with sequential indices and valid data-build-id cursor anchors', () => {
    const main = document.createElement('main');
    document.body.appendChild(main);
    const { hooks } = createMockHooks();

    const mounted: SectionChoreography[] = MODULES.map((mod) => mod.mount(main, hooks));
    expect(mounted.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);

    for (const section of mounted) {
      expect(section.tracks.length).toBeGreaterThanOrEqual(5);
      for (const track of section.tracks) {
        expect(track.keyframes.length).toBeGreaterThan(0);
        for (const kf of track.keyframes) {
          const targetEl = section.trackEl.querySelector(`[data-build-id="${kf.targetId}"]`);
          expect(
            targetEl,
            `${section.sectionId} (${track.agentId}) missing targetId "${kf.targetId}"`,
          ).not.toBeNull();
          if (kf.marqueeTargetId) {
            const mqEl = section.trackEl.querySelector(`[data-build-id="${kf.marqueeTargetId}"]`);
            expect(
              mqEl,
              `${section.sectionId} (${track.agentId}) missing marqueeTargetId "${kf.marqueeTargetId}"`,
            ).not.toBeNull();
          }
        }
      }
    }

    for (const section of mounted) {
      section.destroy?.();
    }
  });

  it('scrubs onProgress(0..1) cleanly across all 9 sections under normal and reduced motion', () => {
    const main = document.createElement('main');
    document.body.appendChild(main);
    const { hooks } = createMockHooks();
    const mounted = MODULES.map((mod) => mod.mount(main, hooks));

    for (const section of mounted) {
      for (const reducedMotion of [false, true]) {
        for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
          expect(() =>
            section.onProgress(progress, {
              sectionEl: section.trackEl,
              reducedMotion,
              blueprintMode: progress === 0.5,
              scrollVelocity: 120,
              globalProgress: progress,
            }),
          ).not.toThrow();
        }
      }
    }

    for (const section of mounted) {
      expect(() => section.destroy?.()).not.toThrow();
    }
  });

  it('wires interactive controls across existing and new AI-built sections and ChapterRail', () => {
    vi.useFakeTimers();
    const header = document.createElement('header');
    const main = document.createElement('main');
    document.body.append(header, main);
    const { hooks, pushState } = createMockHooks();

    const topBar = new TopBar(header, hooks);
    const grid = gridSection.mount(main, hooks);
    const tokens = tokensSection.mount(main, hooks);
    const components = componentsSection.mount(main, hooks);
    const dataviz = datavizSection.mount(main, hooks);
    const workbench = workbenchSection.mount(main, hooks);
    const motion = motionSection.mount(main, hooks);
    const finale = finaleSection.mount(main, hooks);
    const rail = new ChapterRail(
      document.body,
      MODULES.map((m, idx) => ({ id: m.id, title: m.title, index: idx })),
      hooks,
    );

    // TopBar & ChapterRail
    pushState({ progress: 0.42, activeSectionIndex: 3, activeSectionTitle: 'Component kit', autoScroll: true });
    expect(header.querySelector('[data-build-percent]')?.textContent).toBe('42%');
    expect(header.querySelector('[data-section-title]')?.textContent).toBe('Component kit');

    const railBtns = document.body.querySelectorAll<HTMLButtonElement>('.chapter-rail-btn');
    expect(railBtns.length).toBe(9);
    railBtns[4].click();
    expect(hooks.scrollToSection).toHaveBeenCalledWith('dataviz');

    // Grid density switcher
    grid.trackEl.querySelector<HTMLButtonElement>('[data-density="8"]')?.click();
    expect(grid.trackEl.querySelector('#grid-board')?.getAttribute('data-columns')).toBe('8');

    // Tokens theme switcher
    tokens.trackEl.querySelector<HTMLButtonElement>('[data-theme="blueprint"]')?.click();
    expect(hooks.setTheme).toHaveBeenCalledWith('blueprint');

    // Components section: command filter + click, toast emitter, tab switch
    const search = components.trackEl.querySelector<HTMLInputElement>('.comp-search-input')!;
    search.value = 'blueprint';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const filteredCmds = components.trackEl.querySelectorAll('.comp-cmd-btn');
    expect(filteredCmds.length).toBe(2);
    components.trackEl.querySelector<HTMLButtonElement>('[data-command-id="blueprint"]')?.click();
    expect(hooks.setBlueprintMode).toHaveBeenCalledWith(true);

    components.trackEl.querySelector<HTMLButtonElement>('[data-build-id="comp-toast-btn"]')?.click();
    expect(components.trackEl.querySelectorAll('.comp-toast-item').length).toBeGreaterThanOrEqual(1);

    components.trackEl.querySelector<HTMLButtonElement>('[data-tab-id="states"]')?.click();
    expect(components.trackEl.querySelector('.comp-panel-title')?.textContent).toBe('Compositor state transitions');

    // Curves & charts section: mode switch & bar sample click
    dataviz.trackEl.querySelector<HTMLButtonElement>('[data-mode="spring"]')?.click();
    expect(dataviz.trackEl.querySelector('[data-build-id="viz-readout"]')?.textContent).toContain('Critical');
    dataviz.trackEl.querySelector<HTMLButtonElement>('[data-sample-index="0"]')?.click();
    expect(dataviz.trackEl.querySelector('[data-build-id="viz-readout"]')?.textContent).toContain('t 0.2');

    // Workbench pace
    workbench.trackEl.querySelector<HTMLButtonElement>('[data-build-id="workbench-pace-brisk"]')?.click();
    expect(hooks.setCursorSpeed).toHaveBeenCalledWith(1.55);

    // Responsive & motion section: breakpoint switcher + scrubber
    motion.trackEl.querySelector<HTMLButtonElement>('[data-bp="mobile"]')?.click();
    expect(motion.trackEl.querySelector('.motion-preview-frame')?.getAttribute('data-bp')).toBe('mobile');
    const scrubber = motion.trackEl.querySelector<HTMLInputElement>('[data-build-id="motion-scrubber"]')!;
    scrubber.value = '90';
    scrubber.dispatchEvent(new Event('input', { bubbles: true }));
    expect(motion.trackEl.querySelector('.motion-phase-label')?.textContent).toBe('Phase 4: Ship');

    // Finale sandbox: Add button + Add chart + Summon agents
    const initialBlocks = finale.trackEl.querySelectorAll('.board-block').length;
    const buttons = [...finale.trackEl.querySelectorAll<HTMLButtonElement>('.finale-tool')];
    buttons.find((btn) => btn.textContent === 'Add button')?.click();
    buttons.find((btn) => btn.textContent === 'Add chart')?.click();
    expect(finale.trackEl.querySelectorAll('.board-block').length).toBe(initialBlocks + 2);
    expect(finale.trackEl.querySelector('.board-block.is-button')).not.toBeNull();
    expect(finale.trackEl.querySelector('.board-block.is-chart')).not.toBeNull();

    buttons.find((btn) => btn.textContent === 'Summon agents to refine')?.click();
    vi.runAllTimers();
    const calledAgents = new Set(
      (hooks.summonAgentToPoint as ReturnType<typeof vi.fn>).mock.calls.map(
        (call) => call[0] as AgentId,
      ),
    );
    expect(calledAgents).toEqual(new Set<AgentId>(['lin', 'maren', 'kaito', 'sora', 'devon']));
    expect(finale.trackEl.querySelectorAll('.refined-badge').length).toBe(initialBlocks + 2);

    rail.destroy();
    topBar.destroy();
    grid.destroy?.();
    tokens.destroy?.();
    components.destroy?.();
    dataviz.destroy?.();
    workbench.destroy?.();
    motion.destroy?.();
    finale.destroy?.();
  });

  it('converges agent cursor position smoothly without overshoot under step jumps', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const section = heroSection.mount(container, createMockHooks().hooks);

    const layer = new CursorLayer(document.body, {
      getCursorSpeed: () => 1,
      getReducedMotion: () => false,
    });
    layer.mount();

    // Initial snap at (100, 100)
    layer.summonAgent('lin', 100, 100, 'Start', 4000);
    layer.update(
      { activeSection: section, sectionProgress: 0, tracks: section.tracks, snap: true },
      0,
    );

    const linEl = document.body.querySelector<HTMLElement>('.agent-cursor[data-agent="lin"]')!;
    const readX = () => {
      const m = /translate3d\((-?[\d.]+)px/.exec(linEl.style.transform);
      return m ? Number(m[1]) : NaN;
    };
    expect(readX()).toBeCloseTo(100, 1);

    // Step target to (300, 240) and confirm monotonic smooth approach (no overshoot past 300.5)
    layer.summonAgent('lin', 300, 240, 'Glide', 4000);
    let prevX = readX();
    for (let i = 0; i < 60; i += 1) {
      layer.update(
        { activeSection: section, sectionProgress: 0, tracks: section.tracks, snap: false },
        1 / 60,
      );
      const nextX = readX();
      expect(nextX).toBeGreaterThanOrEqual(prevX - 0.01);
      expect(nextX).toBeLessThanOrEqual(300.5);
      prevX = nextX;
    }
    expect(prevX).toBeGreaterThan(295);

    layer.destroy();
    section.destroy?.();
  });

  it('activates growing drag marquee, selection frame, and live typing caret during builds', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const section = heroSection.mount(container, createMockHooks().hooks);

    const stageEl = section.trackEl.querySelector<HTMLElement>('[data-build-id="hero-stage"]')!;
    const headEl = section.trackEl.querySelector<HTMLElement>('[data-build-id="hero-headline"]')!;
    stageEl.getBoundingClientRect = () => new DOMRect(640, 140, 480, 320);
    headEl.getBoundingClientRect = () => new DOMRect(80, 180, 420, 64);

    const layer = new CursorLayer(document.body, {
      getCursorSpeed: () => 1,
      getReducedMotion: () => false,
    });
    layer.mount();

    // At p=0.14, Lin is dragging hero-stage diagonally (snap first to place, then progress to p=0.14)
    layer.update(
      { activeSection: section, sectionProgress: 0.02, tracks: section.tracks, snap: true },
      0,
    );
    for (let i = 0; i < 12; i += 1) {
      layer.update(
        { activeSection: section, sectionProgress: 0.14, tracks: section.tracks, snap: false },
        1 / 60,
      );
    }

    const linMarquee = document.body.querySelector<HTMLElement>('.cursor-marquee[data-agent="lin"]')!;
    expect(linMarquee.hidden).toBe(false);
    expect(linMarquee.querySelector('.cursor-marquee-readout')?.textContent).toMatch(/^\d+ × \d+$/);

    // At p=0.2, Maren is typing hero-headline -> caret & selection activate
    layer.update(
      { activeSection: section, sectionProgress: 0.2, tracks: section.tracks, snap: false },
      1 / 60,
    );
    const marenCaret = document.body.querySelector<HTMLElement>('.cursor-caret[data-agent="maren"]')!;
    const marenSel = document.body.querySelector<HTMLElement>('.cursor-selection[data-agent="maren"]')!;
    expect(marenCaret.hidden).toBe(false);
    expect(marenSel.hidden).toBe(false);

    layer.destroy();
    section.destroy?.();
  });

  it('smoothly scrubs section progress and advances auto-scroll with sub-pixel accumulator', () => {
    vi.useFakeTimers();
    const scrollToSpy = vi.fn();
    window.scrollTo = scrollToSpy as unknown as typeof window.scrollTo;

    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 4000, configurable: true });

    const heroTrack = document.createElement('section');
    const gridTrack = document.createElement('section');
    heroTrack.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 800);
    let gridTop = 760;
    gridTrack.getBoundingClientRect = () => new DOMRect(0, gridTop, 1280, 1600);
    document.body.append(heroTrack, gridTrack);

    const gridProgresses: number[] = [];
    const onFrame = vi.fn();
    const timeline = new ScrollTimeline(
      [
        {
          sectionId: 'hero',
          title: 'Blank canvas',
          index: 0,
          trackEl: heroTrack,
          tracks: [],
          onProgress: () => undefined,
        },
        {
          sectionId: 'grid',
          title: 'Grid & layout',
          index: 1,
          trackEl: gridTrack,
          tracks: [],
          onProgress: (p) => {
            gridProgresses.push(p);
          },
        },
      ],
      {
        getCursorSpeed: () => 1,
        onFrame,
        reducedMotion: false,
      },
    );

    timeline.start();
    timeline.forceUpdate(true);
    timeline.setAutoScroll(true);

    // Jump gridTop upward (simulating scroll) and advance past snap window
    gridTop = 200;
    vi.advanceTimersByTime(64);
    vi.advanceTimersByTime(16);

    expect(onFrame).toHaveBeenCalled();
    expect(scrollToSpy).toHaveBeenCalled();
    const lastScrollCall = scrollToSpy.mock.calls[scrollToSpy.mock.calls.length - 1]?.[0];
    expect(typeof lastScrollCall?.top).toBe('number');
    expect(lastScrollCall.top).toBeGreaterThan(0);

    // Smooth scrubbing should approach target gradually instead of teleporting in one step
    const lastGridP = gridProgresses[gridProgresses.length - 1];
    expect(lastGridP).toBeGreaterThan(0);
    expect(lastGridP).toBeLessThan(0.12);

    timeline.destroy();
  });

  it('bootstraps the full 9-section app in #app, handles keyboard shortcuts, and tears down cleanly', () => {
    const app = document.createElement('div');
    app.id = 'app';
    document.body.appendChild(app);

    const teardown = bootstrapApp(app);

    expect(document.documentElement.classList.contains('js-choreography')).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('paper');
    expect(document.documentElement.dataset.blueprint).toBe('false');
    expect(app.querySelectorAll('main > section').length).toBe(9);
    expect(app.querySelectorAll('.chapter-rail-btn').length).toBe(9);
    expect(document.body.querySelector('.cursor-layer')).not.toBeNull();
    expect(document.body.querySelectorAll('.agent-cursor').length).toBe(5);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }));
    expect(document.documentElement.dataset.blueprint).toBe('true');

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
    expect(app.querySelector('[data-action="auto"]')?.getAttribute('aria-pressed')).toBe('true');

    expect(() => teardown()).not.toThrow();
    expect(document.body.querySelector('.cursor-layer')).toBeNull();
  });
});
