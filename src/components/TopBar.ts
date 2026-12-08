import '../styles/chrome-hero-grid.css';
import { AGENTS, type AppHooks, type AppState } from '../types/choreography';

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Fixed studio header: wordmark, section, build percent, agent pills, and toggles.
 * `main.ts` can construct `new TopBar(headerMount, hooks)`.
 */
export class TopBar {
  private readonly unsub: () => void;
  private readonly abort = new AbortController();
  private readonly sectionEl: HTMLElement;
  private readonly percentEl: HTMLElement;
  private readonly progressEl: HTMLElement;
  private readonly barEl: HTMLElement;
  private readonly autoBtn: HTMLButtonElement;
  private readonly blueprintBtn: HTMLButtonElement;
  private lastTitle = '';

  constructor(
    private readonly container: HTMLElement,
    private readonly hooks: AppHooks,
  ) {
    this.container.classList.add('topbar');
    this.container.setAttribute('role', 'banner');
    this.container.replaceChildren(this.build());

    this.sectionEl = this.must('[data-section-title]');
    this.percentEl = this.must('[data-build-percent]');
    this.progressEl = this.must('[data-build-progress]');
    this.barEl = this.must('[data-build-bar]');
    this.autoBtn = this.must('[data-action="auto"]');
    this.blueprintBtn = this.must('[data-action="blueprint"]');

    const { signal } = this.abort;
    this.container.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const control = target.closest<HTMLElement>('[data-action], [data-agent]');
        if (!control || !this.container.contains(control)) return;
        this.onControl(control);
      },
      { signal },
    );

    this.unsub = this.hooks.onStateChange((state) => this.renderState(state));
    this.renderState(this.hooks.getState());
  }

  destroy(): void {
    this.abort.abort();
    this.unsub();
    this.container.replaceChildren();
    this.container.classList.remove('topbar');
    this.container.removeAttribute('role');
  }

  private build(): HTMLElement {
    const inner = document.createElement('div');
    inner.className = 'topbar-inner container';

    const brand = document.createElement('div');
    brand.className = 'topbar-brand';

    const wordmark = document.createElement('button');
    wordmark.type = 'button';
    wordmark.className = 'wordmark';
    wordmark.dataset.action = 'home';
    wordmark.setAttribute('aria-label', 'Draftroom, return to the blank canvas');
    const mark = document.createElement('span');
    mark.className = 'wordmark-mark';
    mark.setAttribute('aria-hidden', 'true');
    wordmark.append(mark, document.createTextNode('Draftroom'));

    const section = document.createElement('span');
    section.className = 'topbar-section';
    section.dataset.sectionTitle = '';
    section.setAttribute('aria-live', 'polite');

    const percent = document.createElement('span');
    percent.className = 'topbar-pct';
    percent.dataset.buildPercent = '';
    percent.textContent = '0%';

    brand.append(wordmark, section, percent);

    const agents = document.createElement('div');
    agents.className = 'topbar-agents';
    agents.setAttribute('role', 'group');
    agents.setAttribute('aria-label', 'Studio agents');

    for (const agent of AGENTS) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'agent-pill';
      pill.dataset.agent = agent.id;
      pill.setAttribute('aria-label', `${agent.name}, ${agent.role}`);

      const dot = document.createElement('span');
      dot.className = 'agent-dot';
      dot.setAttribute('aria-hidden', 'true');

      const name = document.createElement('span');
      name.className = 'agent-name';
      name.textContent = agent.name;

      const initial = document.createElement('span');
      initial.className = 'agent-initial';
      initial.setAttribute('aria-hidden', 'true');
      initial.textContent = agent.initial;

      pill.append(dot, name, initial);
      agents.append(pill);
    }

    const controls = document.createElement('div');
    controls.className = 'topbar-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Studio controls');
    controls.append(
      this.control('auto', 'Auto-build', 'Auto', true),
      this.control('blueprint', 'Blueprint', 'Blueprint', true),
      this.control('replay', 'Replay', 'Replay', false),
    );

    inner.append(brand, agents, controls);

    const progress = document.createElement('div');
    progress.className = 'topbar-progress';
    progress.dataset.buildProgress = '';
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-valuemin', '0');
    progress.setAttribute('aria-valuemax', '100');
    progress.setAttribute('aria-valuenow', '0');
    progress.setAttribute('aria-label', 'Build progress');

    const bar = document.createElement('span');
    bar.className = 'topbar-progress-bar';
    bar.dataset.buildBar = '';
    progress.append(bar);

    const root = document.createElement('div');
    root.className = 'topbar-shell';
    root.append(inner, progress);
    return root;
  }

  private control(action: string, label: string, short: string, toggle: boolean): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ctrl-btn';
    button.dataset.action = action;
    button.setAttribute('aria-label', label);
    if (toggle) button.setAttribute('aria-pressed', 'false');

    const icon = document.createElement('span');
    icon.className = 'ctrl-icon';
    icon.setAttribute('aria-hidden', 'true');

    const long = document.createElement('span');
    long.className = 'label-long';
    long.textContent = label;

    const brief = document.createElement('span');
    brief.className = 'label-short';
    brief.textContent = short;

    button.append(icon, long, brief);
    return button;
  }

  private onControl(control: HTMLElement): void {
    const agent = control.dataset.agent;
    if (agent === 'lin' || agent === 'maren' || agent === 'kaito' || agent === 'sora' || agent === 'devon') {
      this.hooks.focusAgent(agent);
      return;
    }

    const state = this.hooks.getState();
    switch (control.dataset.action) {
      case 'home':
        this.hooks.scrollToSection('hero');
        break;
      case 'auto':
        this.hooks.setAutoScroll(!state.autoScroll);
        break;
      case 'blueprint':
        this.hooks.setBlueprintMode(!state.blueprintMode);
        break;
      case 'replay':
        this.hooks.replayBuild();
        break;
      default:
        break;
    }
  }

  private renderState(state: AppState): void {
    const progress = clamp01(state.progress);
    const percent = Math.round(progress * 100);
    const title = state.activeSectionTitle || 'Blank canvas';

    if (title !== this.lastTitle) {
      this.sectionEl.textContent = title;
      this.lastTitle = title;
    }

    const label = `${percent}%`;
    if (this.percentEl.textContent !== label) this.percentEl.textContent = label;

    this.progressEl.setAttribute('aria-valuenow', String(percent));
    this.progressEl.setAttribute('aria-valuetext', `${percent} percent`);
    this.barEl.style.transform = `scaleX(${progress})`;

    this.autoBtn.setAttribute('aria-pressed', state.autoScroll ? 'true' : 'false');
    this.blueprintBtn.setAttribute('aria-pressed', state.blueprintMode ? 'true' : 'false');
  }

  private must<T extends HTMLElement>(selector: string): T {
    const node = this.container.querySelector(selector);
    if (!(node instanceof HTMLElement)) {
      throw new Error(`TopBar missing ${selector}`);
    }
    return node as T;
  }
}

export function mountTopBar(container: HTMLElement, hooks: AppHooks): { destroy: () => void } {
  const bar = new TopBar(container, hooks);
  return { destroy: () => bar.destroy() };
}
