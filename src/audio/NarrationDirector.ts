// Decides when a narrator line plays. Pure rules: no audio, no DOM, no three.js.
//
// The museum reports what the visitor is doing (a snapshot several times a
// second, plus one-shot events); the director picks at most one line and hands
// it to the speaker (NarrationPlayer). Rules from the narrator plan and the
// owner's addendum:
// - one narrator museum-wide: nothing starts while a line is loading or speaking;
// - at least `gap` seconds between line starts;
// - place lines wait for the dwell time and only speak soon after arriving;
// - the visitor's own actions are answered without the gap: an action during a line waits
//   for it to end (at most `eventHold`), then has `eventTtl`; ambient lines keep the gap;
// - nothing else is queued: an event that cannot be said in time is dropped,
//   and follow-up lines expire, so a stale line never plays after the visitor moved on;
// - each line plays once per visit, and counts as heard only when delivered
//   (audio played, or its caption was shown); an interrupted line may play later.

import type { FacingTarget, NarrationEntry, NarrationEvent, NarrationPlace, NarrationTrigger, VisitRule } from '../content/narrationScript';
import type { WingId } from '../content/types';

export interface NarrationSnapshot {
  /** Seconds, monotonic. */
  readonly now: number;
  readonly places: ReadonlySet<NarrationPlace>;
  /** Camera pitch in radians (positive looks up). */
  readonly pitch: number;
  /** Movement input held this tick. */
  readonly moving: boolean;
  /** Angle (degrees) and distance from the visitor to each facing target. */
  readonly facing: Readonly<Partial<Record<FacingTarget, { readonly angleDeg: number; readonly distance: number }>>>;
  readonly rotundaCentreDistance: number | null;
  /** Wing of the exhibit in interaction reach, when the visitor is in that wing. */
  readonly wingExhibit: WingId | null;
  /** Seconds the visitor has pressed to move without getting anywhere. */
  readonly stuckSeconds: number;
  /** Hot dogs served this visit. */
  readonly serves: number;
  /** A film is playing: the narrator stays silent (events still expire). */
  readonly filmPlaying?: boolean;
  /** Degrees swept around a place's centre during the current stay. */
  readonly loops?: Readonly<Partial<Record<NarrationPlace, number>>>;
  /** In a wing: how far along, 0 at the rotunda end to 1 at the far end. */
  readonly wingProgress?: number | null;
  /** The visitor's reduced-motion preference. */
  readonly reducedMotion?: boolean;
  /** How the visitor is moving and looking. */
  readonly inputMode?: 'touch' | 'keyboard';
  /** Seconds since the visitor last did anything in the foreground. */
  readonly idleSeconds?: number;
  /** A menu or panel holds the visitor's input. */
  readonly uiOpen?: boolean;
  /** The exhibit in interaction reach, if any. */
  readonly focusExhibit?: string | null;
}

export interface NarrationSpeaker {
  /** True when the line has a caption (and so can be said) in this build. */
  has(id: string): boolean;
  say(id: string): Promise<{ readonly audio: string; readonly captioned: boolean } | null>;
  readonly isSpeaking: boolean;
}

/** What persists between visits. */
export interface NarrationMemoryState {
  visits: number;
  lastActiveAt: number | null;
  seen: string[];
  lastLeft: Record<string, number>;
}

export interface NarrationMemoryStore {
  load(): NarrationMemoryState | null;
  save(state: NarrationMemoryState): void;
}

export interface NarrationDirectorOptions {
  readonly gap?: number;
  readonly dwell?: number;
  readonly eventTtl?: number;
  /** Longest an event waits for a speaking line to finish. */
  readonly eventHold?: number;
  /** Pause after a line ends before a reply to the visitor's action. */
  readonly breath?: number;
  readonly entryWindow?: number;
  readonly returnAfter?: number;
  readonly followUpTtl?: number;
  /** Wall clock in ms, for the between-visit memory. */
  readonly wallClock?: () => number;
}

