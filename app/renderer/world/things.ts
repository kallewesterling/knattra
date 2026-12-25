import * as THREE from 'three';
import { ball, block, C, drum, group, hoop, mat, put, rod, tube } from './kit';
import { eyes, mouth, rig, type Rig } from './rig';

// ---------- things for Ord, about two and a half high, standing on y = 0 ----------
export const thing = (...parts: THREE.Object3D[]): Rig => rig({ body: group(...parts) });
export function lathe(color: string, outline: [number, number][]): THREE.Mesh {
  const curve = new THREE.SplineCurve(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const made = new THREE.Mesh(new THREE.LatheGeometry(curve.getPoints(48), 48), mat(color));
  (made.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  made.castShadow = made.receiveShadow = true;
  return made;
}

export const boll = (): Rig => {
  // Six coloured wedges, like a beach ball.
  const parts = [C.red, C.white, C.blue, C.yellow, C.green, C.white].map((color, i) => {
    const wedge = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 32, (i * Math.PI) / 3, Math.PI / 3), mat(color));
    wedge.castShadow = true;
    return wedge;
  });
  return thing(put(group(...parts, ball(C.white, [0.2, 0.06, 0.2], [0, 1.08, 0])), [0, 1.1, 0], [0.45, 0.3, -0.25]));
};
export const cykel = (): Rig => {
  const wheel = (z: number): THREE.Group => {
    const spokes = [0, 1, 2, 3].map((i) => rod(C.grey, 0.018, 1.2, [0, 0, 0], [0, 0, (i * Math.PI) / 4]));
    return put(group(hoop(C.black, 0.62, 0.085), ball(C.darkGrey, 0.1), ...spokes), [z, 0.7, 0]);
  };
  const wheels = [wheel(-0.95), wheel(0.95)];
  const frame = tube(C.red, [[-0.95, 0.7, 0], [-0.45, 1.05, 0], [-0.3, 1.45, 0]], 0.07);
  return { ...thing(...wheels, frame,
    rod(C.red, 0.07, 1.15, [0.18, 1.4, 0], [0, 0, Math.PI / 2 - 0.08]), rod(C.red, 0.07, 1.2, [0.22, 1.02, 0], [0, 0, -0.85]),
    rod(C.red, 0.07, 1.05, [-0.45, 0.68, 0], [0, 0, Math.PI / 2]), rod(C.red, 0.07, 1.15, [0.82, 1.2, 0], [0, 0, 0.24]),
    rod(C.grey, 0.045, 0.4, [-0.33, 1.6, 0]), ball(C.darkBrown, [0.32, 0.1, 0.17], [-0.36, 1.8, 0]),
    rod(C.grey, 0.045, 0.75, [0.7, 1.8, 0], [Math.PI / 2, 0, 0]), rod(C.black, 0.07, 0.24, [0.7, 1.8, 0.36], [Math.PI / 2, 0, 0]),
    rod(C.black, 0.07, 0.24, [0.7, 1.8, -0.36], [Math.PI / 2, 0, 0]), ball(C.darkGrey, 0.17, [0.02, 0.66, 0])), wheels };
};
export const docka = (): Rig => {
  const skin = '#f2c29b', hair = '#8a4b2b';
  const head = put(group(ball(skin, [0.6, 0.58, 0.55]), ball(hair, [0.66, 0.52, 0.58], [0, 0.18, -0.1]),
    ball(C.pink, [0.12, 0.08, 0.05], [-0.33, -0.14, 0.43]), ball(C.pink, [0.12, 0.08, 0.05], [0.33, -0.14, 0.43])), [0, 1.95, 0]);
  const pair = eyes(0.21, 0.0, 0.49, 0.085), lips = mouth(-0.24, 0.49, 0.13);
  head.add(...pair, lips);
  for (const side of [-1, 1]) head.add(ball(hair, 0.27, [side * 0.68, 0.02, -0.05]), ball(C.yellow, 0.09, [side * 0.53, 0.1, 0]));
  const flaps = [-1, 1].map((side) => put(group(rod(C.blue, 0.14, 0.45, [0, -0.15, 0]), rod(skin, 0.1, 0.45, [0, -0.42, 0])), [side * 0.34, 1.32, 0], [0, 0, side * 0.75]));
  return { ...thing(drum(C.blue, 0.26, 0.72, 0.95, [0, 0.92, 0]), ball(C.white, 0.07, [0, 1.2, 0.33]), ball(C.white, 0.07, [0, 0.95, 0.46]), head, ...flaps,
    ...[-1, 1].flatMap((side) => [rod(skin, 0.12, 0.55, [side * 0.22, 0.32, 0]), ball(C.red, [0.16, 0.12, 0.23], [side * 0.22, 0.1, 0.06])])), head, eyes: pair, mouth: lips, flaps };
};
export const jordgubbe = (): Rig => {
  const berry = lathe(C.red, [[0.001, 0], [0.4, 0.25], [0.85, 1.05], [0.88, 1.5], [0.5, 1.85], [0.001, 1.88]]);
  const seeds = Array.from({ length: 44 }, (_, i) => {
    const y = 0.35 + (i % 11) * 0.13, a = i * 2.39996;
    const r = y < 1.05 ? 0.45 + (y - 0.25) * 0.54 : 0.9 - Math.max(0, y - 1.5) * 1.1;
    return ball(C.yellow, [0.035, 0.055, 0.035], [Math.cos(a) * r, y, Math.sin(a) * r]);
  });
  const leaves = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;
    return ball(C.green, [0.16, 0.055, 0.42], [Math.sin(a) * 0.4, 1.86, Math.cos(a) * 0.4], [0.3, a, 0]);
  });
  return thing(berry, ...seeds, ...leaves, tube(C.darkGreen, [[0, 1.85, 0], [0.03, 2.1, 0], [0.16, 2.3, 0]], 0.07));
};
export const lampa = (): Rig => {
  const glow = ball('#fff3b8', 0.36, [0, 1.6, 0]);
  glow.material = new THREE.MeshBasicMaterial({ color: '#fff3b8' });
  glow.castShadow = false;
  const top = put(group(put(group(glow, lathe(C.yellow, [[0.95, 1.35], [0.8, 1.75], [0.55, 2.25], [0.42, 2.4]])), [0, -1.4, 0])), [0, 1.4, 0]);
  return { ...thing(drum(C.blue, 0.5, 0.62, 0.18, [0, 0.09, 0]), rod(C.blue, 0.1, 1.5, [0, 0.8, 0]), top), move: (t, joy) => { // it nods, and the light swells
    top.rotation.z = Math.sin(t * 1.5) * (0.16 + joy * 0.1);
    glow.scale.setScalar(0.36 + Math.sin(t * 1.5) * 0.06);
  } };
};
export const mane = (): Rig => {
  const outline = new THREE.Shape();
  outline.absarc(0, 0, 1.2, Math.PI * 0.32, Math.PI * 1.68, false);
  outline.absarc(0.62, 0, 1.0, Math.PI * 1.56, Math.PI * 0.44, true);
  const moon = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.25, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 8, curveSegments: 40 }), mat(C.yellow));
  moon.castShadow = true;
  const pair = eyes(0.13, 0, 0, 0.09), lips = mouth(-0.28, 0.42, 0.14);
  const face = put(group(...pair, lips), [-0.72, 0.22, 0]);
  for (const eye of pair) eye.position.z = 0.42;
  const star = (x: number, y: number, s: number): THREE.Mesh => ball(C.cream, [s, s, s * 0.5], [x, y, 0.1]);
  const stars = [star(0.55, 0.45, 0.13), star(0.85, -0.2, 0.1), star(0.4, -0.35, 0.07)];
  const all = put(group(moon, face, ...stars), [0.2, 1.4, 0], [0, 0, -0.2]);
  return { ...thing(all), eyes: pair, mouth: lips, move: (t, joy) => { // rocks like a cradle
    all.rotation.z = -0.2 + Math.sin(t * 1.2) * (0.16 + joy * 0.1);
    stars.forEach((one, i) => one.scale.setScalar([0.13, 0.1, 0.07][i]! * (1 + 0.3 * Math.sin(t * 1.8 + i * 2))));
  } };
};
export const paron = (): Rig => thing(lathe('#b9cc4f', [[0.001, 0.02], [0.6, 0.1], [0.9, 0.7], [0.62, 1.35], [0.4, 1.8], [0.2, 2.02], [0.001, 2.04]]),
  tube(C.darkBrown, [[0, 2, 0], [0.04, 2.2, 0], [0.15, 2.4, 0]], 0.055), ball(C.green, [0.33, 0.05, 0.15], [0.4, 2.3, 0], [0, 0.3, 0.35]));
