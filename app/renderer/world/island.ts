import * as THREE from 'three';
import type { Solid } from './steer';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Season } from '../../shared/content';
import { isFelt } from './felt';
import { ball, block, C, clamp01, dice, drum, group, mat, put, rod, smooth } from './kit';
import { knit, sew } from './seams';

// The herdr pasture's floating island, rounder and wider, with everything a child is meant to
// follow kept off it: the ground stays plain (rule V8).

const LOOK: Record<Season, { grass: string; tuft: string; leaves: string[]; flowers: string[] }> = {
  sommar: { grass: C.grass, tuft: C.grassDark, leaves: [C.darkGreen, '#4fa356'], flowers: ['#ffffff', '#ffd84d', '#ff8fb1', '#b48cff'] },
  host: { grass: '#a9b65a', tuft: '#8f9a45', leaves: ['#e0862f', '#d1552d', '#eab03c'], flowers: ['#d1552d', '#eab03c', '#e0862f'] },
  vinter: { grass: '#f1f6fa', tuft: '#cfdfe9', leaves: ['#3c7f55', '#4a9264'], flowers: [] },
};

function wobble(geometry: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  const p = geometry.attributes.position as THREE.BufferAttribute;
  const noise = (x: number, y: number, z: number, k: number): number => {
    const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 4.1) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [+p.getX(i).toFixed(3), +p.getY(i).toFixed(3), +p.getZ(i).toFixed(3)];
    p.setXYZ(i, x + noise(x, y, z, 1) * amount, y + noise(x, y, z, 2) * amount, z + noise(x, y, z, 3) * amount);
  }
  geometry.computeVertexNormals();
  return geometry;
}
function rough(geometry: THREE.BufferGeometry, color: string, y: number): THREE.Mesh {
  const made = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.95 }));
  made.position.y = y;
  made.receiveShadow = true;
  return made;
}

/** A flower stands this long, then droops, browns and is gone. */
const STAND_S = [10, 16] as const;
const WILT_S = 4;
/** More than this and the oldest begin to wilt early. */
const MAX_FLOWERS = 22;
/** This many flowers later a spot may be used again. */
const REMEMBER = 30;
/** Six petals in one, as a meadow full of flowers is many things to draw. */
const PETALS = sew(mergeGeometries(Array.from({ length: 6 }, (_, i) =>
  new THREE.SphereGeometry(1, 16, 12).scale(0.15, 0.09, 0.15).translate(Math.cos((i * Math.PI) / 3) * 0.19, 0, Math.sin((i * Math.PI) / 3) * 0.19))), 'rod', [0.1, 0, 0]);
const WILTED = new THREE.Color('#9a7a4c');
interface Flower { mesh: THREE.Group; head: THREE.Group; age: number; stands: number; lean: number; step: number; fresh: Map<THREE.Mesh, THREE.Color> }