export interface NarrationDecision {
  readonly at: number;
  readonly id: string;
  readonly result: 'said' | 'dropped';
  readonly outcome?: string;
  readonly reason?: string;
}

const UP = 0.6;
const DOWN = -0.5;

interface PlaceState { enteredAt: number; entriesThisVisit: number; firstEver: boolean; isReturn: boolean }

export class NarrationDirector {
  private readonly gap: number;
  private readonly dwell: number;
  private readonly eventTtl: number;
  private readonly eventHold: number;
  private readonly breath: number;
  private readonly entryWindow: number;
  private readonly returnAfter: number;
  private readonly followUpTtl: number;
  private readonly wallClock: () => number;
  private readonly memory: NarrationMemoryState;

  private readonly heard = new Set<string>();
  private readonly deliveredAt = new Map<string, number>();
  /** How each delivered line went ('played', 'muted', …), and the order lines were delivered in. */
  private readonly deliveredHow = new Map<string, string>();
  private deliveredCount = 0;
  private readonly deliveredIndex = new Map<string, number>();
  private readonly placesAt = new Map<string, string>();
  private lastIdleAt = -Infinity;
  /** The last line delivered (what the replay key repeats), and a replay waiting for ctl-20 to finish. */
  private lastSaid: string | null = null;
  private pendingReplay: { id: string; at: number } | null = null;
  private lastResumeAt = -Infinity;
  private currentPlaces = '';
  private readonly eventCounts = new Map<NarrationEvent, number>();
  private readonly pendingEvents: { event: NarrationEvent; nth: number; at: number }[] = [];
  private readonly leaves: { place: NarrationPlace; at: number; afterServe: boolean }[] = [];
  private readonly here = new Map<NarrationPlace, PlaceState>();
  private readonly placeEntriesThisVisit = new Map<NarrationPlace, number>();
  private readonly wingsThisVisit = new Set<WingId>();
  private readonly holds = new Map<string, number>();
  private lastStart = -Infinity;
  private lastEnd = -Infinity;
  private wasSpeaking = false;
  private busy = false;
  private arrivedAt: number | null = null;
  private visitNumber = 0;
  private daysAway: number | null = null;
  private stillSince: number | null = null;
  private servesAtCartEntry = 0;
  readonly decisions: NarrationDecision[] = [];

  constructor(
    private readonly script: readonly NarrationEntry[],
    private readonly speaker: NarrationSpeaker,
    private readonly store: NarrationMemoryStore,
    options: NarrationDirectorOptions = {},
  ) {
    this.gap = options.gap ?? 8;
    this.dwell = options.dwell ?? 1.5;
    this.eventTtl = options.eventTtl ?? 2.5;
    this.eventHold = options.eventHold ?? 6;
    this.breath = options.breath ?? 1;
    this.entryWindow = options.entryWindow ?? 20;
    this.returnAfter = options.returnAfter ?? 120;
    this.followUpTtl = options.followUpTtl ?? 6;
    this.wallClock = options.wallClock ?? (() => Date.now());
    const loaded = store.load();
    this.memory = loaded ? { visits: loaded.visits | 0, lastActiveAt: loaded.lastActiveAt ?? null, seen: [...(loaded.seen ?? [])], lastLeft: { ...(loaded.lastLeft ?? {}) } }
      : { visits: 0, lastActiveAt: null, seen: [], lastLeft: {} };
  }

  get visit(): { readonly number: number; readonly daysAway: number | null } {
    return { number: this.visitNumber, daysAway: this.daysAway };
  }

  /** The visitor has entered the museum (the welcome is dismissed). Starts this visit. */
  arrive(now: number): void {
    if (this.arrivedAt !== null) return;
    this.arrivedAt = now;
    const wall = this.wallClock();
    this.daysAway = this.memory.lastActiveAt === null ? null : (wall - this.memory.lastActiveAt) / 86_400_000;
    this.memory.visits += 1;
    this.visitNumber = this.memory.visits;
    this.memory.lastActiveAt = wall;
    this.store.save(this.memory);
    // Places the visitor stood in before entering count from now, so their lines get a fair window.
    for (const st of this.here.values()) st.enteredAt = now;
    this.report('arrival', now);
  }

