import type { PocketNarrationClip, PocketWorldId } from '../world/pocket/types';
import type { NarrationPlayer } from './NarrationPlayer';

/** Only the Lagoon runs an independent music session. The other destinations
 * keep the already decoded museum score, including its live mix and ducking. */
export function hasPocketScore(id: PocketWorldId | null): boolean {
  return id === 'W01';
}

/** Entry prompts and pending loads also notify the host. Only committed
 * transitions should stop a voice or begin a new set of once-per-stay cues. */
export class PocketAudio {
  private current: PocketWorldId | null = null;
  private readonly visited = new Set<PocketWorldId>();
  private readonly spoken = new Set<string>();
  private last: string | null = null;

  constructor(private readonly voice: Pick<NarrationPlayer, 'stop' | 'registerClip' | 'play'>) {}

  sync(id: PocketWorldId | null): void {
    if (id === this.current) return;
    this.voice.stop();
    this.current = id;
    this.spoken.clear();
    this.last = null;
    if (!id) return;
    // These three factories supply their own recorded arrival and story cues.
    if (id === 'W01' || id === 'W02' || id === 'W09') return;
    this.say(this.visited.has(id) ? 'pkt-07' : 'pkt-03');
    this.visited.add(id);
  }

  cue(clip: PocketNarrationClip): void {
    if (!this.current || this.spoken.has(clip.id)) return;
    this.voice.registerClip(clip);
    this.say(clip.id);
  }

  replay(): void {
    if (this.last) void this.voice.play(this.last);
  }

  private say(id: string): void {
    this.last = id;
    this.spoken.add(id);
    void this.voice.play(id);
  }
}