/** For the felt world: sheets cut with scissors on the meadow, and tufts of broad felt leaves. */
function felted(grass: string, tuft: string, parts: IslandParts): THREE.Group {
  const roll = dice(8), made = new THREE.Group();
  const cloth = (h: number, s: number, l: number): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color: new THREE.Color(grass).offsetHSL(h, s, l), roughness: 1 });
  const sheets = [cloth(-0.03, 0.02, -0.07), cloth(0.05, -0.08, -0.12), cloth(-0.05, 0.05, 0.03)];
  const spots: [number, number, number, number][] = parts.road ? [[-6, 6, 2.6, 0.7], [5.4, 6.1, 3, 0.7]]
    : [[-5.4, 5, 3.4, 1.5], [5.2, 4.9, 3.6, 1.6], [0.2, 5.9, 3, 1], [-1.5, -3.6, 4, 1.3], [8.4, 0.4, 2, 1.7], [-8.6, 1.6, 1.9, 1.7]];
  spots.forEach(([x, z, w, d], i) => {
    const edge = Array.from({ length: 11 }, (_, n) => {
      const a = (n / 11) * Math.PI * 2, r = roll(0.82, 1.12);
      return new THREE.Vector2(Math.cos(a) * w * r, Math.sin(a) * d * r);
    });
    const shape = new THREE.Shape().splineThru([...edge, edge[0]!.clone()]);
    const sheet = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 60 }), sheets[i % 3]);
    sheet.receiveShadow = true;
    made.add(put(sheet, [x, 0.02 + (i % 3) * 0.012, z], [-Math.PI / 2, 0, 0]));
  });
  const leaf = new THREE.Shape().moveTo(-0.13, 0).quadraticCurveTo(-0.2, 0.4, 0.06, 0.85).quadraticCurveTo(0.2, 0.4, 0.13, 0).closePath();
  const blade = new THREE.ExtrudeGeometry(leaf, { depth: 0.03, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 10 });
  const greens = [cloth(0.02, 0, -0.14), cloth(-0.04, 0.05, -0.05), new THREE.MeshStandardMaterial({ color: tuft, roughness: 1 })];
  const places: [number, number][] = parts.road ? [[-8, 5.4], [-3, 6.4], [2.2, 6.5], [7.4, 5.3], [-9.9, -0.6], [9.6, -1.6]]
    : [[-8, 4.6], [-6.4, 5.4], [-1.6, 6.3], [1.6, 6.5], [6.2, 5.5], [8.1, 4.5], [-9.9, 1.6], [9.9, 0.4], [-3.8, -4.4], [1.9, -4.6], [8.8, -1.9]];
  places.forEach(([x, z], i) => {
    const bunch = put(new THREE.Group(), [x, 0, z], [0, roll(-0.3, 0.3), 0], roll(0.75, 1.05));
    for (let n = 0; n < 5; n++) {
      const one = put(new THREE.Mesh(blade, greens[i % 3]), [(n - 2) * 0.17, 0, (n % 2) * 0.1], [-0.12, 0, (2 - n) * 0.26], n === 2 ? 1 : 0.8);
      one.castShadow = one.receiveShadow = true;
      bunch.add(one);
    }
    made.add(bunch);
  });
  return made;
}

export interface IslandParts { pond?: boolean; hut?: boolean; road?: boolean }
/** The barn, and the ground in front of its door. */
export const HUT = { x: -7.4, z: -3.9, turn: 0.4, size: 1.4 };
export const HUT_DOOR = new THREE.Vector3(HUT.x + Math.sin(HUT.turn) * 2.3, 0, HUT.z + Math.cos(HUT.turn) * 2.3);

