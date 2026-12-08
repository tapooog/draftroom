import './styles/tokens.css';
import './styles/base.css';
import './styles/cursors.css';
import './styles/chrome-hero-grid.css';
import './styles/tokens-workbench.css';
import './styles/extra-sections.css';
import './styles/telemetry-finale.css';

import { ChapterRail } from './components/ChapterRail';
import { TopBar } from './components/TopBar';
import { CursorLayer } from './engine/cursorLayer';
import { ScrollTimeline } from './engine/scrollTimeline';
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

const AGENT_SECTION: Record<AgentId, string> = {
  lin: 'grid',
  maren: 'tokens',
  kaito: 'components',
  sora: 'dataviz',
  devon: 'telemetry',
};

const SECTION_MODULES: readonly SectionModule[] = [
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

function isInteractiveShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
    return true;
  }
  return Boolean(target.closest('button, input, textarea, select, [contenteditable="true"]'));
}

export function bootstrapApp(rootEl: HTMLElement): () => void {
  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const state: AppState = {
    progress: 0,
    activeSectionIndex: 0,
    activeSectionTitle: 'Blank canvas',
    autoScroll: false,
    blueprintMode: false,
    theme: 'paper',
    cursorSpeed: 1,
    reducedMotion: motionQuery ? motionQuery.matches : false,
    builtCount: 0,
    totalBuildCount: 0,
  };

  const listeners = new Set<(snapshot: AppState) => void>();

  const syncDocumentAttributes = (): void => {
    const docEl = document.documentElement;
    docEl.classList.toggle('js-choreography', !state.reducedMotion);
    docEl.dataset.theme = state.theme;
    docEl.dataset.blueprint = String(state.blueprintMode);
  };

  const getState = (): AppState => ({ ...state });

  const notify = (): void => {
    const snapshot = getState();
    for (const listener of listeners) {
      listener(snapshot);
    }
  };

  syncDocumentAttributes();

  const headerEl = document.createElement('header');
  const mainEl = document.createElement('main');
  rootEl.replaceChildren(headerEl, mainEl);

  let timeline: ScrollTimeline | null = null;
  const cursorLayer = new CursorLayer(document.body, {
    getCursorSpeed: () => state.cursorSpeed,
    getReducedMotion: () => state.reducedMotion,
  });

  const hooks: AppHooks = {
    getState,
    setTheme(theme: ThemeName) {
      if (state.theme === theme) return;
      state.theme = theme;
      syncDocumentAttributes();
      notify();
    },
    setAutoScroll(enabled: boolean) {
      if (state.autoScroll === enabled && !timeline) return;
      state.autoScroll = enabled;
      timeline?.setAutoScroll(enabled);
      notify();
    },
    setBlueprintMode(enabled: boolean) {
      if (state.blueprintMode === enabled) return;
      state.blueprintMode = enabled;
      syncDocumentAttributes();
      timeline?.setBlueprintMode(enabled);
      timeline?.forceUpdate(false);
      notify();
    },
    setCursorSpeed(speed: number) {
      const next = Number.isFinite(speed) ? Math.min(4, Math.max(0.15, speed)) : 1;
      if (state.cursorSpeed === next) return;
      state.cursorSpeed = next;
      notify();
    },
    replayBuild() {
      timeline?.replayBuild();
    },
    scrollToSection(sectionId: string) {
      timeline?.scrollToSection(sectionId);
    },
    focusAgent(agentId: AgentId) {
      cursorLayer.highlightAgent(agentId);
      const targetSectionId = AGENT_SECTION[agentId];
      const targetSection = sections.find((section) => section.sectionId === targetSectionId);
      if (targetSection && targetSection.index !== state.activeSectionIndex) {
        timeline?.scrollToSection(targetSectionId);
      }
    },
    summonAgentToPoint(
      agentId: AgentId,
      clientX: number,
      clientY: number,
      label: string,
      durationMs?: number,
    ) {
      cursorLayer.summonAgent(agentId, clientX, clientY, label, durationMs);
    },
    onStateChange(listener: (snapshot: AppState) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  const topBar = new TopBar(headerEl, hooks);

  const sections: SectionChoreography[] = SECTION_MODULES.map((mod, index) => {
    const choreography = mod.mount(mainEl, hooks);
    choreography.index = index;
    return choreography;
  });

  const chapterRail = new ChapterRail(
    rootEl,
    sections.map((section) => ({
      id: section.sectionId,
      title: section.title,
      index: section.index,
    })),
    hooks,
  );

  timeline = new ScrollTimeline(sections, {
    getCursorSpeed: () => state.cursorSpeed,
    reducedMotion: state.reducedMotion,
    blueprintMode: state.blueprintMode,
    onUpdate(info) {
      const changed =
        Math.abs(state.progress - info.progress) > 0.0005 ||
        state.activeSectionIndex !== info.activeSectionIndex ||
        state.activeSectionTitle !== info.activeSectionTitle ||
        state.builtCount !== info.builtCount ||
        state.totalBuildCount !== info.totalBuildCount;

      state.progress = info.progress;
      state.activeSectionIndex = info.activeSectionIndex;
      state.activeSectionTitle = info.activeSectionTitle;
      state.builtCount = info.builtCount;
      state.totalBuildCount = info.totalBuildCount;

      if (changed) notify();
    },
    onFrame(trackState, dt) {
      cursorLayer.update(trackState, dt);
    },
    onAutoScrollChange(enabled) {
      if (state.autoScroll === enabled) return;
      state.autoScroll = enabled;
      notify();
    },
  });

  cursorLayer.mount();
  timeline.start();
  timeline.forceUpdate(true);
  cursorLayer.update(timeline.getActiveTrackState(), 0);
  notify();

  let destroyed = false;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isInteractiveShortcutTarget(event.target)) return;

    if (event.code === 'Space') {
      event.preventDefault();
      hooks.setAutoScroll(!state.autoScroll);
      return;
    }

    const key = event.key.toLowerCase();
    if (key === 'b') {
      hooks.setBlueprintMode(!state.blueprintMode);
    } else if (key === 'r') {
      hooks.replayBuild();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const onMotionChange = (event: MediaQueryListEvent): void => {
    state.reducedMotion = event.matches;
    syncDocumentAttributes();
    timeline?.setReducedMotion(event.matches);
    timeline?.forceUpdate(true);
    notify();
  };

  if (motionQuery) {
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', onMotionChange);
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(onMotionChange);
    }
  }

  return () => {
    if (destroyed) return;
    destroyed = true;
    window.removeEventListener('keydown', onKeyDown);
    if (motionQuery) {
      if (typeof motionQuery.removeEventListener === 'function') {
        motionQuery.removeEventListener('change', onMotionChange);
      } else if (typeof motionQuery.removeListener === 'function') {
        motionQuery.removeListener(onMotionChange);
      }
    }
    timeline?.destroy();
    cursorLayer.destroy();
    chapterRail.destroy();
    topBar.destroy();
    listeners.clear();
    rootEl.replaceChildren();
  };
}

if (typeof document !== 'undefined') {
  const appEl = document.getElementById('app');
  if (appEl) {
    bootstrapApp(appEl);
  }
}