  /**
   * The replay key. Never over another line. The first press says ctl-20 and then the last
   * line again; later presses say the last line again. Nothing happens if nothing was said yet.
   */
  requestReplay(now: number): void {
    if (this.arrivedAt === null || this.busy || this.speaker.isSpeaking || !this.lastSaid) return;
    if (!this.heard.has('ctl-20') && this.speaker.has('ctl-20')) {
      this.pendingReplay = { id: this.lastSaid, at: now };
      this.say('ctl-20', now);
      return;
    }
    this.sayAgain(this.lastSaid, now);
  }

  private sayAgain(id: string, now: number): void {
    this.busy = true;
    this.lastStart = now;
    void this.speaker.say(id).then(() => { this.busy = false; }, () => { this.busy = false; });
    this.decisions.push({ at: now, id, result: 'said', outcome: 'replay' });
  }

  report(event: NarrationEvent, now: number): void {
    const nth = (this.eventCounts.get(event) ?? 0) + 1;
    this.eventCounts.set(event, nth);
    this.pendingEvents.push({ event, nth, at: now });
  }

  /** Call several times a second with the visitor's current state. */
  update(s: NarrationSnapshot): void {
    const speaking = this.busy || this.speaker.isSpeaking;
    if (this.wasSpeaking && !speaking) this.lastEnd = s.now;
    this.wasSpeaking = speaking;
    this.track(s);
    this.expire(s.now, speaking);
    const quietCinema = s.places.has('cinema') && !s.filmPlaying;
    this.held('quiet-cinema', quietCinema, s.now, 0);
    if (this.arrivedAt === null || speaking || s.filmPlaying) return;
    // The replay asked for with the first L press follows ctl-20, or is dropped if it waited too long.
    if (this.pendingReplay) {
      const pending = this.pendingReplay;
      if (s.now - pending.at > 15) this.pendingReplay = null;
      else if (s.now - this.lastEnd >= this.breath) { this.pendingReplay = null; this.sayAgain(pending.id, s.now); return; }
      else return;
    }
    // The visitor's own actions (events) come first and are not held back by the gap:
    // they need only a short breath after the last line ends. Ambient lines keep the gap.
    if (s.now - this.lastEnd >= this.breath) {
      const action = this.firstEligible(s, true);
      if (action) { this.say(action, s.now); return; }
    }
    if (s.now - this.lastStart < this.gap) return;
    // A follow-up due within the gap keeps its slot: other non-event lines wait for it.
    const pick = this.followUpDueSoon(s.now) ? this.firstEligibleFollowUp(s) : this.firstEligible(s, false);
    if (pick) this.say(pick, s.now);
  }

  /**
   * The tab was hidden and is back. Nothing from before is said late: pending events and
   * leavings are dropped, look/face and stay timers restart, places count as already entered
   * (so no "entering" line), and the gap restarts. The tab-return line itself is reported after this.
   */
  resumeAfterAbsence(now: number): void {
    this.pendingEvents.length = 0;
    this.leaves.length = 0;
    this.holds.clear();
    this.stillSince = null;
    // Time away does not count as time in a place: stays restart, and no "entering" line plays.
    for (const st of this.here.values()) st.enteredAt = now - this.entryWindow - 0.01;
    this.lastStart = now;
    this.lastEnd = now;
    this.lastResumeAt = now;
  }

  /**
   * The context of a pending action has ended (its panel closed, say): a reply that has
   * not started yet no longer belongs to what the visitor is doing, so it is dropped.
   */
  retract(event: NarrationEvent, now: number): void {
    for (let i = this.pendingEvents.length - 1; i >= 0; i--) {
      const p = this.pendingEvents[i];
      if (p.event !== event) continue;
      this.pendingEvents.splice(i, 1);
      const wanting = this.script.find((e) => 'trigger' in e && e.trigger?.kind === 'event' && e.trigger.event === event
        && (e.trigger.nth === undefined || p.nth >= e.trigger.nth) && !this.heard.has(e.id));
      if (wanting) this.decisions.push({ at: now, id: wanting.id, result: 'dropped', reason: 'no longer relevant' });
    }
  }