export const apple = (): Rig => thing(lathe(C.red, [[0.001, 0.16], [0.35, 0.02], [0.85, 0.4], [1.08, 1.05], [0.88, 1.65], [0.4, 1.82], [0.001, 1.6]]),
  tube(C.darkBrown, [[0, 1.6, 0], [0.03, 1.95, 0], [0.12, 2.2, 0]], 0.06), ball(C.green, [0.37, 0.05, 0.17], [0.42, 2.08, 0], [0, 0.3, 0.35]));
export const sol = (): Rig => {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return rod(C.orange, 0.1, 0.42, [Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0], [0, 0, a - Math.PI / 2]);
  });
  const crown = group(...rays);
  const pair = eyes(0.28, 0.12, 0.3, 0.1), lips = mouth(-0.22, 0.32, 0.2);
  const face = group(ball(C.yellow, [0.86, 0.86, 0.36]), ...pair, lips, crown,
    ball(C.orange, [0.13, 0.08, 0.05], [-0.5, -0.12, 0.27]), ball(C.orange, [0.13, 0.08, 0.05], [0.5, -0.12, 0.27]));
  return { ...thing(put(face, [0, 1.45, 0])), eyes: pair, mouth: lips, move: (t, joy) => { // the rays go round
    crown.rotation.z = -t * 0.4;
    crown.scale.setScalar(1 + Math.sin(t * 1.8) * 0.04 + joy * 0.08);
  } };
};
export const vante = (): Rig => thing(ball(C.blue, [0.68, 0.85, 0.32], [0, 1.5, 0]), block(C.blue, [1.22, 0.9, 0.56], [0, 1.0, 0], 0.27),
  ball(C.blue, [0.26, 0.5, 0.25], [0.78, 1.2, 0], [0, 0, -0.6]), block(C.white, [1.32, 0.45, 0.66], [0, 0.42, 0], 0.2),
  ...[-0.38, 0, 0.38].map((x) => ball(C.white, [0.09, 0.09, 0.05], [x, 1.35, 0.3])), ball(C.red, [0.14, 0.14, 0.06], [0, 1.75, 0.28]));
