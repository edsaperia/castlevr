import { mixColours } from './colour';
import type { Sky } from './sky';
import type { Direction } from './sun';

/** A sky on its way from one to another of the same hour, for a season or a weather that changes. */
export function mixSky(a: Sky, b: Sky, t: number): Sky {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const between = (p: number, q: number) => p + (q - p) * t;
  const towards = (p: Direction, q: Direction): Direction => {
    const [x, y, z] = [between(p.x, q.x), between(p.y, q.y), between(p.z, q.z)];
    const long = Math.hypot(x, y, z) || 1;
    return { x: x / long, y: y / long, z: z / long };
  };
  const disc = <T extends Sky['moon']>(p: T, q: T) => ({ ...q, direction: towards(p.direction, q.direction), colour: mixColours(p.colour, q.colour, t), visibility: between(p.visibility, q.visibility) });
  // Where it is day in one and night in the other, the stronger light has what it is stronger by, for none to jump.
  const [mine, theirs] = [a.direct.strength * (1 - t), b.direct.strength * t];
  const direct = a.direct.source === b.direct.source
    ? { source: b.direct.source, direction: towards(a.direct.direction, b.direct.direction), colour: mixColours(a.direct.colour, b.direct.colour, t), strength: mine + theirs }
    : { ...(mine > theirs ? a : b).direct, strength: Math.abs(mine - theirs) };
  const near = t < 0.5 ? a : b;
  return {
    season: near.season,
    hasSnow: near.hasSnow,
    gradient: {
      horizon: mixColours(a.gradient.horizon, b.gradient.horizon, t),
      middle: mixColours(a.gradient.middle, b.gradient.middle, t),
      zenith: mixColours(a.gradient.zenith, b.gradient.zenith, t),
    },
    sun: { ...disc(a.sun, b.sun), glow: { colour: mixColours(a.sun.glow.colour, b.sun.glow.colour, t), strength: between(a.sun.glow.strength, b.sun.glow.strength) } },
    moon: disc(a.moon, b.moon),
    stars: between(a.stars, b.stars),
    clouds: { cover: between(a.clouds.cover, b.clouds.cover), strength: between(a.clouds.strength, b.clouds.strength), colour: mixColours(a.clouds.colour, b.clouds.colour, t) },
    // Far off a little more of it is hardly seen, and near by it is: so it goes by shares.
    fog: { colour: mixColours(a.fog.colour, b.fog.colour, t), near: a.fog.near * (b.fog.near / a.fog.near) ** t, far: a.fog.far * (b.fog.far / a.fog.far) ** t, height: between(a.fog.height, b.fog.height) },
    direct,
    ambient: { sky: mixColours(a.ambient.sky, b.ambient.sky, t), ground: mixColours(a.ambient.ground, b.ambient.ground, t), strength: between(a.ambient.strength, b.ambient.strength) },
    wind: between(a.wind, b.wind),
  };
}