  /** An event is live for `eventTtl`; while a line is speaking it waits, but never more than `eventHold` in all. */
  private eventLive(at: number, now: number): boolean {
    if (this.wasSpeaking) return now - at <= this.eventHold;
    const from = Math.max(at, Math.min(this.lastEnd, at + this.eventHold));
    return now - from <= this.eventTtl;
  }

  private followUpDueSoon(now: number): boolean {
    return this.script.some((e) => {
      if (e.status !== 'wired' || e.trigger.kind !== 'after' || this.heard.has(e.id) || !this.speaker.has(e.id)) return false;
      const at = this.deliveredAt.get(e.trigger.line);
      if (at === undefined) return false;
      const due = at + e.trigger.seconds;
      return due - now < this.gap && now <= due + this.followUpTtl;
    });
  }

  private firstEligibleFollowUp(s: NarrationSnapshot): string | null {
    for (const e of this.script) {
      if (e.status !== 'wired' || e.trigger.kind !== 'after' || this.heard.has(e.id) || !this.speaker.has(e.id)) continue;
      if (this.eligible(e.trigger, s)) return e.id;
    }
    return null;
  }

  private firstEligible(s: NarrationSnapshot, events: boolean): string | null {
    // For events, a line tied to a place (sky-05: a star seen from the lighthouse) is
    // considered before the general line for the same event, so the specific one wins there.
    for (const specificFirst of events ? [true, false] : [false]) {
      for (const entry of this.script) {
        if (entry.status !== 'wired' && !(entry.status === 'gated' && entry.trigger)) continue;
        const trigger = entry.trigger!;
        if ((trigger.kind === 'event') !== events) continue;
        if (events && (trigger.kind === 'event' && trigger.place !== undefined) !== specificFirst) continue;
        if (this.heard.has(entry.id) || !this.speaker.has(entry.id)) continue;
        if (this.eligible(trigger, s)) return entry.id;
      }
    }
    return null;
  }

  private say(id: string, now: number): void {
    this.busy = true;
    this.lastStart = now;
    const said = this.script.find((e) => e.id === id);
    if (said && 'trigger' in said && said.trigger?.kind === 'idle') this.lastIdleAt = now;
    // A consumed event is not offered to another line.
    const entry = this.script.find((e) => e.id === id);
    const trigger = entry && 'trigger' in entry ? entry.trigger : null;
    if (trigger?.kind === 'event') {
      const i = this.pendingEvents.findIndex((p) => p.event === trigger.event && (trigger.nth === undefined || p.nth >= trigger.nth));
      if (i >= 0) this.pendingEvents.splice(i, 1);
    }
    if (trigger?.kind === 'leave') {
      const i = this.leaves.findIndex((l) => l.place === trigger.place);
      if (i >= 0) this.leaves.splice(i, 1);
    }
    void this.speaker.say(id).then((outcome) => {
      this.busy = false;
      if (outcome && outcome.audio !== 'interrupted') {
        this.heard.add(id);
        this.deliveredAt.set(id, now);
        this.deliveredHow.set(id, outcome.audio);
        this.deliveredIndex.set(id, ++this.deliveredCount);
        this.placesAt.set(id, this.currentPlaces);
        if (id !== 'ctl-20') this.lastSaid = id;
        this.decisions.push({ at: now, id, result: 'said', outcome: outcome.audio });
      } else {
        this.decisions.push({ at: now, id, result: 'dropped', reason: outcome ? outcome.audio : 'not said' });
      }
    }, () => { this.busy = false; });
  }

