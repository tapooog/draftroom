export type AgentId = 'lin' | 'maren' | 'kaito' | 'sora' | 'devon';

export interface AgentProfile {
  id: AgentId;
  name: string;
  role: string;
  colorVar: string;
  initial: string;
}

export const AGENTS: readonly AgentProfile[] = [
  {
    id: 'lin',
    name: 'Lin',
    role: 'Layout & Grid',
    colorVar: '--agent-lin',
    initial: 'L',
  },
  {
    id: 'maren',
    name: 'Maren',
    role: 'Type & Copy',
    colorVar: '--agent-maren',
    initial: 'M',
  },
  {
    id: 'kaito',
    name: 'Kaito',
    role: 'Controls & Systems',
    colorVar: '--agent-kaito',
    initial: 'K',
  },
  {
    id: 'sora',
    name: 'Sora',
    role: 'Surface & Motion',
    colorVar: '--agent-sora',
    initial: 'S',
  },
  {
    id: 'devon',
    name: 'Devon',
    role: 'Code & Verify',
    colorVar: '--agent-devon',
    initial: 'D',
  },
] as const;

export type AnchorPoint =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'center'
  | 'left-mid'
  | 'right-mid'
  | 'top-mid'
  | 'bottom-mid';

export type CursorAction =
  | 'idle'
  | 'move'
  | 'drag'
  | 'type'
  | 'click'
  | 'polish'
  | 'verify';

export interface CursorKeyframe {
  at: number;
  targetId: string;
  anchor: AnchorPoint;
  offsetX?: number;
  offsetY?: number;
  action: CursorAction;
  label: string;
  marqueeTargetId?: string;
  snapAxis?: 'x' | 'y' | 'both';
}

export interface AgentTrack {
  agentId: AgentId;
  keyframes: readonly CursorKeyframe[];
}

export type ThemeName = 'paper' | 'blueprint' | 'graphite';

export interface AppState {
  progress: number;
  activeSectionIndex: number;
  activeSectionTitle: string;
  autoScroll: boolean;
  blueprintMode: boolean;
  theme: ThemeName;
  cursorSpeed: number;
  reducedMotion: boolean;
  builtCount: number;
  totalBuildCount: number;
}

export interface SectionUpdateContext {
  sectionEl: HTMLElement;
  reducedMotion: boolean;
  blueprintMode: boolean;
  scrollVelocity: number;
  globalProgress: number;
}

export interface SectionChoreography {
  sectionId: string;
  title: string;
  index: number;
  trackEl: HTMLElement;
  tracks: readonly AgentTrack[];
  onProgress: (progress: number, ctx: SectionUpdateContext) => void;
  destroy?: () => void;
}

export interface AppHooks {
  getState: () => AppState;
  setTheme: (theme: ThemeName) => void;
  setAutoScroll: (enabled: boolean) => void;
  setBlueprintMode: (enabled: boolean) => void;
  setCursorSpeed: (speed: number) => void;
  replayBuild: () => void;
  scrollToSection: (sectionId: string) => void;
  focusAgent: (agentId: AgentId) => void;
  summonAgentToPoint: (
    agentId: AgentId,
    clientX: number,
    clientY: number,
    label: string,
    durationMs?: number,
  ) => void;
  onStateChange: (listener: (state: AppState) => void) => () => void;
}

export interface SectionModule {
  id: string;
  title: string;
  mount: (container: HTMLElement, hooks: AppHooks) => SectionChoreography;
}
