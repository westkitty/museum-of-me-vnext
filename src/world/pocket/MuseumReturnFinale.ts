import type { Passport, PassportExitOutcome } from '../../state/Passport';
import { hasAllElevenCompleted, PROTECTED_QUIET_ZONES } from '../../next50/livingMuseumCatalog';
import { FinaleConductor, type FinaleSchedule } from '../../next50/worldLabsA';

const COMPLETE_TITLE = 'The Eleventh Wonder';
const QUIET_FRAME: FinaleFrame = { phase: 'quiet', label: COMPLETE_TITLE };
const CLIMAX_FRAME: FinaleFrame = { phase: 'climax', label: COMPLETE_TITLE };
const QUIET_HOLD_SEC = 5;

export interface FinaleFrame {
  readonly phase: 'cue' | 'climax' | 'quiet';
  readonly label: string;
}

export function completedFinaleTitle(passport: Passport): string | null {
  return hasAllElevenCompleted(passport) ? COMPLETE_TITLE : null;
}

export function isFinaleQuietPlace(x: number, y: number, z: number): boolean {
  return PROTECTED_QUIET_ZONES.some(({ center, radius }) =>
    Math.hypot(x - center[0], y - center[1], z - center[2]) <= radius);
}

/** A one-shot visitor ceremony derived from Passport; no second save or listener. */
export class MuseumReturnFinale {
  private schedule: FinaleSchedule | null = null;
  private cueFrames: readonly FinaleFrame[] = [];
  private returnPresented = false;
  private quiet = false;
  private elapsed = 0;

  constructor(private readonly passport: Passport) {}

  get active(): boolean { return this.schedule !== null; }

  beginAfterReturn(outcome: PassportExitOutcome, quiet: boolean): FinaleFrame | null {
    if (this.returnPresented || (!outcome.stampEarned && !outcome.bonusCompleted)
      || !completedFinaleTitle(this.passport)) return null;
    this.returnPresented = true;
    this.schedule = new FinaleConductor(this.passport).schedule;
    this.cueFrames = this.schedule.cues.map(({ approvedName }) => ({ phase: 'cue', label: approvedName }));
    this.quiet = quiet;
    this.elapsed = 0;
    return this.currentFrame();
  }

  advance(dt: number, quiet: boolean): FinaleFrame | null {
    if (!this.schedule) return null;
    if (quiet && !this.quiet) {
      this.quiet = true;
      this.elapsed = 0;
      return QUIET_FRAME;
    }
    if (Number.isFinite(dt) && dt > 0) this.elapsed += dt;
    return this.currentFrame();
  }

  /** Reuse the UI's own Passport subscription. A complete-to-complete sync
   * must not replay a celebration, but losing the achievement allows earning
   * it again after an explicit reset or restoration of incomplete progress. */
  syncPassport(): boolean {
    if (!this.returnPresented || completedFinaleTitle(this.passport)) return false;
    this.returnPresented = false;
    this.cancel();
    return true;
  }

  cancel(): void {
    this.schedule = null;
    this.cueFrames = [];
  }

  private currentFrame(): FinaleFrame | null {
    const schedule = this.schedule;
    if (!schedule) return null;
    if (this.elapsed >= (this.quiet ? QUIET_HOLD_SEC : schedule.totalDurationSec)) {
      this.cancel();
      return null;
    }
    if (this.quiet) return QUIET_FRAME;
    if (this.elapsed >= schedule.climaxWindowSec[0]) return CLIMAX_FRAME;
    // The cadence overlaps world cues; the latest beat alone owns the text.
    // Hold the final beat through the brief lead-in to the climax.
    for (let i = schedule.cues.length - 1; i >= 0; i--) {
      if (this.elapsed >= schedule.cues[i].startSec) return this.cueFrames[i];
    }
    return null;
  }
}