  private matchesVisit(rule: VisitRule | undefined): boolean {
    if (!rule) return true;
    const away = this.daysAway !== null && this.daysAway > 7;
    switch (rule) {
      case 'first': return this.visitNumber === 1;
      case 'second': return this.visitNumber === 2 && !away;
      case 'third-plus': return this.visitNumber >= 3 && !away;
      case 'away-7-days': return this.visitNumber >= 2 && away;
    }
  }

  private held(key: string, condition: boolean, now: number, seconds: number): boolean {
    if (!condition) { this.holds.delete(key); return false; }
    if (!this.holds.has(key)) this.holds.set(key, now);
    return now - this.holds.get(key)! >= seconds;
  }

  private eligible(t: NarrationTrigger, s: NarrationSnapshot): boolean {
    const now = s.now;
    switch (t.kind) {
      case 'event':
        if (t.place && !s.places.has(t.place)) return false;
        if (t.withinArrival !== undefined && (this.arrivedAt === null || now - this.arrivedAt > t.withinArrival)) return false;
        if (t.afterCaptionOnly !== undefined) {
          const how = this.deliveredHow.get(t.afterCaptionOnly);
          if (how === undefined || how === 'played') return false;
        }
        // No `nth`: any occurrence while the line is unheard (an occurrence the narrator could not
        // speak over is not queued; the next one is a fresh moment). `nth`: that occurrence or a later one.
        return this.matchesVisit(t.visit)
          && this.pendingEvents.some((p) => p.event === t.event && (t.nth === undefined || p.nth >= t.nth) && this.eventLive(p.at, now));
      case 'place': {
        const st = this.here.get(t.place);
        if (!st || now - st.enteredAt < this.dwell || now - st.enteredAt > this.entryWindow) return false;
        if (t.wingsSeen !== undefined) return this.wingsThisVisit.size >= t.wingsSeen;
        if (t.nth !== undefined) return st.entriesThisVisit === t.nth;
        if (t.when === 'return') return st.isReturn;
        return st.firstEver;
      }
      case 'stay': {
        if (t.noServe && s.serves > this.servesAtCartEntry) return false;
        const since = t.place === 'anywhere' ? this.arrivedAt : this.here.get(t.place)?.enteredAt;
        if (since === undefined || since === null) return false;
        const from = t.still ? Math.max(since, this.stillSince ?? Infinity) : since;
        return now - from >= t.seconds;
      }
      case 'leave':
        return this.leaves.some((l) => l.place === t.place && now - l.at <= this.eventTtl && (!t.afterServe || l.afterServe));
      case 'after': {
        const at = this.deliveredAt.get(t.line);
        if (at === undefined) return false;
        if (t.place && !s.places.has(t.place)) return false;
        if (t.orientation) {
          const mine = s.reducedMotion ? 'reduced-motion' : (s.inputMode ?? 'keyboard');
          if (t.orientation !== mine) return false;
          // Cancelled if anything else was said since, or the visitor has moved on to another place.
          if (this.deliveredCount !== this.deliveredIndex.get(t.line)) return false;
          if (this.placesAt.get(t.line) !== this.currentPlaces) return false;
        }
        return now - at >= t.seconds && now - at <= t.seconds + this.followUpTtl;
      }
      case 'look':
        return s.places.has(t.place) && this.held(`look:${t.place}:${t.pitch}:${t.seconds}`, t.pitch === 'up' ? s.pitch > UP : s.pitch < DOWN, now, t.seconds);
      case 'face': {
        const f = s.facing[t.target];
        const ok = s.places.has(t.place) && f !== undefined && f.angleDeg <= t.withinDeg
          && (t.moving === undefined || s.moving === t.moving)
          && (t.minDistance === undefined || f.distance >= t.minDistance)
          && (t.maxDistance === undefined || f.distance <= t.maxDistance)
          && (t.reducedMotion === undefined || Boolean(s.reducedMotion) === t.reducedMotion);
        return this.held(`face:${t.target}:${t.place}:${t.reducedMotion ?? ''}`, ok, now, t.seconds ?? this.dwell);
      }
      case 'centre':
        return this.held('centre:rotunda', s.places.has('rotunda') && s.rotundaCentreDistance !== null && s.rotundaCentreDistance <= t.radius, now, this.dwell);
      case 'wing-exhibit':
        return s.wingExhibit === t.wing && s.places.has(t.wing);
      case 'since-arrival':
        return this.visitNumber === 1 && this.arrivedAt !== null && now - this.arrivedAt >= t.seconds && now - this.arrivedAt <= t.seconds + this.entryWindow;
      case 'stuck':
        return s.stuckSeconds >= t.seconds && (t.place === undefined || s.places.has(t.place));
      case 'loop':
        return s.places.has(t.place) && (s.loops?.[t.place] ?? 0) >= t.degrees;
      case 'wing-progress':
        return s.places.has(t.wing) && (s.wingProgress ?? 0) >= t.fraction;
      case 'exhibit-reach':
        return s.places.has(t.wing) && s.focusExhibit === t.exhibit;
      case 'replay-key':
        return false;   // said only by requestReplay()
      case 'idle':
        return (s.idleSeconds ?? 0) >= t.seconds && !s.uiOpen && !s.filmPlaying
          && now - this.lastIdleAt >= t.every && now - this.lastResumeAt >= t.seconds;
      case 'quiet-cinema': {
        const since = this.holds.get('quiet-cinema');
        return since !== undefined && now - since >= t.seconds;
      }
    }
  }