export class Island {
  readonly root = new THREE.Group();
  /** What an animal has to walk round. */
  readonly solids: Solid[] = [];
  private trees: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];
  private flakes: THREE.Mesh[] = [];
  private blossoms: Flower[] = [];
  /** Where flowers have stood lately, oldest first. */
  private grown: THREE.Vector3[] = [];
  /** Round places where a flower would not be seen. */
  private taken: { x: number; z: number; r: number }[] = [];
  private road = false;
  private tufts: THREE.Object3D;
  /** The felt meadow, made the first time it is seen. */
  private cut: THREE.Group | (() => THREE.Group);
  private t = 0;
  private gust = 0;
  private flowerColors: string[];

  constructor(season: Season, parts: IslandParts = {}) {
    const look = LOOK[season], roll = dice(41);
    this.road = parts.road ?? false;
    if (parts.hut) this.taken.push({ x: HUT.x, z: HUT.z, r: 2.4 });
    if (parts.pond) this.taken.push({ x: 6.3, z: -2.6, r: 2 });
    this.flowerColors = look.flowers.length ? look.flowers : ['#bfe3f5', '#ffffff', '#dcecf6'];
    const wide = new THREE.Group();
    wide.scale.set(1.18, 1, 0.8);
    const top = new THREE.Mesh(sew(new THREE.CylinderGeometry(9.6, 9.3, 1, 72), 'meadow', [9.2, 0, 0]), new THREE.MeshStandardMaterial({ color: look.grass, roughness: 0.95 }));
    top.position.y = -0.5;
    top.receiveShadow = true;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(9.35, 0.42, 14, 80), top.material);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = -0.43;
    wide.add(top, lip, rough(wobble(new THREE.CylinderGeometry(9.3, 8.2, 1.5, 40, 2), 0.2), C.earth, -1.6),
      rough(wobble(new THREE.CylinderGeometry(8.2, 2.2, 6, 24, 4), 0.5), C.stone, -5.2));
    this.root.add(wide);

    const inside = (x: number, z: number, edge = 1): boolean => (x / (11 * edge)) ** 2 + (z / (7.4 * edge)) ** 2 < 1;
    const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.06, 0.28, 5), new THREE.MeshStandardMaterial({ color: look.tuft, roughness: 1 }), 150);
    const spot = new THREE.Object3D();
    for (let i = 0; i < 150; i++) {
      let x = 0, z = 0;
      do [x, z] = [roll(-11, 11), roll(-7.4, 7.4)]; while (!inside(x, z, 0.95));
      put(spot, [x, 0.1, z], [0, 0, roll(-0.25, 0.25)]).updateMatrix();
      tufts.setMatrixAt(i, spot.matrix);
    }
    this.root.add(tufts);
    this.tufts = tufts;
    this.cut = () => felted(look.grass, look.tuft, parts);
    const petals = new THREE.SphereGeometry(0.085, 10, 8);
    for (const color of look.flowers) {
      const patch = new THREE.InstancedMesh(petals, mat(color), 16);
      for (let i = 0; i < 16; i++) {
        let x = 0, z = 0;
        do [x, z] = [roll(-11, 11), roll(-7.4, 7.4)]; while (!inside(x, z, 0.95));
        put(spot, [x, 0.09, z]).updateMatrix();
        patch.setMatrixAt(i, spot.matrix);
      }
      this.root.add(patch);
    }

    const tree = (x: number, z: number, size: number, i: number): THREE.Group => {
      const leaf = (n: number): string => look.leaves[(i + n) % look.leaves.length]!;
      const made = season === 'vinter' || i % 3 === 0
        ? group(drum('#7b5137', 0.17, 0.24, 1, [0, 0.5, 0]), ...[[1.2, 1.7, 1.6], [0.95, 1.4, 2.5], [0.65, 1.1, 3.3]].flatMap(([r, h, y], n) => [
          drum(season === 'vinter' ? leaf(n) : C.darkGreen, 0.04, r!, h!, [0, y!, 0]),
          ...(season === 'vinter' ? [drum('#ffffff', 0.03, r! * 0.55, h! * 0.55, [0, y! + h! * 0.26, 0])] : [])]))
        : group(drum('#7b5137', 0.17, 0.26, 1.5, [0, 0.75, 0]), ball(leaf(0), [1.05, 0.95, 1], [0, 2.3, 0]), ball(leaf(1), 0.7, [-0.62, 1.95, 0.2]), ball(leaf(1), 0.72, [0.6, 2.05, 0.1]), ball(leaf(0), 0.62, [0.1, 2.95, 0]));
      return put(made, [x, 0, z], [0, i, 0], size);
    };
    // The barn needs the room of three of them.
    this.trees = ([parts.hut ? [-4.2, -6.0, 1.05] : [-5.2, -5.6, 1.05], parts.hut ? [-1.9, -6.5, 0.9] : [-2.6, -6.3, 0.9], [0.4, -6.6, 1.1], [3.2, -6.2, 0.92], [6.0, -5.3, 1.08], [8.5, -3.7, 0.9], parts.hut ? [-9.9, -0.9, 0.85] : [-9.6, -2.0, 0.85]] as const)
      .map(([x, z, s], i) => tree(x, z, s, i));
    this.root.add(...this.trees);
    this.solids.push(...this.trees.map(({ position: { x, z }, scale }) => ({ x, z, r: scale.x })));

    if (parts.hut) {
      const hut = put(group(block('#d9534f', [2.3, 1.7, 1.9], [0, 0.85, 0], 0.1), block('#d9534f', [1.45, 1.45, 1.86], [0, 1.6, 0], 0.05, [0, 0, Math.PI / 4]), block('#3a2a22', [1.05, 1.3, 0.1], [0, 0.66, 0.93], 0.06),
        block(C.white, [0.38, 0.42, 0.08], [0.84, 1.05, 0.94], 0.04), block(C.white, [0.38, 0.42, 0.08], [-0.84, 1.05, 0.94], 0.04)), [HUT.x, 0, HUT.z], [0, HUT.turn, 0]);
      for (const side of [-1, 1]) hut.add(knit(block(season === 'vinter' ? '#ffffff' : '#5d4a45', [1.65, 0.16, 2.35], [side * 0.62, 2.05, 0], 0.07, [0, 0, -side * 0.68]), [1.65, 0.16, 2.35]));
      hut.scale.setScalar(HUT.size);
      this.solids.push({ x: HUT.x, z: HUT.z, r: 1.6 });
      this.root.add(hut);
    }
    if (parts.pond) {
      const pond = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.05, 48), new THREE.MeshStandardMaterial({ color: season === 'vinter' ? '#bfe0ee' : C.water, roughness: 0.25 }));
      pond.scale.set(1.75, 1, 0.9);
      pond.position.set(6.3, 0.02, -2.6);
      pond.receiveShadow = true;
      for (const x of [5.6, 7]) this.solids.push({ x, z: -2.6, r: 0.9 });
      this.root.add(pond);
    }
    if (parts.road) this.root.add(...[1.0, 4.2].map((z) => {
      const half = 11 * Math.sqrt(1 - (z / 7.55) ** 2);
      const road = block(season === 'vinter' ? '#aab4bd' : '#8d9098', [half * 2 - 0.5, 0.08, 1.75], [0, 0.01, z], 0.04);
      road.castShadow = false;
      const dashes = Array.from({ length: 9 }, (_, i) => block('#f7f3e6', [0.75, 0.02, 0.12], [(i - 4) * (half / 5), 0.055, z], 0.01));
      return group(road, ...dashes);
    }), ...Array.from({ length: 10 }, (_, i) => block(C.brown, [0.3, 0.07, 1.5], [-9.1 + i, 0.03, -2.5], 0.03)),
    ...[-0.42, 0.42].map((z) => block(C.darkGrey, [9.6, 0.09, 0.1], [-4.6, 0.09, -2.5 + z], 0.04)));

    for (let i = 0; i < 4; i++) {
      const cloud = group(ball('#ffffff', [1.5, 0.75, 0.8]), ball('#ffffff', [1, 0.8, 0.8], [-0.9, 0.35, 0]), ball('#ffffff', [1.1, 0.95, 0.8], [0.5, 0.5, 0]), ball('#ffffff', [0.9, 0.55, 0.7], [1.6, 0, 0]));
      cloud.traverse((o) => (o.castShadow = o.receiveShadow = false));
      put(cloud, [-16 + i * 9.5, 5.6 + (i % 2) * 1.5, -13 - (i % 2) * 2], [0, 0, 0], 0.95);
      this.clouds.push(cloud);
    }
    const sky = new THREE.Group(); // Stage keeps it still when the world turns
    sky.name = 'sky';
    this.root.add(sky.add(...this.clouds));
    if (season !== 'sommar') {
      for (let i = 0; i < (season === 'vinter' ? 46 : 12); i++) {
        const flake = season === 'vinter' ? ball('#ffffff', 0.07) : ball(look.leaves[i % 3]!, [0.16, 0.03, 0.11]);
        flake.castShadow = false;
        flake.position.set(roll(-12, 12), roll(0, 11), roll(-7, 6));
        this.flakes.push(flake);
      }
      this.root.add(...this.flakes);
    }
  }

  /** Where a key's place on the keyboard is on the ground. */
  static ground(x: number, row: number): THREE.Vector3 {
    return new THREE.Vector3((x - 0.46) * 17.5, 0, -4 + row * 2.3);
  }
  /** Keeps flowers from coming up under the animals that stand here. */
  keepOff(places: { x: number; z: number }[]): void {
    this.taken.push(...places.map(({ x, z }) => ({ x, z, r: 1 })));
  }
  /** A spot near `at` where nothing stands and no flower has been lately. */
  private spot(at: THREE.Vector3): THREE.Vector3 {
    const free = (x: number, z: number): boolean =>
      (x / 10.6) ** 2 + (z / 7) ** 2 < 1 &&
      !this.taken.some((one) => Math.hypot(x - one.x, z - one.z) < one.r) &&
      !(this.road && [[1, 1.1], [4.2, 1.1], [-2.5, 0.7]].some(([middle, half]) => Math.abs(z - middle!) < half!));
    let best = at, room = -1;
    for (let i = 0; i < 40; i++) {
      // Close to the key's own place at first, further out if it is crowded there.
      const angle = Math.random() * Math.PI * 2, far = 0.3 + Math.random() * (1 + i * 0.07);
      const x = at.x + Math.cos(angle) * far, z = at.z + Math.sin(angle) * far;
      if (!free(x, z)) continue;
      const nearest = Math.min(9, ...this.grown.map((one) => Math.hypot(x - one.x, z - one.z)));
      if (nearest > room) [best, room] = [new THREE.Vector3(x, 0, z), nearest];
      if (nearest > 0.75) break;
    }
    this.grown.push(best);
    if (this.grown.length > REMEMBER) this.grown.shift();
    return best;
  }
  /** A flower comes up near the key's own place, never where one has just been, and wilts after a while. */
  blossom(at: THREE.Vector3): void {
    const { x, z } = this.spot(at);
    const color = this.flowerColors[Math.floor(Math.random() * this.flowerColors.length)]!;
    const petals = new THREE.Mesh(PETALS, mat(color));
    petals.castShadow = petals.receiveShadow = true;
    const head = put(group(ball(C.yellow, [0.14, 0.12, 0.14], [0, 0.03, 0]), petals), [0, 0.62, 0]);
    const mesh = put(group(rod(C.grassDark, 0.04, 0.6, [0, 0.3, 0]), head), [x, 0, z], [0.45, 0, 0], 0.01);
    this.root.add(mesh);
    this.blossoms.push({ mesh, head, age: 0, stands: STAND_S[0] + Math.random() * (STAND_S[1] - STAND_S[0]), lean: Math.random() < 0.5 ? -1 : 1, step: 0, fresh: new Map() });
    const standing = this.blossoms.filter((one) => one.age < one.stands);
    if (standing.length > MAX_FLOWERS) standing[0]!.stands = standing[0]!.age;
    if (this.blossoms.length > MAX_FLOWERS * 2) this.root.remove(this.blossoms.shift()!.mesh);
  }
  /** `u` runs from 0, fresh, to 1, gone. */
  private wilt(flower: Flower, u: number): void {
    if (!flower.fresh.size) flower.mesh.traverse((part) => {
      if (part instanceof THREE.Mesh) flower.fresh.set(part, (part.material as THREE.MeshStandardMaterial).color.clone());
    });
    const droop = smooth(clamp01(u / 0.6));
    // A few shared shades: a new material for every flower is far too slow in a storm of keys.
    const step = Math.ceil(droop * 8);
    if (step !== flower.step) {
      flower.step = step;
      for (const [part, fresh] of flower.fresh) part.material = mat(`#${fresh.clone().lerp(WILTED, step / 8).getHexString()}`);
    }
    flower.head.rotation.z = droop * 1.9 * flower.lean;
    flower.head.scale.setScalar(1 - droop * 0.3);
    flower.mesh.rotation.z = droop * 0.55 * flower.lean;
  }
  breeze(): void {
    this.gust = 1;
  }
  update(dt: number): void {
    if (isFelt() && typeof this.cut === 'function') this.root.add((this.cut = this.cut()));
    if (typeof this.cut !== 'function') this.cut.visible = isFelt();
    this.tufts.visible = !isFelt();
    this.t += dt;
    this.gust = Math.max(0, this.gust - dt / 3.5);
    const wind = Math.sin(this.gust * Math.PI);
    this.trees.forEach((tree, i) => (tree.rotation.z = Math.sin(this.t * (0.9 + wind * 0.6) + i) * (0.018 + wind * 0.05) - wind * 0.09));
    for (const cloud of this.clouds) {
      cloud.position.x += dt * (0.14 + wind * 1.3);
      if (cloud.position.x > 21) cloud.position.x = -21;
    }
    this.flakes.forEach((flake, i) => {
      flake.position.y -= dt * 0.75;
      flake.position.x += dt * (Math.sin(this.t + i) * 0.35 + wind * 2.4);
      flake.rotation.z = Math.sin(this.t * 1.5 + i) * 0.8;
      if (flake.position.y < 0) flake.position.y = 11;
      if (flake.position.x > 12) flake.position.x -= 24;
    });
    this.blossoms = this.blossoms.filter((one) => {
      one.age += dt;
      const grow = clamp01(one.age / 0.35), wilted = clamp01((one.age - one.stands) / WILT_S);
      if (wilted > 0) this.wilt(one, wilted);
      const over = 1 + Math.sin(grow * Math.PI) * 0.35;
      one.mesh.scale.setScalar(Math.max(0.01, grow * over * smooth(clamp01((1 - wilted) / 0.35)) * 1.15));
      if (wilted < 1) return true;
      this.root.remove(one.mesh);
      return false;
    });
  }
}
