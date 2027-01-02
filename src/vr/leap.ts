// The thunder jump as far as the triggers go: both wands pointed down, both triggers together, and let go. Only what it comes to, for `storm.ts`.

/** Bolts that one takes. */
export const LEAP_COSTS = 2;
/** Seconds until it is as strong as it gets, and the least that it takes to do anything. */
const [FULL, LEAST] = [1, 0.25];
/** Seconds within which both triggers count as pulled together, and as let go together. */
const [PULLED, LET_GO] = [0.15, 0.2];
/** How steeply down a wand points at least: about 40 degrees from straight down. */
const DOWN = -0.77;
export const isDownwards = ({ y }: { y: number }) => y < DOWN;

/** What comes of it: a plain shot after all, too few bolts, a charge that starts, is full, or came to nothing and is paid back; and a push, by both hands or by one, which may be the `second` after the other. */
export type Leapt = { kind: 'shot'; hand: number; isHeld: boolean } | { kind: 'poor' } | { kind: 'starts' } | { kind: 'full' } | { kind: 'nothing' } | { kind: 'both'; strength: number; byKey: boolean } | { kind: 'one'; hand: number; strength: number; isSecond: boolean };

export function createLeap() {
  /** A trigger that has been pulled, and waits for the other to be. */
  let waits: { hand: number; for: number } | undefined;
  let now: { charge: number; byKey: boolean; /** Those hands that still hold it. */ held: number[]; /** The one that let go of it, and how long ago, until that is told. */ gone?: { hand: number; strength: number; for: number } ; isHalf: boolean } | undefined;
  const strengthOf = (charge: number) => Math.min(1, charge / FULL);
  const start = (bolts: number, byKey: boolean): Leapt => {
    if (bolts < LEAP_COSTS) return { kind: 'poor' };
    now = { charge: 0, byKey, held: [0, 1], isHalf: false };
    return { kind: 'starts' };
  };
  return {
    /** From 0 to 1, or nothing while none is charged. */
    charge: () => now && strengthOf(now.charge),
    /** The hands that hold it. */
    held: (): readonly number[] => now?.held ?? [],
    isBusy: () => now !== undefined || waits !== undefined,
    /** A trigger is pulled by a hand that points down. What gives nothing waits. */
    press(hand: number, bolts: number): Leapt | undefined {
      // While the other hand holds its half, this one is free.
      if (now) return { kind: 'shot', hand, isHeld: true };
      if (waits && waits.hand !== hand) {
        waits = undefined;
        return start(bolts, false);
      }
      waits = { hand, for: 0 };
      return undefined;
    },
    release(hand: number): Leapt | undefined {
      if (waits?.hand === hand) {
        waits = undefined;
        return { kind: 'shot', hand, isHeld: false };
      }
      if (!now || now.byKey || !now.held.includes(hand)) return undefined;
      const strength = strengthOf(now.charge);
      const { isHalf, gone } = now;
      if (!isHalf && !gone) {
        if (now.charge < LEAST) {
          now = undefined;
          return { kind: 'nothing' };
        }
        now.held = now.held.filter((one) => one !== hand);
        now.gone = { hand, strength, for: 0 };
        return undefined;
      }
      now = undefined;
      return isHalf ? { kind: 'one', hand, strength, isSecond: true } : { kind: 'both', strength: gone!.strength, byKey: false };
    },
    /** With a key, where there are no hands to point. */
    key(isDown: boolean, bolts: number): Leapt | undefined {
      if (isDown) return now || waits ? undefined : start(bolts, true);
      if (!now?.byKey) return undefined;
      const { charge } = now;
      now = undefined;
      return charge < LEAST ? { kind: 'nothing' } : { kind: 'both', strength: strengthOf(charge), byKey: true };
    },
    pass(seconds: number): Leapt | undefined {
      if (waits && (waits.for += seconds) > PULLED) {
        const { hand } = waits;
        waits = undefined;
        return { kind: 'shot', hand, isHeld: true };
      }
      if (!now) return undefined;
      if (now.gone && (now.gone.for += seconds) > LET_GO) {
        const { hand, strength } = now.gone;
        now.gone = undefined;
        now.isHalf = true;
        return { kind: 'one', hand, strength, isSecond: false };
      }
      const before = now.charge;
      now.charge += seconds;
      return before < FULL && now.charge >= FULL ? { kind: 'full' } : undefined;
    },
    /** Lets go of everything, and gives whether it is to be paid back. */
    drop(): boolean {
      const wasPaid = now !== undefined && !now.isHalf;
      now = waits = undefined;
      return wasPaid;
    },
  };
}