  private track(s: NarrationSnapshot): void {
    const now = s.now;
    this.currentPlaces = [...s.places].sort().join(',');
    this.stillSince = s.moving ? null : (this.stillSince ?? now);
    const wall = this.wallClock();
    for (const p of s.places) {
      if (this.here.has(p)) continue;
      const entries = (this.placeEntriesThisVisit.get(p) ?? 0) + 1;
      this.placeEntriesThisVisit.set(p, entries);
      const left = this.memory.lastLeft[p];
      // A place counts as seen once the visitor has stayed (see the leave branch),
      // so walking straight through never uses up its first line.
      const firstEver = !this.memory.seen.includes(p);
      this.here.set(p, { enteredAt: now, entriesThisVisit: entries, firstEver, isReturn: !firstEver && left !== undefined && wall - left >= this.returnAfter * 1000 });
      if (isWing(p)) this.wingsThisVisit.add(p);
      if (p === 'hot-dog-cart') this.servesAtCartEntry = s.serves;
      this.store.save(this.memory);
    }
    for (const [p, st] of [...this.here]) {
      if (s.places.has(p)) continue;
      this.here.delete(p);
      const stayed = now - st.enteredAt >= this.dwell;
      if (!stayed) continue;
      this.memory.lastLeft[p] = wall;
      if (!this.memory.seen.includes(p)) this.memory.seen.push(p);
      this.leaves.push({ place: p, at: now, afterServe: p === 'hot-dog-cart' && s.serves > this.servesAtCartEntry });
      this.store.save(this.memory);
    }
  }

  private expire(now: number, _speaking: boolean): void {
    for (let i = this.pendingEvents.length - 1; i >= 0; i--) {
      if (!this.eventLive(this.pendingEvents[i].at, now)) {
        const p = this.pendingEvents[i];
        this.pendingEvents.splice(i, 1);
        const wanting = this.script.find((e) => 'trigger' in e && e.trigger?.kind === 'event' && e.trigger.event === p.event
          && (e.trigger.nth === undefined || p.nth >= e.trigger.nth) && !this.heard.has(e.id));
        if (wanting) this.decisions.push({ at: now, id: wanting.id, result: 'dropped', reason: 'expired' });
      }
    }
    for (let i = this.leaves.length - 1; i >= 0; i--) if (now - this.leaves[i].at > this.eventTtl) this.leaves.splice(i, 1);
  }

  /** Lines heard this visit, for tests and diagnostics. */
  get heardThisVisit(): ReadonlySet<string> { return this.heard; }
}

const WINGS: readonly string[] = ['north', 'south', 'east', 'west', 'media', 'infra'];
function isWing(p: string): p is WingId { return WINGS.includes(p); }
