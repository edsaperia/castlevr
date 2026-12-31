import * as THREE from 'three';

/**
 * What a colour becomes on its way to the picture, as Three.js's `ACESFilmicToneMapping` does it at an exposure of 1. Its fog is laid on
 * after that, and has to match a sky that went through it.
 */
export function toneMapped({ r, g, b }: THREE.Color, to: THREE.Color): THREE.Color {
  const [x, y, z] = [r / 0.6, g / 0.6, b / 0.6];
  const fit = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const [p, q, s] = [fit(0.59719 * x + 0.35458 * y + 0.04823 * z), fit(0.076 * x + 0.90834 * y + 0.01566 * z), fit(0.0284 * x + 0.13383 * y + 0.83777 * z)];
  const kept = (v: number) => Math.min(1, Math.max(0, v));
  return to.setRGB(kept(1.60475 * p - 0.53108 * q - 0.07367 * s), kept(-0.10208 * p + 1.10813 * q - 0.00605 * s), kept(-0.00327 * p - 0.07276 * q + 1.07602 * s));
}
