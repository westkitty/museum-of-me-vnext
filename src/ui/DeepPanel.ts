import { Panel } from './Panel';
import { el } from './dom';
import { EXHIBITS_BY_ID } from '../content/collection.generated';
import { museumLink } from '../content/collectionLinks';
import type { Journal } from '../state/Journal';
import { lecternCards } from '../content/lecternCards';
import { exhibitReading, type ExhibitReadingContext } from './ExhibitReading';

/** Interpretation layer 3, including project history and source references. */
export class DeepPanel extends Panel {
  private exhibitId: string | null = null;
  private lecternPage: number | null = null;

  private readonly readToEndListeners = new Set<() => void>();
  private readToEndFired = false;

  constructor(
    private readonly journal: Journal,
    private readonly guideTo?: (exhibitId: string) => void,
    private readonly locate?: ExhibitReadingContext['locate'],
  ) {
    super('deep', 'Exhibit', 'Deeper reading');
    // "Read to the end": a reading long enough to scroll, scrolled to its bottom (once per reading).
    this.content.addEventListener('scroll', () => {
      const c = this.content;
      if (this.readToEndFired || c.scrollHeight <= c.clientHeight + 40) return;
      if (c.scrollTop + c.clientHeight >= c.scrollHeight - 8) {
        this.readToEndFired = true;
        for (const fn of [...this.readToEndListeners]) fn();
      }
    }, { passive: true });
  }

  onReadToEnd(fn: () => void): () => void {
    this.readToEndListeners.add(fn);
    return () => this.readToEndListeners.delete(fn);
  }

  openFor(exhibitId: string): void {
    this.exhibitId = exhibitId;
    this.readToEndFired = false;
    this.lecternPage = null;
    if (!this.isOpen) {
      this.open();
      return;
    }
    // Already open (a related room or a connection was chosen inside the
    // reading): open() is a no-op then, so rebuild in place, start the new
    // reading at its top and keep focus inside the dialog.
    this.render();
    this.body.scrollTop = 0;
    this.content.scrollTop = 0;
    this.body.focus();
  }

  protected render(): void {
    const record = this.exhibitId ? EXHIBITS_BY_ID.get(this.exhibitId) : undefined;
    if (!record) {
      this.setContent(el('p', { text: 'That exhibit is not part of this collection.' }));
      return;
    }
    this.setHeading(record.title, record.copy.subtitle);
    if (this.lecternPage !== null) {
      const cards = lecternCards(record.copy);
      const page = this.lecternPage;
      const card = cards[page];
      if (!card) return;
      const heading = el('h3', { text: card.heading, tabindex: '-1' });
      const turn = (next: number | null) => {
        this.lecternPage = next;
        this.render();
        this.body.scrollTop = 0;
        this.content.scrollTop = 0;
        this.body.querySelector<HTMLElement>('[data-lectern-focus]')?.focus();
      };
      heading.setAttribute('data-lectern-focus', '');
      this.setContent(el('section', { class: 'exhibit-lectern-card', 'aria-label': 'Large-print lectern' },
        el('p', { text: 'Card ' + (page + 1) + ' of ' + cards.length }),
        heading,
        el('p', { class: 'exhibit-lectern-card__copy', text: card.text }),
        el('div', { class: 'exhibit-reading__actions' },
          page > 0 && el('button', { class: 'panel__close', type: 'button', text: 'Previous card', onclick: () => turn(page - 1) }),
          page < cards.length - 1 && el('button', { class: 'panel__close', type: 'button', text: 'Next card', onclick: () => turn(page + 1) }),
          el('button', { class: 'panel__close', type: 'button', text: 'Back to full reading', onclick: () => turn(null) }),
        ),
      ));
      return;
    }
    const bookmarked = this.journal.bookmarks().some((entry) => entry.exhibitId === record.id);
    const actions = el('div', { class: 'exhibit-reading__actions' },
      el('button', { type: 'button', class: 'panel__close', text: 'Open large-print lectern', 'data-lectern-focus': '',
        onclick: () => { this.lecternPage = 0; this.render(); this.body.scrollTop = 0; this.content.scrollTop = 0;
          this.body.querySelector<HTMLElement>('[data-lectern-focus]')?.focus(); } }),
      this.guideTo && el('button', { type: 'button', class: 'panel__close', text: 'Guide me there', onclick: () => {
        this.close();
        this.guideTo?.(record.id);
      } }),
      el('a', { href: museumLink({ exhibit: record.id }), text: 'Open shareable exhibit page' }),
      el('button', {
        class: 'panel__close', type: 'button', text: bookmarked ? 'Remove bookmark' : 'Bookmark this exhibit',
        onclick: (event: Event) => {
          const on = this.journal.toggleBookmark(record.id);
          (event.currentTarget as HTMLButtonElement).textContent = on ? 'Remove bookmark' : 'Bookmark this exhibit';
        },
      }),
    );
    this.setContent(...exhibitReading(record, actions, {
      locate: this.locate,
      openExhibit: (id) => this.openFor(id),
    }));
  }
}
