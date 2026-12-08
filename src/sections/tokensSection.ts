import '../styles/tokens-workbench.css';
import { easeOutQuint, remap, sliceTextByProgress } from '../engine/math';
import type {
  AgentTrack,
  AppHooks,
  SectionModule,
  SectionUpdateContext,
  ThemeName,
} from '../types/choreography';

const HEADING = 'Type scale and surfaces snap into tokens.';

const TIERS = [
  {
    id: 'display',
    name: 'Display',
    copy: 'The page finds its scale.',
    size: '2.5rem',
    leading: '1.05',
    measure: '16ch',
    start: 0.3,
    end: 0.42,
  },
  {
    id: 'section',
    name: 'Section',
    copy: 'One step down from display.',
    size: '1.5rem',
    leading: '1.25',
    measure: '28ch',
    start: 0.38,
    end: 0.5,
  },
  {
    id: 'body',
    name: 'Body',
    copy: 'Body copy stays on a measure you can read in one pass.',
    size: '1rem',
    leading: '1.55',
    measure: '62ch',
    start: 0.46,
    end: 0.56,
  },
  {
    id: 'mono',
    name: 'Mono',
    copy: '0.8125rem, 1.45 leading, 48ch measure',
    size: '0.8125rem',
    leading: '1.45',
    measure: '48ch',
    start: 0.52,
    end: 0.6,
  },
] as const;

const SWATCHES = [
  { id: 'canvas', name: 'Canvas', token: '--bg-canvas', start: 0.5, seatEnd: 0.62, wipeEnd: 0.68 },
  { id: 'surface', name: 'Surface', token: '--bg-surface', start: 0.54, seatEnd: 0.66, wipeEnd: 0.72 },
  { id: 'ink', name: 'Ink', token: '--ink-primary', start: 0.58, seatEnd: 0.7, wipeEnd: 0.76 },
  { id: 'lin', name: 'Lin', token: '--agent-lin', start: 0.62, seatEnd: 0.74, wipeEnd: 0.8 },
  { id: 'maren', name: 'Maren', token: '--agent-maren', start: 0.66, seatEnd: 0.78, wipeEnd: 0.85 },
] as const;

const THEMES: readonly { id: ThemeName; label: string }[] = [
  { id: 'paper', label: 'Studio Paper' },
  { id: 'blueprint', label: 'Drafting Blueprint' },
  { id: 'graphite', label: 'Warm Graphite' },
];

function scrub(progress: number, start: number, end: number): number {
  return easeOutQuint(remap(start, end, 0, 1, progress));
}

function visibleText(full: string, amount: number): string {
  return sliceTextByProgress(full, amount);
}

function setBuilt(el: HTMLElement, built: boolean): void {
  if (built) el.setAttribute('data-built', 'true');
  else el.removeAttribute('data-built');
}

function isTheme(value: string | undefined): value is ThemeName {
  return value === 'paper' || value === 'blueprint' || value === 'graphite';
}

