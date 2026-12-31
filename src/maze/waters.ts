// Still water, stained glass, and the clouds that the castle and the bridge stand in.
import * as THREE from 'three';

/** All that they need to know of the sky: `light` is how much of the day's there is. */
export interface SkyUniforms { [name: string]: THREE.IUniform; time: { value: number }; horizon: { value: THREE.Color }; light: { value: number }; /** From where to where things fade into the horizon, in grid units. */ fog: { value: THREE.Vector2 } }

export const waterMaterial = (uniforms: SkyUniforms) => new THREE.ShaderMaterial({
  uniforms: { ...uniforms },
  vertexShader: 'varying vec3 at, n, where; void main() { at = position; n = normal; where = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float time, light; uniform vec2 fog; uniform vec3 horizon; varying vec3 at, n, where;
    void main() {
      vec3 way = normalize(where - cameraPosition);
      vec2 p = at.xz * 3.0 + at.y * 2.0;
      // Out of step with itself, or from above it would look like tiles.
      p += 1.6 * sin(p.yx * 0.23 + time * 0.1) + 0.7 * sin(p.yx * 0.71);
      vec2 wave = vec2(sin(p.x * 1.7 + time * 1.3) + sin(p.y * 2.3 - time) * 0.7, cos(p.y * 1.9 + time * 1.1) + sin(p.x * 2.9 + time * 0.8) * 0.6) * 0.045;
      vec3 up = normalize(normalize(n) + vec3(wave.x, 0.0, wave.y));
      float sheen = pow(1.0 - max(abs(dot(way, up)), 0.0), 3.0);
      float glint = pow(max(0.0, sin(p.x * 3.1 + wave.y * 40.0) * sin(p.y * 2.7 + wave.x * 40.0 + time)), 14.0);
      vec3 colour = vec3(0.01, 0.05, 0.06) + (horizon * light * 0.6 + vec3(0.05, 0.08, 0.09)) * (0.1 + 0.75 * sheen) + glint * 0.12 * (0.3 + light);
      // What falls runs down in white streaks.
      float steep = smoothstep(0.35, 0.9, 1.0 - abs(normalize(n).y));
      float down = at.y * 0.9 + time * 3.5;
      float aside = (at.x + at.z) * 6.0;
      float streak = 0.5 + 0.2 * sin(aside * 1.7 + 0.8 * sin(down * 0.31)) + 0.16 * sin(aside * 4.3 + 1.1 * sin(down * 0.47 + aside * 0.2)) + 0.14 * sin(down * 1.3 + 3.0 * sin(aside * 0.9));
      colour = mix(colour, (horizon * 0.8 + 0.2) * (0.12 + 0.6 * light) * (0.55 + 0.45 * streak), steep * (0.45 + 0.4 * streak));
      colour = mix(colour, horizon, smoothstep(fog.x, fog.y, length(where - cameraPosition)));
      gl_FragColor = vec4(colour, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** A wide sheet of clouds round whoever looks. `moved` is how far it has gone with them, in grid units, so that its pattern stays where it is. */
export const cloudsBelow = (uniforms: SkyUniforms) => new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: { ...uniforms, moved: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float time, light; uniform vec3 horizon; uniform vec2 moved, fog; varying vec3 at;
    float puff(vec2 p) { return sin(p.x) * sin(p.y); }
    void main() {
      vec2 p = (at.xz + moved) * 0.05 + time * 0.01;
      float c = puff(p) * 0.5 + puff(p.yx * 2.3 + 1.7 + puff(p * 0.7)) * 0.3 + puff(p * 5.1 + 0.9 + puff(p * 1.9)) * 0.2;
      float far = smoothstep(60.0, 380.0, length(at.xz));
      far = max(far, smoothstep(fog.x, fog.y, length(at.xz)));
      vec3 colour = mix(horizon * (0.72 + 0.4 * c), horizon, far) + (1.0 - far) * light * 0.1;
      gl_FragColor = vec4(colour, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));

/** Stained glass from a sheet of pictures, whose alpha tells what light comes through: bright by day and lit from within by night, from either side. */
export const glassMaterial = (uniforms: SkyUniforms, map: THREE.Texture) => new THREE.ShaderMaterial({
  uniforms: { ...uniforms, map: { value: map } },
  side: THREE.DoubleSide,
  vertexShader: 'varying vec2 at; varying vec3 where; void main() { at = uv; where = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float light; uniform vec2 fog; uniform vec3 horizon; uniform sampler2D map; varying vec2 at; varying vec3 where;
    void main() {
      vec4 pane = texture2D(map, at);
      vec3 colour = pane.rgb * mix(vec3(0.05 + 0.3 * light), mix(vec3(0.8, 0.6, 0.4), vec3(1.3), light), pane.a);
      colour = mix(colour, horizon, smoothstep(fog.x, fog.y, length(where - cameraPosition)));
      gl_FragColor = vec4(colour, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
