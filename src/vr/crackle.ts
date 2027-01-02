// The sounds of the lightning, made by code as the castle's others are.
import { createRng, type Rng } from '../rng';
import { bandPass } from '../music/sound/filters';
import { blank, burst, grunts, ring, type Syllable } from '../sounds/shaping';

export const CRACKLE_RATE = 24000;

/** Sparks that snap at random, `each` a second on average, over a rough hum that comes and goes with them. */
function sparks(out: Float32Array, rng: Rng, from: number, until: number, each: number, size: number) {
  for (let at = from; at < until; at -= Math.log(1 - rng()) / each) {
    burst(out, CRACKLE_RATE, rng, { at, size: size * (0.15 + rng() ** 3), dies: 0.001 + 0.007 * rng() ** 2, rises: 0.0002, filter: bandPass(CRACKLE_RATE, 700 * 9 ** rng(), 0.9) });
  }
  let loud = 0;
  let wanted = 0;
  for (let k = Math.round(from * CRACKLE_RATE); k < Math.min(until * CRACKLE_RATE, out.length); k++) {
    if (k % 480 === 0) wanted = rng() ** 2;
    loud += (wanted - loud) * 0.004;
    const saw = ((k * 100) / CRACKLE_RATE) % 1 - 0.5;
    out[k] += size * loud * (Math.tanh(saw * 6) * 0.22 + (rng() - 0.5) * 0.2);
  }
}

/** As loud as it can be, its peaks rounded off. */
function pressed(out: Float32Array, fadeOut: number): Float32Array {
  const fade = fadeOut * CRACKLE_RATE;
  return out.map((x, k) => 0.9 * Math.tanh(x * 1.6) * Math.min(1, k / 100, (out.length - 1 - k) / fade));
}

/** Lightning pouring in for so many seconds, thicker as it goes on. */
export function pouring(seconds: number, seed = 1): Float32Array {
  const out = blank(seconds, CRACKLE_RATE);
  const rng = createRng(seed);
  sparks(out, rng, 0, seconds, 90, 1.1);
  sparks(out, rng, seconds * 0.4, seconds, 90, 0.9);
  return pressed(out, 0.35);
}

/** One bolt let go: a crack, and sparks after it. */
export function crack(seed = 2): Float32Array {
  const out = blank(0.9, CRACKLE_RATE);
  const rng = createRng(seed);
  burst(out, CRACKLE_RATE, rng, { size: 3, dies: 0.03, rises: 0.0002, filter: (x) => x });
  burst(out, CRACKLE_RATE, rng, { size: 6, dies: 0.12, rises: 0.001, filter: bandPass(CRACKLE_RATE, 180, 0.7) });
  sparks(out, rng, 0.02, 0.6, 110, 0.8);
  return pressed(out, 0.3);
}

/** A mech going up: a low boom with bits of metal after it. */
export function blast(seed = 3): Float32Array {
  const out = blank(1.8, CRACKLE_RATE);
  const rng = createRng(seed);
  burst(out, CRACKLE_RATE, rng, { size: 4, dies: 0.05, rises: 0.0005, filter: (x) => x });
  burst(out, CRACKLE_RATE, rng, { size: 16, dies: 0.4, rises: 0.004, filter: bandPass(CRACKLE_RATE, 70, 0.6) });
  burst(out, CRACKLE_RATE, rng, { at: 0.05, size: 6, dies: 0.3, rises: 0.01, filter: bandPass(CRACKLE_RATE, 240, 0.6) });
  for (let k = 0; k < 14; k++) burst(out, CRACKLE_RATE, rng, { at: 0.2 + rng() * 1.1, size: 1.5 * rng(), dies: 0.03, rises: 0.0005, filter: bandPass(CRACKLE_RATE, 900 + 2600 * rng(), 9) });
  return pressed(out, 0.4);
}

