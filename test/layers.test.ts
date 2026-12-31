import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { laid, layerOf, rankOf } from '../src/endless/layers';

describe('the layers of stone', () => {
  it('lays a floor over the wall under it, near and far, and carving over both', () => {
    const topOf = (name: 'Ashlar wall' | 'Flagstone floor' | 'Carved stone') => { const shape = laid(name, new THREE.BoxGeometry(2, 2, 2)); shape.computeBoundingBox(); return shape.boundingBox!.max.y; };
    const names = ['Ashlar wall', 'Flagstone floor', 'Carved stone'] as const;
    for (const [low, high] of [[names[0], names[1]], [names[1], names[2]]] as const) {
      expect(topOf(high) - topOf(low)).toBeGreaterThan(0.002);
      expect(rankOf(high)).toBeGreaterThan(rankOf(low));
      expect(layerOf(high).polygonOffsetUnits).toBeLessThan(layerOf(low).polygonOffsetUnits);
    }
    expect(topOf('Carved stone')).toBeLessThan(1.03);
  });
  it('keeps the corners of a shape closed', () => {
    for (const shape of [new THREE.BoxGeometry(2, 3, 4), new THREE.ConeGeometry(2, 5, 8).toNonIndexed()]) {
      if (!shape.index) shape.computeVertexNormals();
      const cornersOf = () => { const { position } = shape.attributes; return new Set(Array.from({ length: position.count }, (_, k) => [position.getX(k), position.getY(k), position.getZ(k)].map((one) => Math.round(one * 1e4) + 0).join())).size; };
      const before = cornersOf();
      laid('Carved stone', shape);
      expect(cornersOf()).toBe(before);
    }
  });
});