export const yoghurt = (): Rig => {
  const pot = drum(C.white, 0.82, 0.6, 1.35, [0, 0.7, 0]);
  const berries: [number, number][] = [[-0.3, 0.2], [0.25, 0.32], [0.08, -0.3]];
  const spoon = put(group(rod(C.grey, 0.055, 1.5, [0, 0.7, 0])), [0, 1.2, 0]);
  return { ...thing(pot, drum(C.pink, 0.79, 0.68, 0.6, [0, 0.72, 0.012]), hoop(C.white, 0.82, 0.07, [0, 1.38, 0], [Math.PI / 2, 0, 0]),
    ball('#fff2f2', [0.78, 0.2, 0.78], [0, 1.36, 0]), ...berries.map(([x, z]) => ball(C.red, 0.15, [x, 1.56, z])),
    spoon, ball(C.red, [0.2, 0.22, 0.06], [0, 0.72, 0.72])), move: (t) => { // it stirs itself
    spoon.rotation.set(Math.sin(t * 1.7) * 0.36, 0, Math.cos(t * 1.7) * 0.36);
  } };
};
export const ora = (): Rig => {
  const skin = '#f0bd98', inner = '#d99778';
  return thing(ball(skin, [0.72, 0.95, 0.26], [0, 1.55, 0]), ball(skin, [0.42, 0.45, 0.26], [-0.12, 0.62, 0]),
    tube(skin, [[-0.42, 1.2, 0.2], [-0.52, 1.8, 0.22], [-0.1, 2.3, 0.22], [0.42, 2.05, 0.22], [0.5, 1.5, 0.2], [0.22, 1.05, 0.2], [0.05, 0.6, 0.18]], 0.14),
    ball(inner, [0.42, 0.62, 0.1], [-0.03, 1.55, 0.22]), tube(skin, [[-0.25, 1.35, 0.3], [0.05, 1.55, 0.33], [0.05, 1.95, 0.3]], 0.1), ball('#8c5642', [0.13, 0.16, 0.06], [-0.2, 1.25, 0.3]));
};