const tracks: readonly AgentTrack[] = [
  {
    agentId: 'lin',
    keyframes: [
      {
        at: 0.04,
        targetId: 'tokens-specimen',
        anchor: 'top-left',
        action: 'move',
        label: 'Start the specimen frame',
      },
      {
        at: 0.16,
        targetId: 'tokens-specimen',
        anchor: 'bottom-right',
        offsetX: -4,
        offsetY: -4,
        action: 'drag',
        label: 'Lock specimen edges',
        marqueeTargetId: 'tokens-specimen',
        snapAxis: 'both',
      },
      {
        at: 0.22,
        targetId: 'tokens-palette',
        anchor: 'top-left',
        action: 'move',
        label: 'Start the palette frame',
      },
      {
        at: 0.3,
        targetId: 'tokens-palette',
        anchor: 'bottom-right',
        action: 'click',
        label: 'Lock palette edges',
        marqueeTargetId: 'tokens-palette',
        snapAxis: 'both',
      },
    ],
  },
  {
    agentId: 'maren',
    keyframes: [
      {
        at: 0.24,
        targetId: 'tokens-heading',
        anchor: 'left-mid',
        action: 'type',
        label: 'Type the heading',
      },
      {
        at: 0.36,
        targetId: 'tokens-row-display',
        anchor: 'left-mid',
        action: 'type',
        label: 'Type the display line',
      },
      {
        at: 0.46,
        targetId: 'tokens-row-section',
        anchor: 'left-mid',
        action: 'type',
        label: 'Type the section line',
      },
      {
        at: 0.54,
        targetId: 'tokens-row-body',
        anchor: 'left-mid',
        action: 'type',
        label: 'Type the body line',
      },
      {
        at: 0.6,
        targetId: 'tokens-row-mono',
        anchor: 'left-mid',
        action: 'type',
        label: 'Type the mono line',
      },
    ],
  },
  {
    agentId: 'kaito',
    keyframes: [
      {
        at: 0.82,
        targetId: 'tokens-theme-switcher',
        anchor: 'left-mid',
        action: 'move',
        label: 'Approach the theme switcher',
      },
      {
        at: 0.9,
        targetId: 'tokens-theme-paper',
        anchor: 'center',
        action: 'click',
        label: 'Arm Studio Paper',
      },
      {
        at: 0.96,
        targetId: 'tokens-theme-blueprint',
        anchor: 'center',
        action: 'click',
        label: 'Arm Drafting Blueprint',
      },
    ],
  },
  {
    agentId: 'sora',
    keyframes: [
      {
        at: 0.52,
        targetId: 'tokens-swatch-canvas',
        anchor: 'center',
        action: 'drag',
        label: 'Seat the canvas swatch',
      },
      {
        at: 0.62,
        targetId: 'tokens-swatch-surface',
        anchor: 'center',
        action: 'drag',
        label: 'Seat the surface swatch',
      },
      {
        at: 0.7,
        targetId: 'tokens-swatch-ink',
        anchor: 'center',
        action: 'drag',
        label: 'Seat the ink swatch',
      },
      {
        at: 0.78,
        targetId: 'tokens-swatch-lin',
        anchor: 'center',
        action: 'polish',
        label: 'Seat the Lin swatch',
      },
      {
        at: 0.85,
        targetId: 'tokens-swatch-maren',
        anchor: 'center',
        action: 'polish',
        label: 'Wipe the palette solid',
      },
    ],
  },
  {
    agentId: 'devon',
    keyframes: [
      {
        at: 0.88,
        targetId: 'tokens-theme-switcher',
        anchor: 'right-mid',
        action: 'verify',
        label: 'Verify the theme switcher',
      },
      {
        at: 0.94,
        targetId: 'tokens-theme-graphite',
        anchor: 'center',
        action: 'verify',
        label: 'Check Warm Graphite',
      },
      {
        at: 0.99,
        targetId: 'tokens-theme-switcher',
        anchor: 'bottom-mid',
        action: 'verify',
        label: 'Theme switcher is live',
      },
    ],
  },
];

