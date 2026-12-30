// The sounds of the lightning, made by code as the castle's others are.
import { createRng, type Rng } from '../rng';
import { bandPass } from '../music/sound/filters';
import { blank, burst } from '../sounds/shaping';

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

/** A mech's gun: a note that falls. */
export function shotAway(): Float32Array {
  const out = blank(0.4, CRACKLE_RATE);
  let turn = 0;
  for (let k = 0; k < out.length; k++) {
    const at = k / CRACKLE_RATE;
    turn += (160 + 900 * Math.exp(-at / 0.07)) / CRACKLE_RATE;
    out[k] = (Math.sin(turn * 2 * Math.PI) + 0.4 * Math.sin(turn * 4 * Math.PI)) * Math.exp(-at / 0.11);
  }
  return pressed(out, 0.1);
}

/** A mech's foot on the flagstones. */
export function tread(seed = 4): Float32Array {
  const out = blank(0.5, CRACKLE_RATE);
  const rng = createRng(seed);
  burst(out, CRACKLE_RATE, rng, { size: 10, dies: 0.09, rises: 0.003, filter: bandPass(CRACKLE_RATE, 65, 0.8) });
  burst(out, CRACKLE_RATE, rng, { size: 1.2, dies: 0.02, rises: 0.001, filter: bandPass(CRACKLE_RATE, 1500, 2) });
  return pressed(out, 0.15);
}