// ---------- things that go ----------
/** A wheel on a car seen from its side: the axle runs along z. */
const wheel = (x: number, r: number, z: number): THREE.Group => put(group(
  drum(C.black, r, r, 0.3, [0, 0, 0], [Math.PI / 2, 0, 0]), drum(C.cream, r * 0.5, r * 0.5, 0.33, [0, 0, 0], [Math.PI / 2, 0, 0]),
  ball(C.darkGrey, [r * 0.13, r * 0.13, 0.18], [0, r * 0.3, 0])), [x, r, z]);
export const pairOf = (x: number, r: number, z: number): THREE.Group[] => [wheel(x, r, z), wheel(x, r, -z)];
/** Vehicles are seen from the side, going right, and turned a little toward the child. */
export function vehicle(wheels: THREE.Group[], ...parts: THREE.Object3D[]): Rig {
  const inner = group(...wheels, ...parts);
  inner.rotation.y = -0.35;
  return { ...rig({ body: group(inner) }), wheels };
}
export const glassBlock = (size: [number, number, number], at: [number, number, number]): THREE.Mesh => block(C.glass, size, at, 0.1);
export const lights = (x: number, y: number, z: number, color: string = C.yellow): THREE.Mesh[] => [ball(color, [0.09, 0.15, 0.15], [x, y, z]), ball(color, [0.09, 0.15, 0.15], [x, y, -z])];

export const bil = (): Rig => vehicle([...pairOf(-0.78, 0.36, 0.52), ...pairOf(0.78, 0.36, 0.52)],
  block(C.red, [2.6, 0.72, 1.15], [0, 0.72, 0], 0.32), block(C.red, [1.45, 0.75, 1.02], [-0.12, 1.3, 0], 0.32),
  glassBlock([0.56, 0.42, 1.08], [-0.44, 1.32, 0]), glassBlock([0.5, 0.42, 1.08], [0.2, 1.32, 0]), glassBlock([0.1, 0.42, 0.75], [0.6, 1.3, 0]), ...lights(1.27, 0.8, 0.36));
export const buss = (): Rig => vehicle([...pairOf(-1.0, 0.36, 0.56), ...pairOf(1.0, 0.36, 0.56)],
  block(C.blue, [3.3, 1.55, 1.25], [0, 1.18, 0], 0.26), block(C.white, [3.34, 0.18, 1.29], [0, 0.88, 0], 0.08),
  ...[-1.15, -0.45, 0.25].map((x) => glassBlock([0.56, 0.56, 1.3], [x, 1.45, 0])), glassBlock([0.46, 1.05, 1.3], [1.0, 1.22, 0]), glassBlock([0.1, 0.65, 0.95], [1.64, 1.4, 0]), ...lights(1.63, 0.72, 0.4));
export const tag = (): Rig => {
  const w = [...pairOf(-0.95, 0.42, 0.45), ...pairOf(-0.1, 0.3, 0.45), ...pairOf(0.7, 0.3, 0.45)];
  return vehicle(w, block(C.darkGrey, [2.7, 0.22, 0.95], [0, 0.55, 0], 0.1), rod(C.green, 0.52, 2.1, [0.3, 1.12, 0], [0, 0, Math.PI / 2]),
    block(C.red, [0.95, 1.5, 1.1], [-0.9, 1.35, 0], 0.16), block(C.darkBrown, [1.2, 0.16, 1.3], [-0.9, 2.15, 0], 0.07), glassBlock([0.5, 0.48, 1.14], [-0.9, 1.6, 0]),
    drum(C.darkGrey, 0.24, 0.16, 0.55, [0.85, 1.85, 0]), hoop(C.yellow, 0.52, 0.055, [0.45, 1.12, 0], [0, Math.PI / 2, 0]), hoop(C.yellow, 0.52, 0.055, [0.95, 1.12, 0], [0, Math.PI / 2, 0]),
    ball(C.yellow, 0.19, [0.2, 1.68, 0]), ball(C.yellow, [0.12, 0.17, 0.17], [1.36, 1.2, 0]), drum(C.red, 0.12, 0.5, 0.42, [1.3, 0.42, 0], [0, 0, -0.5]));
};
export const brandbil = (): Rig => vehicle([...pairOf(-0.95, 0.38, 0.56), ...pairOf(0.98, 0.38, 0.56)],
  block(C.red, [2.0, 1.05, 1.2], [-0.62, 1.0, 0], 0.16), block(C.red, [1.15, 1.45, 1.22], [1.0, 1.18, 0], 0.25), block(C.white, [3.28, 0.15, 1.27], [-0.02, 0.8, 0], 0.07),
  glassBlock([0.55, 0.52, 1.27], [1.05, 1.5, 0]), glassBlock([0.1, 0.55, 0.95], [1.56, 1.45, 0]), ball(C.blue, [0.17, 0.17, 0.3], [0.95, 1.97, 0]),
  ...[-0.28, 0.28].map((z) => rod(C.cream, 0.05, 2.5, [-0.65, 1.85, z], [0, 0, Math.PI / 2 - 0.1])),
  ...[-1.6, -1.2, -0.8, -0.4, 0, 0.35].map((x) => rod(C.cream, 0.04, 0.56, [x, 1.76 + (x + 1.6) * 0.1, 0], [Math.PI / 2, 0, 0])), ...lights(1.56, 0.75, 0.42));