export const tokensSection: SectionModule = {
  id: 'tokens',
  title: 'Type & tokens',
  mount(container, hooks: AppHooks) {
    const stage = document.createElement('section');
    stage.className = 'scroll-stage tokens-stage';
    stage.id = 'tokens';
    stage.setAttribute('aria-labelledby', 'tokens-heading');

    const tierMarkup = TIERS.map(
      (tier, index) => `
        <button
          type="button"
          class="type-row${index === 0 ? ' is-selected' : ''}"
          data-build-id="tokens-row-${tier.id}"
          data-tier="${tier.id}"
          aria-pressed="${index === 0 ? 'true' : 'false'}"
        >
          <span class="type-row-name">${tier.name}</span>
          <span class="type-sample" data-build-id="tokens-sample-${tier.id}">${tier.copy}</span>
          <span class="type-notes">
            <span class="type-note" data-note="size"><span class="type-note-key">Size</span> ${tier.size}</span>
            <span class="type-note" data-note="leading"><span class="type-note-key">Line height</span> ${tier.leading}</span>
            <span class="type-note" data-note="measure"><span class="type-note-key">Measure</span> ${tier.measure}</span>
          </span>
        </button>
      `,
    ).join('');

    const swatchMarkup = SWATCHES.map(
      (swatch) => `
        <div class="token-slot" data-build-id="tokens-slot-${swatch.id}">
          <div
            class="token-swatch"
            data-build-id="tokens-swatch-${swatch.id}"
            data-token="${swatch.id}"
            style="--chip: var(${swatch.token})"
          ></div>
          <div class="token-meta">
            <span class="token-name">${swatch.name}</span>
            <span class="token-var">${swatch.token}</span>
          </div>
        </div>
      `,
    ).join('');

    const themeMarkup = THEMES.map(
      (theme) => `
        <button
          type="button"
          class="theme-btn"
          role="radio"
          data-build-id="tokens-theme-${theme.id}"
          data-theme="${theme.id}"
          aria-checked="false"
        >${theme.label}</button>
      `,
    ).join('');

    stage.innerHTML = `
      <div class="stage-sticky">
        <div class="container tokens-studio">
          <h2 id="tokens-heading" class="tokens-heading" data-build-id="tokens-heading" aria-label="${HEADING}">${HEADING}</h2>
          <div class="tokens-layout">
            <div class="tokens-pane tokens-specimen" data-build-id="tokens-specimen" style="--shift-x: -18px">
              <div class="type-list">${tierMarkup}</div>
            </div>
            <div class="tokens-pane tokens-palette" data-build-id="tokens-palette" style="--shift-x: 18px">
              <div class="palette-slots">${swatchMarkup}</div>
              <div class="theme-block">
                <p id="tokens-theme-caption" class="theme-caption" data-build-id="tokens-theme-caption">Surface theme</p>
                <div
                  class="theme-switcher"
                  data-build-id="tokens-theme-switcher"
                  role="radiogroup"
                  aria-labelledby="tokens-theme-caption"
                >
                  ${themeMarkup}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    container.appendChild(stage);

    const heading = stage.querySelector<HTMLElement>('[data-build-id="tokens-heading"]')!;
    const specimen = stage.querySelector<HTMLElement>('[data-build-id="tokens-specimen"]')!;
    const palette = stage.querySelector<HTMLElement>('[data-build-id="tokens-palette"]')!;
    const switcher = stage.querySelector<HTMLElement>('[data-build-id="tokens-theme-switcher"]')!;
    const rows = TIERS.map((tier) => ({
      tier,
      row: stage.querySelector<HTMLElement>(`[data-build-id="tokens-row-${tier.id}"]`)!,
      sample: stage.querySelector<HTMLElement>(`[data-build-id="tokens-sample-${tier.id}"]`)!,
    }));
    const swatchEls = SWATCHES.map((swatch) => ({
      swatch,
      el: stage.querySelector<HTMLElement>(`[data-build-id="tokens-swatch-${swatch.id}"]`)!,
    }));
    const themeButtons = [...stage.querySelectorAll<HTMLButtonElement>('.theme-btn')];

    const abort = new AbortController();
    const { signal } = abort;

    function syncTheme(theme: ThemeName): void {
      themeButtons.forEach((button) => {
        button.setAttribute('aria-checked', button.dataset.theme === theme ? 'true' : 'false');
      });
    }

    function selectRow(selected: HTMLElement): void {
      rows.forEach(({ row }) => {
        const on = row === selected;
        row.classList.toggle('is-selected', on);
        row.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    rows.forEach(({ row }) => {
      row.addEventListener('click', () => selectRow(row), { signal });
    });

    themeButtons.forEach((button, index) => {
      button.addEventListener(
        'click',
        () => {
          const theme = button.dataset.theme;
          if (isTheme(theme)) hooks.setTheme(theme);
        },
        { signal },
      );
      button.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
            return;
          }
          event.preventDefault();
          const dir = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
          const next = themeButtons[(index + dir + themeButtons.length) % themeButtons.length];
          next?.focus();
          next?.click();
        },
        { signal },
      );
    });

    syncTheme(hooks.getState().theme);

    let lastProgress = 0;
    let lastReduced = hooks.getState().reducedMotion;
    const unsubscribe = hooks.onStateChange((state) => {
      syncTheme(state.theme);
      if (state.reducedMotion !== lastReduced) {
        lastReduced = state.reducedMotion;
        apply(lastProgress, state.reducedMotion);
      }
    });

    function apply(progress: number, reducedMotion: boolean): void {
      const p = reducedMotion ? 1 : progress;
      lastProgress = progress;

      specimen.style.setProperty('--lock', scrub(p, 0, 0.22).toFixed(4));
      palette.style.setProperty('--lock', scrub(p, 0.06, 0.3).toFixed(4));

      heading.textContent = visibleText(HEADING, scrub(p, 0.22, 0.36));

      rows.forEach(({ tier, sample }) => {
        sample.textContent = visibleText(tier.copy, scrub(p, tier.start, tier.end));
      });

      swatchEls.forEach(({ swatch, el }) => {
        el.style.setProperty('--seat', scrub(p, swatch.start, swatch.seatEnd).toFixed(4));
        el.style.setProperty('--wipe', scrub(p, Math.max(swatch.start, swatch.seatEnd - 0.02), swatch.wipeEnd).toFixed(4));
      });
      palette.style.setProperty('--solid', scrub(p, 0.6, 0.85).toFixed(4));

      const armed = scrub(p, 0.8, 1);
      switcher.style.setProperty('--armed', armed.toFixed(4));
      const built = armed > 0.62;
      stage.querySelectorAll<HTMLElement>('[data-build-id]').forEach((node) => setBuilt(node, built));
    }

    function onProgress(progress: number, ctx: SectionUpdateContext): void {
      lastReduced = ctx.reducedMotion;
      apply(progress, ctx.reducedMotion);
    }

    const reducedAtMount =
      hooks.getState().reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    apply(reducedAtMount ? 1 : 0, reducedAtMount);

    return {
      sectionId: 'tokens',
      title: 'Type & tokens',
      index: 2,
      trackEl: stage,
      tracks,
      onProgress,
      destroy() {
        unsubscribe();
        abort.abort();
        stage.remove();
      },
    };
  },
};
