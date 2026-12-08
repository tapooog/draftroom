import '../styles/extra-sections.css';
import { clamp, easeOutQuint, remap, sliceTextByProgress } from '../engine/math';
import type {
  AgentTrack,
  AppHooks,
  AppState,
  SectionChoreography,
  SectionModule,
  SectionUpdateContext,
} from '../types/choreography';

const HEADING = 'Reusable components assemble from raw primitives.';
const COPY = 'Search commands, flip live switches, switch tabs, and fire toasts built on screen.';

interface CommandItem {
  id: string;
  label: string;
  tag: string;
  run: (hooks: AppHooks) => void;
}

const COMMANDS: readonly CommandItem[] = [
  {
    id: 'blueprint',
    label: 'Toggle blueprint mode',
    tag: 'B',
    run: (hooks) => hooks.setBlueprintMode(!hooks.getState().blueprintMode),
  },
  {
    id: 'auto',
    label: 'Start auto-build tour',
    tag: 'Space',
    run: (hooks) => hooks.setAutoScroll(!hooks.getState().autoScroll),
  },
  {
    id: 'theme',
    label: 'Switch to drafting blueprint',
    tag: 'Theme',
    run: (hooks) => hooks.setTheme('blueprint'),
  },
  {
    id: 'viz',
    label: 'Jump to curves and charts',
    tag: 'Section',
    run: (hooks) => hooks.scrollToSection('dataviz'),
  },
  {
    id: 'replay',
    label: 'Replay full build',
    tag: 'R',
    run: (hooks) => hooks.replayBuild(),
  },
];

interface TabEntry {
  id: 'anatomy' | 'states' | 'keyboard';
  label: string;
  title: string;
  body: string;
  spec: string;
}

const TABS: readonly TabEntry[] = [
  {
    id: 'anatomy',
    label: 'Anatomy',
    title: 'Layered token structure',
    body: 'Each primitive binds surface, border, and ink variables so theme switches propagate immediately across every control.',
    spec: 'padding: 0.44rem 0.65rem | radius: var(--radius-md)',
  },
  {
    id: 'states',
    label: 'States',
    title: 'Compositor state transitions',
    body: 'Switches and tab indicators animate only transform, opacity, and color without triggering layout recalculation.',
    spec: 'transition: transform 150ms cubic-bezier(0.23, 1, 0.32, 1)',
  },
  {
    id: 'keyboard',
    label: 'Keyboard',
    title: 'Full focus navigation',
    body: 'Command search filters live, switches expose role="switch", and tabs follow arrow-key or click focus with visible focus rings.',
    spec: 'outline: 2px solid var(--agent-lin) | offset: 2px',
  },
];

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      { at: 0, targetId: 'comp-command', anchor: 'top-left', action: 'drag', label: 'Drag command frame', marqueeTargetId: 'comp-command' },
      { at: 0.26, targetId: 'comp-command', anchor: 'bottom-right', action: 'drag', label: 'Frame switch deck', marqueeTargetId: 'comp-switches', snapAxis: 'both' },
      { at: 0.28, targetId: 'comp-switches', anchor: 'top-left', action: 'drag', label: 'Drag switch deck', marqueeTargetId: 'comp-switches' },
      { at: 0.52, targetId: 'comp-switches', anchor: 'bottom-right', action: 'drag', label: 'Frame tab inspector', marqueeTargetId: 'comp-tabs', snapAxis: 'both' },
      { at: 0.54, targetId: 'comp-tabs', anchor: 'top-left', action: 'drag', label: 'Drag tab inspector', marqueeTargetId: 'comp-tabs' },
      { at: 0.74, targetId: 'comp-tabs', anchor: 'bottom-right', action: 'click', label: 'Primitives framed', snapAxis: 'both' },
      { at: 1, targetId: 'comp-command', anchor: 'bottom-left', action: 'idle', label: 'Frames locked' },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      { at: 0, targetId: 'comp-heading', anchor: 'left-mid', action: 'idle', label: 'Prepare component copy' },
      { at: 0.2, targetId: 'comp-heading', anchor: 'left-mid', action: 'type', label: 'Type component heading' },
      { at: 0.44, targetId: 'comp-copy', anchor: 'left-mid', action: 'type', label: 'Set summary line' },
      { at: 0.72, targetId: 'comp-panel', anchor: 'center', action: 'type', label: 'Write tab anatomy notes' },
      { at: 1, targetId: 'comp-heading', anchor: 'right-mid', action: 'idle', label: 'Copy complete' },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      { at: 0, targetId: 'comp-switches', anchor: 'center', action: 'idle', label: 'Queue switch bindings' },
      { at: 0.38, targetId: 'comp-switches', anchor: 'left-mid', action: 'click', label: 'Wire role="switch"' },
      { at: 0.66, targetId: 'comp-toast-btn', anchor: 'center', action: 'click', label: 'Arm toast emitter' },
      { at: 0.88, targetId: 'comp-command', anchor: 'center', action: 'click', label: 'Enable live filter' },
      { at: 1, targetId: 'comp-switches', anchor: 'right-mid', action: 'verify', label: 'Controls active' },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      { at: 0, targetId: 'comp-tabs', anchor: 'center', action: 'idle', label: 'Stage indicator track' },
      { at: 0.5, targetId: 'comp-tabs', anchor: 'top-mid', action: 'polish', label: 'Tune tab slide transform' },
      { at: 0.78, targetId: 'comp-toast-stack', anchor: 'center', action: 'polish', label: 'Polish toast stack' },
      { at: 1, targetId: 'comp-tabs', anchor: 'bottom-right', action: 'idle', label: 'Surfaces settled' },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      { at: 0, targetId: 'comp-panel', anchor: 'bottom-right', action: 'idle', label: 'Standing by' },
      { at: 0.58, targetId: 'comp-command', anchor: 'bottom-right', action: 'verify', label: 'Check search actions' },
      { at: 0.82, targetId: 'comp-switches', anchor: 'bottom-mid', action: 'verify', label: 'Verify switch ARIA' },
      { at: 1, targetId: 'comp-panel', anchor: 'bottom-mid', action: 'verify', label: 'Component kit ready' },
    ],
  },
];

