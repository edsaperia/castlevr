// The gesture that makes a sentry: the points of both wands together, both triggers, and then apart. Only what it comes to, for `storm.ts`.
import type { Place } from '../maze/walking';

export const SENTRIES = ['gatling', 'sniper', 'mortar'] as const;
export type SentryKind = typeof SENTRIES[number];
/** Bolts that one takes. */
export const COSTS = 5;
/** Metres between the points at which they count as together, and at which a sentry is there. */
export const TOGETHER = 0.1;
export const APART = 0.25;
/** A kind that is there already stays until another is so much clearer. */
const STAYS = 1.3;

/** What the points are apart by says which: to the sides a gatling, ahead and back a sniper, up and down a mortar. `right` is that of the head, which tells where ahead is even for one who looks at their feet. */
export function kindOf(apart: Place, right: Place, now?: SentryKind): SentryKind {
  const flat = Math.hypot(right.x, right.z) || 1;
  const aside = (apart.x * right.x + apart.z * right.z) / flat;
  const along = (apart.x * right.z - apart.z * right.x) / flat;
  const far = { gatling: Math.abs(aside), sniper: Math.abs(along), mortar: Math.abs(apart.y) };
  if (now) far[now] *= STAYS;
  return SENTRIES.reduce((best, one) => (far[one] > far[best] ? one : best));
}

/** What comes of a trigger: nothing of this, one that waits for the other, both, too few bolts for it, or the sentry let go or taken back. */
export type Came = 'waits' | 'joined' | 'poor' | 'thrown' | 'cancelled' | undefined;

export function createChamber() {
  const isDown = [false, false];
  /** Without a `kind` the points have not been apart yet. */
  let now: { kind?: SentryKind; byKey: boolean } | undefined;
  return {
    /** The sentry that is held between the hands, if there is one. */
    kind: () => now?.kind,
    isGoing: () => now !== undefined,
    /** A hand's trigger is pulled, with the points so many metres apart. What is not of this is a shot as always. */
    press(hand: number, apart: number, bolts: number): Came {
      if (now?.byKey) {
        now = undefined;
        return 'thrown';
      }
      if (now) return 'waits';
      isDown[hand] = apart < TOGETHER;
      if (!isDown[hand]) return undefined;
      if (!isDown[1 - hand]) return 'waits';
      if (bolts < COSTS) return 'poor';
      now = { byKey: false };
      return 'joined';
    },
    release(hand: number, apart: number): Came {
      isDown[hand] = false;
      if (!now || now.byKey) return undefined;
      const { kind } = now;
      now = undefined;
      return kind && (apart < TOGETHER ? 'cancelled' : 'thrown');
    },
    /** As the hands move. It gives whether a sentry has come, to be paid for, or has become another. */
    move(apart: Place, right: Place): 'new' | 'other' | undefined {
      if (!now || now.byKey) return undefined;
      const far = Math.hypot(apart.x, apart.y, apart.z);
      if (far < APART) return undefined;
      const before = now.kind;
      now.kind = kindOf(apart, right, before);
      return !before ? 'new' : before === now.kind ? undefined : 'other';
    },
    /** With a key, where there are no hands: the same key again takes it back. */
    pick(kind: SentryKind, bolts: number): 'new' | 'other' | 'poor' | 'cancelled' | undefined {
      if (now && !now.byKey) return undefined;
      if (now?.kind === kind) {
        now = undefined;
        return 'cancelled';
      }
      if (!now && bolts < COSTS) return 'poor';
      const came = now ? 'other' : 'new';
      now = { kind, byKey: true };
      return came;
    },
    /** Lets go of everything, and gives whether a sentry has to be paid back. */
    drop(): boolean {
      const wasPaid = now?.kind !== undefined;
      now = undefined;
      isDown.fill(false);
      return wasPaid;
    },
  };
}
