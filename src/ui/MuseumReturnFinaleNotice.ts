import { el } from './dom';
import type { FinaleFrame } from '../world/pocket/MuseumReturnFinale';
import './museum-return-finale.css';

/** Non-interactive, nonmodal layer; never requests focus or captures controls. */
export class MuseumReturnFinaleNotice {
  readonly root: HTMLElement;
  private readonly label: HTMLElement;
  private frame: FinaleFrame | null = null;

  constructor() {
    this.label = el('strong', { class: 'museum-return-finale__label' });
    this.root = el('aside', { class: 'museum-return-finale', 'aria-hidden': 'true' },
      el('span', { class: 'museum-return-finale__kicker', text: 'The Museum remembers' }),
      this.label);
    this.root.hidden = true;
  }

  setFrame(frame: FinaleFrame | null): void {
    if (this.frame === frame) return;
    this.frame = frame;
    this.root.hidden = frame === null;
    if (!frame) return;
    this.root.dataset.phase = frame.phase;
    this.label.textContent = frame.label;
  }

  dispose(): void {
    this.root.remove();
  }
}
