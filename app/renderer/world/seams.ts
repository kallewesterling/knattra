import * as THREE from 'three';

/** What a shape is, so that felt.ts knows where to sew or knit and how long its wool is.
    The numbers are read in the shader there. */
const KINDS = { ball: 2, block: 3, drum: 4, meadow: 5, rod: 6, knit: 7 } as const;
/** How many layers of loose fibres stand on the wool. */
export const LAYERS = 5;
const layer = new THREE.InstancedBufferAttribute(Float32Array.from({ length: LAYERS + 1 }, (_, i) => i / LAYERS), 1);

/** Marks a shape, and lets it be drawn in layers. It is drawn once until felt.ts asks for more. */
export function sew(plain: THREE.BufferGeometry, kind: keyof typeof KINDS, size: [number, number, number] = [0, 0, 0]): THREE.BufferGeometry {
  const made = new THREE.InstancedBufferGeometry();
  THREE.BufferGeometry.prototype.copy.call(made, plain);
  const count = made.attributes.position!.count;
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data.set([...size, KINDS[kind]], i * 4);
  made.setAttribute('feltShape', new THREE.BufferAttribute(data, 4));
  made.setAttribute('feltLayer', layer);
  made.instanceCount = 1;
  return made;
}
/** The same block, but knitted when the world is wool. */
export function knit<T extends THREE.Mesh>(block: T, size: [number, number, number]): T {
  block.geometry = sew(block.geometry, 'knit', [size[0] / 2, size[1] / 2, size[2] / 2]);
  return block;
}