/** A mech's step: the whine of its knee, its foot on the flagstones, and the plates that settle after it. Played slower for a bigger one. */
export function tread(seed = 4): Float32Array {
  const out = blank(0.9, CRACKLE_RATE);
  const rng = createRng(seed);
  let [turn, second] = [0, 0];
  const LIFT = 0.24;
  for (let k = 0; k < LIFT * CRACKLE_RATE; k++) {
    const part = k / CRACKLE_RATE / LIFT;
    turn += (210 + 170 * Math.sin(part * Math.PI)) / CRACKLE_RATE;
    second += (640 + 420 * Math.sin(part * Math.PI)) / CRACKLE_RATE;
    out[k] += Math.sin(part * Math.PI) * 0.2 * (Math.tanh(3 * Math.sin(turn * 2 * Math.PI)) * 0.6 + 0.3 * Math.sin(second * 2 * Math.PI));
  }
  burst(out, CRACKLE_RATE, rng, { at: LIFT, size: 16, dies: 0.12, rises: 0.003, filter: bandPass(CRACKLE_RATE, 75, 0.8) });
  burst(out, CRACKLE_RATE, rng, { at: LIFT, size: 5, dies: 0.05, rises: 0.001, filter: bandPass(CRACKLE_RATE, 320, 0.9) });
  ring(out, CRACKLE_RATE, LIFT, [[410, 16, 0.3], [663, 20, 0.2], [1090, 26, 0.12]]);
  burst(out, CRACKLE_RATE, rng, { at: LIFT + 0.11, size: 1.4, dies: 0.018, rises: 0.0005, filter: bandPass(CRACKLE_RATE, 1900, 3) });
  return pressed(out, 0.3);
}

/** What a player says when they are hit: a short breath knocked out of them, "oof". `voice` makes one unlike the next. */
export function oof(voice: number): Float32Array {
  const rng = createRng(20 + voice);
  const pitch = 128 - 9 * voice;
  const said = grunts(CRACKLE_RATE, rng, pitch, [[0.2 + 0.03 * voice, 1.25, 0.72, [360, 820], 1, 0.02]], 0.2);
  const out = blank(0.62, CRACKLE_RATE);
  // The breath itself, and the f that it ends with.
  out.set(said.subarray(0, out.length).map((v) => v * 1.4));
  burst(out, CRACKLE_RATE, rng, { size: 1.1, dies: 0.03, rises: 0.012, filter: bandPass(CRACKLE_RATE, 520, 1.5) });
  burst(out, CRACKLE_RATE, rng, { at: 0.19 + 0.03 * voice, size: 0.5, dies: 0.055, rises: 0.03, filter: bandPass(CRACKLE_RATE, 4200, 0.8) });
  return pressed(out, 0.1);
}

/** A minigun's barrels, from still to as fast as they go: a whine that climbs, over the rattle of its bearings. */
export function spinUp(seconds: number, seed = 6): Float32Array {
  const out = blank(seconds, CRACKLE_RATE);
  const rng = createRng(seed);
  const rattle = bandPass(CRACKLE_RATE, 1700, 1.2);
  let [turn, whine] = [0, 0];
  for (let k = 0; k < out.length; k++) {
    const part = Math.min(1, k / CRACKLE_RATE / 1.8);
    turn += (4 + 56 * part ** 1.5) / CRACKLE_RATE;
    whine += (90 + 620 * part ** 1.3) / CRACKLE_RATE;
    const tick = Math.max(0, Math.cos(turn * 2 * Math.PI)) ** 8;
    out[k] = (0.25 + 0.75 * part) * (0.4 * Math.sin(whine * 2 * Math.PI) + 0.2 * Math.sin(whine * 4 * Math.PI + 1) + 1.5 * tick * rattle(rng() * 2 - 1));
  }
  return pressed(out, 0.3);
}

/** One round of it. */
export function round(seed = 7): Float32Array {
  const out = blank(0.16, CRACKLE_RATE);
  const rng = createRng(seed);
  burst(out, CRACKLE_RATE, rng, { size: 5, dies: 0.008, rises: 0.0004, filter: (x) => x });
  burst(out, CRACKLE_RATE, rng, { size: 14, dies: 0.03, rises: 0.001, filter: bandPass(CRACKLE_RATE, 190, 0.8) });
  return pressed(out, 0.04);
}

/** A mortar's cough, as a shell is let go. */
export function thump(seed = 8): Float32Array {
  const out = blank(0.6, CRACKLE_RATE);
  const rng = createRng(seed);
  let turn = 0;
  for (let k = 0; k < out.length; k++) {
    const at = k / CRACKLE_RATE;
    turn += (55 + 150 * Math.exp(-at / 0.05)) / CRACKLE_RATE;
    out[k] = 1.6 * Math.sin(turn * 2 * Math.PI) * Math.exp(-at / 0.13);
  }
  burst(out, CRACKLE_RATE, rng, { size: 5, dies: 0.05, rises: 0.002, filter: bandPass(CRACKLE_RATE, 600, 0.7) });
  return pressed(out, 0.2);
}

/** A cloud that is pointed at: quick thin sparks, that can go round for as long as it is. */
export function fizz(seed = 9): Float32Array {
  const out = blank(1.6, CRACKLE_RATE);
  sparks(out, createRng(seed), 0, 1.55, 55, 1.6);
  return pressed(out, 0.05);
}

