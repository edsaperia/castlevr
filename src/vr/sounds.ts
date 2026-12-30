// What is heard, from where it is.
import * as THREE from 'three';
import { effect, rateOf } from '../sounds/effects';
import { DRAINS } from './clouds';
import { blast, crack, CRACKLE_RATE, pouring, shotAway, tread } from './crackle';
import { METRES_PER_UNIT } from '../scale';

export type Sound = 'thunder' | 'pouring' | 'crack' | 'blast' | 'shotAway' | 'tread';

export function createSounds() {
  let audio: AudioContext | undefined;
  let out: AudioNode | undefined;
  const sounds = new Map<Sound, AudioBuffer>();
  const [ear, right, beside] = [new THREE.Vector3(), new THREE.Vector3(1, 0, 0), new THREE.Vector3()];
  return {
    wake() {
      audio ??= new AudioContext();
      void audio.resume();
      if (out) return;
      out = new DynamicsCompressorNode(audio);
      out.connect(audio.destination);
      const made: Record<Sound, Float32Array> = { thunder: effect('thunder', 0), pouring: pouring(DRAINS + 0.3), crack: crack(), blast: blast(), shotAway: shotAway(), tread: tread() };
      for (const [name, samples] of Object.entries(made) as [Sound, Float32Array][]) {
        const buffer = audio.createBuffer(1, samples.length, name === 'thunder' ? rateOf('thunder') : CRACKLE_RATE);
        buffer.getChannelData(0).set(samples);
        sounds.set(name, buffer);
      }
    },
    /** Where the player's head is, each picture. */
    listen(head: THREE.Object3D) {
      ear.setFromMatrixPosition(head.matrixWorld);
      right.setFromMatrixColumn(head.matrixWorld, 0).normalize();
    },
    /** With a place it is heard from there, and fainter the further off. */
    play(name: Sound, gain: number, playbackRate = 1, at?: THREE.Vector3) {
      const buffer = sounds.get(name);
      if (!audio || !out || !buffer) return;
      let pan = 0;
      if (at) {
        const far = beside.subVectors(at, ear).length() * METRES_PER_UNIT;
        gain /= 1 + (far / 7) ** 1.3;
        pan = 0.85 * beside.normalize().dot(right);
      }
      const source = new AudioBufferSourceNode(audio, { buffer, playbackRate });
      source.connect(new StereoPannerNode(audio, { pan })).connect(new GainNode(audio, { gain })).connect(out);
      source.start();
    },
  };
}
export type Sounds = ReturnType<typeof createSounds>;