function unit(start: number, end: number, value: number): number {
  return remap(start, end, 0, 1, value);
}

export const componentsSection: SectionModule = {
  id: 'components',
  title: 'Component kit',
  mount(container, hooks): SectionChoreography {
    const abort = new AbortController();
    const { signal } = abort;
    const timers: number[] = [];

    const stage = document.createElement('section');
    stage.id = 'components';
    stage.className = 'scroll-stage comp-stage';
    stage.setAttribute('aria-labelledby', 'comp-heading');

    const sticky = document.createElement('div');
    sticky.className = 'stage-sticky';

    const layout = document.createElement('div');
    layout.className = 'container extra-layout';

    const head = document.createElement('div');
    head.className = 'extra-head';
    const heading = document.createElement('h2');
    heading.id = 'comp-heading';
    heading.className = 'extra-heading';
    heading.dataset.buildId = 'comp-heading';
    heading.setAttribute('aria-label', HEADING);
    heading.textContent = HEADING;

    const copy = document.createElement('p');
    copy.className = 'extra-copy';
    copy.dataset.buildId = 'comp-copy';
    copy.setAttribute('aria-label', COPY);
    copy.textContent = COPY;
    head.append(heading, copy);

    const grid = document.createElement('div');
    grid.className = 'comp-grid';

    // 1. Command Palette Card
    const cmdCard = document.createElement('article');
    cmdCard.className = 'extra-card comp-palette';
    cmdCard.dataset.buildId = 'comp-command';
    cmdCard.style.setProperty('--shift-x', '-14px');

    const cmdTitle = document.createElement('p');
    cmdTitle.className = 'extra-card-title';
    cmdTitle.textContent = 'Command palette';

    const searchWrap = document.createElement('div');
    searchWrap.className = 'comp-search-wrap';
    const searchIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    searchIcon.setAttribute('viewBox', '0 0 16 16');
    searchIcon.setAttribute('aria-hidden', 'true');
    searchIcon.classList.add('comp-search-icon');
    const searchCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    searchCircle.setAttribute('cx', '7');
    searchCircle.setAttribute('cy', '7');
    searchCircle.setAttribute('r', '4.5');
    searchCircle.setAttribute('fill', 'none');
    searchCircle.setAttribute('stroke', 'currentColor');
    searchCircle.setAttribute('stroke-width', '1.5');
    const searchLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    searchLine.setAttribute('x1', '10.4');
    searchLine.setAttribute('y1', '10.4');
    searchLine.setAttribute('x2', '14');
    searchLine.setAttribute('y2', '14');
    searchLine.setAttribute('stroke', 'currentColor');
    searchLine.setAttribute('stroke-width', '1.5');
    searchLine.setAttribute('stroke-linecap', 'round');
    searchIcon.append(searchCircle, searchLine);

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'comp-search-input';
    searchInput.placeholder = 'Filter commands...';
    searchInput.setAttribute('aria-label', 'Filter site commands');
    searchWrap.append(searchIcon, searchInput);

    const cmdList = document.createElement('ul');
    cmdList.className = 'comp-cmd-list';
    cmdCard.append(cmdTitle, searchWrap, cmdList);

    const renderCommands = (query: string) => {
      const normalized = query.trim().toLowerCase();
      const matches = COMMANDS.filter((item) => item.label.toLowerCase().includes(normalized));
      cmdList.replaceChildren();
      if (matches.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'comp-cmd-empty';
        empty.textContent = 'No matching commands.';
        cmdList.append(empty);
        return;
      }
      for (const cmd of matches) {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'comp-cmd-btn';
        btn.dataset.commandId = cmd.id;

        const label = document.createElement('span');
        label.textContent = cmd.label;
        const tag = document.createElement('span');
        tag.className = 'comp-cmd-tag';
        tag.textContent = cmd.tag;

        btn.append(label, tag);
        li.append(btn);
        cmdList.append(li);
      }
    };
    renderCommands('');

    // 2. Switches & Toast Deck
    const deckCard = document.createElement('article');
    deckCard.className = 'extra-card comp-deck';
    deckCard.dataset.buildId = 'comp-switches';
    deckCard.style.setProperty('--shift-y', '12px');

    const deckTitle = document.createElement('p');
    deckTitle.className = 'extra-card-title';
    deckTitle.textContent = 'Switches and notifications';

    const switchList = document.createElement('div');
    switchList.className = 'comp-switch-list';

    let denseLayout = false;
    const makeSwitch = (id: string, labelText: string, hintText: string) => {
      const row = document.createElement('div');
      row.className = 'comp-switch-row';
      const meta = document.createElement('div');
      meta.className = 'comp-switch-meta';
      const label = document.createElement('span');
      label.className = 'comp-switch-label';
      label.textContent = labelText;
      const hint = document.createElement('span');
      hint.className = 'comp-switch-hint';
      hint.textContent = hintText;
      meta.append(label, hint);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'comp-switch-btn';
      btn.setAttribute('role', 'switch');
      btn.setAttribute('aria-checked', 'false');
      btn.setAttribute('aria-label', labelText);
      btn.dataset.switchId = id;
      const thumb = document.createElement('span');
      thumb.className = 'comp-switch-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      btn.append(thumb);
      row.append(meta, btn);
      return { row, btn };
    };

    const swBlueprint = makeSwitch('blueprint', 'Blueprint overlay', 'Reveal DOM build guides');
    const swAuto = makeSwitch('auto', 'Auto-build tour', 'Hands-free scroll pass');
    const swDense = makeSwitch('dense', 'Drafting elevation', 'Raise card outline contrast');
    switchList.append(swBlueprint.row, swAuto.row, swDense.row);

    const toastArea = document.createElement('div');
    toastArea.className = 'comp-toast-area';
    const toastBtn = document.createElement('button');
    toastBtn.type = 'button';
    toastBtn.className = 'comp-toast-trigger';
    toastBtn.dataset.buildId = 'comp-toast-btn';
    toastBtn.textContent = 'Fire build toast';

    const toastStack = document.createElement('div');
    toastStack.className = 'comp-toast-stack';
    toastStack.dataset.buildId = 'comp-toast-stack';
    toastStack.setAttribute('aria-live', 'polite');
    toastArea.append(toastBtn, toastStack);
    deckCard.append(deckTitle, switchList, toastArea);

    let toastCounter = 0;
    const pushToast = (message: string) => {
      toastCounter += 1;
      const item = document.createElement('div');
      item.className = 'comp-toast-item';
      const text = document.createElement('span');
      text.textContent = message;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'comp-toast-close';
      close.setAttribute('aria-label', 'Dismiss notification');
      close.textContent = 'Dismiss';
      close.addEventListener('click', () => item.remove(), { signal });
      item.append(text, close);
      toastStack.prepend(item);
      while (toastStack.children.length > 2) {
        toastStack.lastElementChild?.remove();
      }
      const timer = window.setTimeout(() => item.remove(), 3400);
      timers.push(timer);
    };

    // 3. Segmented Tabs Card
    const tabsCard = document.createElement('article');
    tabsCard.className = 'extra-card comp-tabs-card';
    tabsCard.dataset.buildId = 'comp-tabs';
    tabsCard.style.setProperty('--shift-x', '14px');

    const tabsTitle = document.createElement('p');
    tabsTitle.className = 'extra-card-title';
    tabsTitle.textContent = 'Segmented inspector';

    const tablist = document.createElement('div');
    tablist.className = 'comp-tablist';
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Component notes');

    const tabIndicator = document.createElement('span');
    tabIndicator.className = 'comp-tab-indicator';
    tabIndicator.setAttribute('aria-hidden', 'true');
    tablist.append(tabIndicator);

    const tabButtons: HTMLButtonElement[] = [];
    for (const entry of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'comp-tab-btn';
      btn.setAttribute('role', 'tab');
      btn.dataset.tabId = entry.id;
      btn.setAttribute('aria-selected', entry.id === 'anatomy' ? 'true' : 'false');
      btn.textContent = entry.label;
      tabButtons.push(btn);
      tablist.append(btn);
    }

    const panel = document.createElement('div');
    panel.className = 'comp-tabpanel';
    panel.setAttribute('role', 'tabpanel');
    panel.dataset.buildId = 'comp-panel';
    const panelTitle = document.createElement('p');
    panelTitle.className = 'comp-panel-title';
    const panelBody = document.createElement('p');
    panelBody.className = 'comp-panel-body';
    const panelSpec = document.createElement('p');
    panelSpec.className = 'comp-panel-spec';
    panel.append(panelTitle, panelBody, panelSpec);

    const selectTab = (tabId: TabEntry['id'], summonOrigin?: { x: number; y: number }) => {
      const index = Math.max(0, TABS.findIndex((t) => t.id === tabId));
      const entry = TABS[index];
      tabButtons.forEach((btn, i) => {
        btn.setAttribute('aria-selected', i === index ? 'true' : 'false');
      });
      tabIndicator.style.transform = `translate3d(${index * 100}%, 0, 0)`;
      panelTitle.textContent = entry.title;
      panelBody.textContent = entry.body;
      panelSpec.textContent = entry.spec;
      if (summonOrigin) {
        hooks.summonAgentToPoint('sora', summonOrigin.x, summonOrigin.y, `Tab: ${entry.label}`, 800);
      }
    };
    selectTab('anatomy');

    tabsCard.append(tabsTitle, tablist, panel);
    grid.append(cmdCard, deckCard, tabsCard);
    layout.append(head, grid);
    sticky.append(layout);
    stage.append(sticky);
    container.append(stage);

    // Event bindings
    searchInput.addEventListener('input', () => renderCommands(searchInput.value), { signal });
    cmdList.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('[data-command-id]');
        if (!btn) return;
        const cmd = COMMANDS.find((c) => c.id === btn.dataset.commandId);
        if (!cmd) return;
        cmd.run(hooks);
        pushToast(`Executed: ${cmd.label}`);
        hooks.summonAgentToPoint('kaito', event.clientX, event.clientY, cmd.label, 900);
      },
      { signal },
    );

    switchList.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('[data-switch-id]');
        if (!btn) return;
        const id = btn.dataset.switchId;
        if (id === 'blueprint') {
          hooks.setBlueprintMode(!hooks.getState().blueprintMode);
        } else if (id === 'auto') {
          hooks.setAutoScroll(!hooks.getState().autoScroll);
        } else if (id === 'dense') {
          denseLayout = !denseLayout;
          btn.setAttribute('aria-checked', String(denseLayout));
          grid.querySelectorAll('.extra-card').forEach((card) => {
            card.classList.toggle('is-wireframe', denseLayout);
          });
        }
        hooks.summonAgentToPoint('kaito', event.clientX, event.clientY, 'Switch toggled', 700);
      },
      { signal },
    );

    toastBtn.addEventListener(
      'click',
      (event) => {
        pushToast(`Component build pass #${toastCounter + 1}`);
        hooks.summonAgentToPoint('kaito', event.clientX, event.clientY, 'Emit toast', 750);
      },
      { signal },
    );

    tablist.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('[data-tab-id]');
        if (!btn) return;
        const id = btn.dataset.tabId as TabEntry['id'];
        selectTab(id, { x: event.clientX, y: event.clientY });
      },
      { signal },
    );

    const syncState = (state: AppState) => {
      swBlueprint.btn.setAttribute('aria-checked', String(state.blueprintMode));
      swAuto.btn.setAttribute('aria-checked', String(state.autoScroll));
    };
    const unsubscribe = hooks.onStateChange(syncState);
    syncState(hooks.getState());

    const buildNodes = [...stage.querySelectorAll<HTMLElement>('[data-build-id]')];

    const apply = (progress: number, ctx: Pick<SectionUpdateContext, 'reducedMotion' | 'blueprintMode'>) => {
      const p = ctx.reducedMotion ? 1 : clamp(progress, 0, 1);
      const lockCmd = easeOutQuint(unit(0, 0.26, p));
      const lockDeck = easeOutQuint(unit(0.26, 0.52, p));
      const lockTabs = easeOutQuint(unit(0.52, 0.74, p));

      cmdCard.style.setProperty('--lock', lockCmd.toFixed(4));
      deckCard.style.setProperty('--lock', lockDeck.toFixed(4));
      tabsCard.style.setProperty('--lock', lockTabs.toFixed(4));

      heading.textContent = ctx.reducedMotion ? HEADING : sliceTextByProgress(HEADING, unit(0.16, 0.44, p));
      copy.textContent = ctx.reducedMotion ? COPY : sliceTextByProgress(COPY, unit(0.34, 0.62, p));

      if (!denseLayout) {
        cmdCard.classList.toggle('is-wireframe', ctx.blueprintMode || lockCmd < 0.9);
        deckCard.classList.toggle('is-wireframe', ctx.blueprintMode || lockDeck < 0.9);
        tabsCard.classList.toggle('is-wireframe', ctx.blueprintMode || lockTabs < 0.9);
      }

      const built = ctx.reducedMotion || p > 0.78;
      for (const node of buildNodes) {
        if (built) node.setAttribute('data-built', 'true');
        else node.removeAttribute('data-built');
      }
    };

    const reducedAtMount =
      hooks.getState().reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    apply(reducedAtMount ? 1 : 0, {
      reducedMotion: reducedAtMount,
      blueprintMode: hooks.getState().blueprintMode,
    });

    return {
      sectionId: 'components',
      title: 'Component kit',
      index: 3,
      trackEl: stage,
      tracks,
      onProgress(progress, ctx) {
        apply(progress, ctx);
      },
      destroy() {
        for (const id of timers) window.clearTimeout(id);
        unsubscribe();
        abort.abort();
        stage.remove();
      },
    };
  },
};