/** Seconds until a thunder jump is charged, and the sound of it: a hum that climbs, with more and more sparks in it, and a click as it is full. */
export const CHARGES = 1;
export function charging(seed = 11): Float32Array {
  const out = blank(CHARGES + 0.3, CRACKLE_RATE);
  const rng = createRng(seed);
  for (const [from, each, size] of [[0, 25, 0.4], [0.3, 45, 0.5], [0.65, 80, 0.6]]) sparks(out, rng, from * CHARGES, CHARGES, each, size);
  let [turn, over] = [0, 0];
  for (let k = 0; k < CHARGES * CRACKLE_RATE; k++) {
    const part = k / CRACKLE_RATE / CHARGES;
    turn += (70 + 190 * part ** 1.6) / CRACKLE_RATE;
    over += (141 + 384 * part ** 1.6) / CRACKLE_RATE;
    out[k] += (0.1 + 0.5 * part) * (Math.tanh(2 * Math.sin(turn * 2 * Math.PI)) * 0.5 + 0.25 * Math.sin(over * 2 * Math.PI)) * Math.min(1, (CHARGES * CRACKLE_RATE - k) / 400);
  }
  ring(out, CRACKLE_RATE, CHARGES, [[1480, 22, 0.9], [2210, 30, 0.5]]);
  burst(out, CRACKLE_RATE, rng, { at: CHARGES, size: 2, dies: 0.006, rises: 0.0003, filter: bandPass(CRACKLE_RATE, 2400, 2) });
  return pressed(out, 0.1);
}

/** A piece of loot found: a few bells, one over the other. */
export function found(): Float32Array {
  const out = blank(1.5, CRACKLE_RATE);
  [784, 988, 1175, 1568].forEach((hertz, k) => ring(out, CRACKLE_RATE, k * 0.075, [[hertz, 4, 0.5], [hertz * 2.01, 7, 0.2], [hertz * 3.02, 11, 0.1]]));
  return pressed(out, 0.4);
}

/** What a player says when a heart gets to them: a soft "aww" that swells, rises a little and melts away. */
export function aww(voice: number): Float32Array {
  const rng = createRng(40 + voice);
  const rise = 1.22 + 0.08 * voice;
  return pressed(grunts(CRACKLE_RATE, rng, 142 - 7 * voice, [[0.26, 1, rise, [560, 860], 0.8, -0.05], [0.75 + 0.1 * voice, rise, 0.8, [600, 900], 1, 0.05]], 0.03), 0.25);
}

/** A heart let go: a small round pop. */
export function pop(seed = 10): Float32Array {
  const out = blank(0.22, CRACKLE_RATE);
  let turn = 0;
  for (let k = 0; k < out.length; k++) {
    const at = k / CRACKLE_RATE;
    turn += (330 + 520 * (1 - Math.exp(-at / 0.03))) / CRACKLE_RATE;
    out[k] = Math.sin(turn * 2 * Math.PI) * Math.min(1, at / 0.004) * Math.exp(-at / 0.045);
  }
  burst(out, CRACKLE_RATE, createRng(seed), { size: 0.6, dies: 0.01, rises: 0.001, filter: bandPass(CRACKLE_RATE, 1500, 1) });
  return pressed(out, 0.05);
}

/** A big heart that bursts into little ones: two soft bells. */
export function twinkle(): Float32Array {
  const out = blank(1, CRACKLE_RATE);
  [1047, 1319].forEach((hertz, k) => ring(out, CRACKLE_RATE, k * 0.06, [[hertz, 6, 0.5], [hertz * 2, 10, 0.15]]));
  return pressed(out, 0.4);
}

/** What a friendly mech does as it falls to bits: "hee-hee-hee-hee", tickled, running down as it goes. */
export function giggle(voice: number): Float32Array {
  const rng = createRng(60 + voice);
  const many = 6 + voice;
  const hees: Syllable[] = Array.from({ length: many }, (_, k) => {
    // The first are higher and closer together.
    const high = 1.25 - (0.45 * k) / many + 0.12 * (rng() - 0.5);
    return [0.085 + 0.006 * k, high * 1.12, high * 0.92, k % 3 === 2 ? [430, 2000] : [330, 2250], 1 - (0.45 * k) / many, 0.055 + 0.006 * k];
  });
  const out = grunts(CRACKLE_RATE, rng, 330 + 25 * voice, hees, 0.12);
  // The h that each begins with.
  let at = 0.02;
  for (const [seconds, , , , size, gap] of hees) {
    burst(out, CRACKLE_RATE, rng, { at: Math.max(0, at - 0.03), size: 0.35 * size, dies: 0.02, rises: 0.012, filter: bandPass(CRACKLE_RATE, 2300, 1) });
    at += seconds + gap;
  }
  return pressed(out, 0.12);
}
