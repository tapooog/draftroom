import '../styles/extra-sections.css';
import type { AppHooks, AppState } from '../types/choreography';

export interface ChapterItem {
  id: string;
  title: string;
  index: number;
}

export class ChapterRail {
  private readonly navEl: HTMLElement;
  private readonly buttons: HTMLButtonElement[] = [];
  private readonly unsubscribe: () => void;
  private readonly abort = new AbortController();

  constructor(
    private readonly container: HTMLElement,
    private readonly chapters: readonly ChapterItem[],
    private readonly hooks: AppHooks,
  ) {
    this.navEl = document.createElement('nav');
    this.navEl.className = 'chapter-rail';
    this.navEl.setAttribute('aria-label', 'Page sections');

    const list = document.createElement('ol');
    list.className = 'chapter-rail-list';

    for (const chapter of this.chapters) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chapter-rail-btn';
      button.dataset.sectionId = chapter.id;
      button.dataset.index = String(chapter.index);
      button.setAttribute('aria-label', `Jump to ${chapter.title}`);

      const label = document.createElement('span');
      label.className = 'chapter-rail-label';
      label.textContent = chapter.title;

      const tick = document.createElement('span');
      tick.className = 'chapter-rail-tick';
      tick.setAttribute('aria-hidden', 'true');

      button.append(label, tick);
      item.appendChild(button);
      list.appendChild(item);
      this.buttons.push(button);
    }

    this.navEl.appendChild(list);
    this.container.appendChild(this.navEl);

    this.navEl.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLButtonElement>('[data-section-id]');
        if (!btn) return;
        const id = btn.dataset.sectionId;
        if (id) this.hooks.scrollToSection(id);
      },
      { signal: this.abort.signal },
    );

    this.unsubscribe = this.hooks.onStateChange((state) => this.render(state));
    this.render(this.hooks.getState());
  }

  private render(state: AppState): void {
    const activeIdx = state.activeSectionIndex;
    for (const btn of this.buttons) {
      const idx = Number(btn.dataset.index ?? '-1');
      if (idx === activeIdx) {
        btn.setAttribute('aria-current', 'step');
        btn.dataset.state = 'active';
      } else {
        btn.removeAttribute('aria-current');
        btn.dataset.state = idx < activeIdx ? 'done' : 'pending';
      }
    }
  }

  destroy(): void {
    this.abort.abort();
    this.unsubscribe();
    this.navEl.remove();
  }
}