export const traktor = (): Rig => vehicle([...pairOf(-0.72, 0.74, 0.56), ...pairOf(0.95, 0.4, 0.46)],
  block(C.green, [1.6, 0.72, 0.74], [0.6, 1.08, 0], 0.2), block(C.green, [0.95, 0.6, 0.9], [-0.55, 1.05, 0], 0.18),
  glassBlock([0.85, 0.8, 0.8], [-0.52, 1.72, 0]), block(C.yellow, [1.15, 0.16, 1.1], [-0.52, 2.2, 0], 0.07), rod(C.darkGrey, 0.07, 0.75, [0.85, 1.75, 0]),
  ball(C.yellow, [0.07, 0.13, 0.13], [1.41, 1.15, 0.2]), ball(C.yellow, [0.07, 0.13, 0.13], [1.41, 1.15, -0.2]));
export const flygplan = (): Rig => {
  const blades = put(group(rod(C.darkGrey, 0.06, 1.15), ball(C.yellow, 0.15)), [1.5, 1.2, 0], [0, Math.PI / 2, 0]);
  const inner = group(ball(C.yellow, [1.45, 0.52, 0.52], [0, 1.2, 0]), ball(C.glass, [0.42, 0.34, 0.34], [0.28, 1.62, 0]),
    ball(C.red, [0.42, 0.075, 1.75], [0.2, 1.15, 0]), ball(C.red, [0.26, 0.06, 0.68], [-1.2, 1.32, 0]), ball(C.red, [0.27, 0.48, 0.07], [-1.24, 1.66, 0], [0, 0, 0.35]), blades);
  inner.rotation.set(0.28, -0.35, 0.06);
  return { ...rig({ body: group(inner) }), wheels: [blades] };
};
export const ballong = (): Rig => {
  const colors = [C.red, C.yellow, C.red, C.yellow, C.red, C.yellow, C.red, C.yellow];
  const top = group(...colors.map((color, i) => {
    const part = new THREE.Mesh(new THREE.SphereGeometry(1.05, 8, 32, (i * Math.PI) / 4, Math.PI / 4), mat(color));
    part.castShadow = true;
    return part;
  }));
  top.scale.y = 1.1;
  top.position.y = 2;
  return thing(top, drum(C.red, 0.5, 0.26, 0.3, [0, 0.93, 0]), block(C.brown, [0.6, 0.42, 0.6], [0, 0.24, 0], 0.1),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => rod(C.cream, 0.02, 0.55, [x! * 0.24, 0.66, z! * 0.24])));
};
export const bat = (): Rig => {
  const hull = lathe(C.red, [[0.001, 0], [0.55, 0.05], [0.9, 0.4], [1.0, 0.8]]);
  hull.scale.set(1.5, 0.85, 0.68);
  const inner = group(hull, put(drum(C.cream, 0.98, 0.98, 0.06, [0, 0.66, 0]), [0, 0.66, 0]), block(C.white, [1.25, 0.6, 0.8], [-0.1, 0.98, 0], 0.13), glassBlock([0.3, 0.3, 0.84], [0.22, 1.02, 0]), glassBlock([0.3, 0.3, 0.84], [-0.35, 1.02, 0]),
    drum(C.blue, 0.21, 0.24, 0.7, [-0.15, 1.6, 0]), drum(C.white, 0.225, 0.225, 0.16, [-0.15, 1.7, 0]));
  inner.children[1]!.scale.set(1.47, 1, 0.66);
  inner.rotation.y = -0.35;
  return rig({ body: group(inner) });
};
