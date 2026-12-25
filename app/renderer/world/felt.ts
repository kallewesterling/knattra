import * as THREE from 'three';
import { dice } from './kit';
import { LAYERS } from './seams';

/** The felt world: the same shapes, seen as needle-felted wool, knitting and thread. Every lit
    material can be either, and one switch turns them all, so that nothing has to be built again. */
const on = { value: 0 };
const fibres: { value: THREE.Texture | null } = { value: null };
/** Pictures a second of a film made by hand. Key presses do not wait for the next one. */
export const FILM_FPS = 12;
let layers = 1;

export const isFelt = (): boolean => on.value === 1;
/** `simple` leaves out the loose fibres, for a slow computer. */
export function setFelt(felt: boolean, simple: boolean): void {
  if (felt) fibres.value ??= wool();
  on.value = felt ? 1 : 0;
  layers = felt && !simple ? LAYERS + 1 : 1;
}
/** For shaders of our own, such as the sky. */
export const FELT_UNIFORMS = { feltOn: on, feltFibres: fibres };

// Loose fibres are drawn as thin layers over the shape. They throw no shadow.
const draw = (count: () => number) => function (this: THREE.Mesh): void {
  const { geometry } = this;
  if (geometry instanceof THREE.InstancedBufferGeometry) geometry.instanceCount = count();
};
THREE.Mesh.prototype.onBeforeRender = draw(() => layers);
THREE.Mesh.prototype.onBeforeShadow = draw(() => 1);

/** Carded wool that can be repeated. Red: long fine fibres. Green: how high a loose fibre stands,
    where there is one. Blue and alpha: how the fibres slope to the side and up. */
function wool(): THREE.Texture {
  const size = 512, roll = dice(23);
  const sheet = (): CanvasRenderingContext2D =>
    Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext('2d', { willReadFrequently: true })!;
  const strands = (g: CanvasRenderingContext2D, count: number, long: [number, number], wide: [number, number], ink: () => string): void => {
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = roll(0, size), y = roll(0, size), a = roll(0, Math.PI * 2), length = roll(...long);
      const [cos, sin] = [Math.cos(a), Math.sin(a)], b1 = roll(-0.35, 0.35) * length, b2 = roll(-0.35, 0.35) * length;
      const at = (along: number, side: number): [number, number] => [x + cos * along * length - sin * side, y + sin * along * length + cos * side];
      g.strokeStyle = ink();
      g.lineWidth = roll(...wide);
      const points = [at(0, 0), at(0.33, b1), at(0.66, b2), at(1, 0)];
      const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
      // Again on the other side of every edge it crosses, so that no edge shows.
      for (const ox of [0, -size, size]) for (const oy of [0, -size, size]) {
        if (Math.max(...xs) + ox < 0 || Math.min(...xs) + ox > size || Math.max(...ys) + oy < 0 || Math.min(...ys) + oy > size) continue;
        const [p0, p1, p2, p3] = points.map(([px, py]) => [px + ox, py + oy] as const) as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
        g.beginPath();
        g.moveTo(...p0);
        g.bezierCurveTo(...p1, ...p2, ...p3);
        g.stroke();
      }
    }
  };
  const lying = sheet(), loose = sheet();
  lying.fillStyle = '#7a7a7a';
  lying.fillRect(0, 0, size, size);
  strands(lying, 5000, [50, 150], [1.2, 2.6], () => (roll() < 0.55 ? `rgb(255 255 255 / ${roll(0.06, 0.26)})` : `rgb(0 0 0 / ${roll(0.05, 0.2)})`));
  lying.filter = 'none';
  loose.fillStyle = '#000';
  loose.fillRect(0, 0, size, size);
  strands(loose, 1100, [40, 130], [1.3, 2.2], () => { const h = Math.round(255 * roll(0.25, 1) ** 1.4); return `rgb(${h} ${h} ${h})`; });
  const low = lying.getImageData(0, 0, size, size).data, high = loose.getImageData(0, 0, size, size).data;
  const height = (x: number, y: number): number => low[(((y + size) % size) * size + ((x + size) % size)) * 4]!;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    data.set([
      height(x, y), high[i]!,
      THREE.MathUtils.clamp(128 + (height(x + 1, y) - height(x - 1, y)) / 2, 0, 255),
      THREE.MathUtils.clamp(128 + (height(x, y + 1) - height(x, y - 1)) / 2, 0, 255),
    ], i);
  }
  const made = new THREE.DataTexture(data, size, size);
  made.generateMipmaps = true;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.magFilter = THREE.LinearFilter;
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.anisotropy = 4;
  made.needsUpdate = true;
  return made;
}

const VERTEX = `
#include <begin_vertex>
{
  mat3 m = mat3(modelMatrix);
  #ifdef USE_INSTANCING
    m = m * mat3(instanceMatrix);
  #endif
  feltScale = max(vec3(length(m[0]), length(m[1]), length(m[2])), vec3(0.0001));
  feltAt = position * feltScale; // as large as in the world, so that all wool is equally coarse
  feltNormal = normalize(normal / feltScale);
  feltKind = feltShape;
  feltTurn = normalMatrix * mat3(1.0);
  feltUp = feltLayer;
  if (feltOn > 0.5 && feltLayer > 0.0) {
    float kind = floor(feltShape.w + 0.5);
    float thick = kind == 2.0 ? min(feltScale.x, min(feltScale.y, feltScale.z)) : kind == 6.0 ? feltShape.x * feltScale.x : kind == 4.0 ? 0.3 : 0.16;
    float nap = thick < 0.09 ? 0.0 : min(0.085, thick * 0.28);
    if (kind == 5.0 || kind == 7.0 || thick > 1.9 || (kind == 3.0 && feltShape.y * feltScale.y < 0.12)) nap = 0.0; // pressed flat
    if (nap == 0.0) transformed = vec3(0.0); // no loose fibres here
    else transformed += feltNormal * nap * feltLayer / feltScale;
  }
}`;
const VARYINGS = 'varying vec3 feltAt; varying vec3 feltNormal; varying vec3 feltScale; varying vec4 feltKind; varying mat3 feltTurn; varying float feltUp;\n';
const HELPERS = `
uniform float feltOn;
uniform sampler2D feltFibres;
// Wool from three sides, blended. lean is which way the fibres slope, in the shape's own directions.
vec2 feltWool(vec3 p, vec3 n, out vec3 lean) {
  vec3 w = pow(abs(normalize(n)), vec3(5.0));
  w /= w.x + w.y + w.z;
  vec4 x = texture2D(feltFibres, p.yz), y = texture2D(feltFibres, p.zx + 0.37), z = texture2D(feltFibres, p.xy + 0.71);
  lean = vec3(0.0, x.ba - 0.5) * w.x + vec3(y.a - 0.5, 0.0, y.b - 0.5) * w.y + vec3(z.ba - 0.5, 0.0) * w.z;
  return x.rg * w.x + y.rg * w.y + z.rg * w.z;
}
// Stocking stitch: columns of small slanting loops. Gives the height, and the slope to the side and up.
vec3 feltKnit(vec2 q) {
  float side = fract(q.x) - 0.5, row = fract(q.y + abs(side) * 1.1) - 0.5;
  vec2 d = vec2((abs(side) - 0.25) / 0.27, row / 0.56);
  return vec3(sqrt(max(0.0, 1.0 - dot(d, d))), d.x * sign(side), d.y);
}
// Blanket stitch: short threads over an edge, "from" it and "along" it. 1 on a thread.
float feltStitch(float from, float along, float pitch) {
  float across = abs(fract(along / pitch) - 0.5) * pitch;
  return (1.0 - smoothstep(0.045, 0.085, across / pitch)) * (1.0 - smoothstep(pitch * 0.68, pitch * 0.76, from)) * step(-0.06, from);
}
`;
const COLOR = `
#include <color_fragment>
vec3 feltLean = vec3(0.0), feltFold = vec3(0.0);
float feltSoft = 0.0;
if (feltOn > 0.5) {
  float kind = floor(feltKind.w + 0.5), y = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  // Small and black is an eye: a glass bead. Its little highlight is glass too.
  float small = kind == 2.0 ? max(feltScale.x, max(feltScale.y, feltScale.z)) : 1.0;
  feltSoft = small < 0.075 || (small < 0.4 && y < 0.03) ? 0.0 : 1.0;
  vec2 w = feltWool(feltAt * 0.4, feltNormal, feltLean);
  if (feltUp > 0.0) { // matted flat towards the eye, and loose only round the outline
    #ifdef FLAT_SHADED
      discard;
    #else
      float towards = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      if (feltSoft < 0.5 || w.g < feltUp * 0.75 + 0.12 + smoothstep(0.35, 0.8, towards)) discard;
    #endif
  }
  vec3 h = feltKind.xyz * feltScale, n = abs(feltNormal), p = feltAt;
  float shade = 1.0, thread = 0.0;
  bool cone = kind == 4.0 && feltKind.x < feltKind.y * 0.5 && n.y < 0.95 && h.y > 0.4;
  if (cone || kind == 7.0) {
    vec2 q; vec3 sideways, up;
    if (cone) {
      float turns = floor(h.y * 6.2832 / 0.27), a = atan(feltAt.z, feltAt.x);
      q = vec2(a / 6.2832 * turns, p.y / 0.21);
      sideways = vec3(-sin(a), 0.0, cos(a)); up = vec3(0.0, 1.0, 0.0);
    } else if (n.y > max(n.x, n.z)) { q = p.zx / vec2(0.27, 0.21); sideways = vec3(0.0, 0.0, 1.0); up = vec3(1.0, 0.0, 0.0); }
    else if (n.z > n.x) { q = p.xy / vec2(0.27, 0.21); sideways = vec3(1.0, 0.0, 0.0); up = vec3(0.0, 1.0, 0.0); }
    else { q = p.zy / vec2(0.27, 0.21); sideways = vec3(0.0, 0.0, 1.0); up = vec3(0.0, 1.0, 0.0); }
    vec3 loop_ = feltKnit(q);
    shade = mix(0.42, 1.12, loop_.x);
    feltFold = (sideways * loop_.y + up * loop_.z) * 0.75;
  } else if (kind == 3.0) {
    // The broadest upright side is sewn along its edges, or the top of something flat.
    float broad = h.y < 0.12 ? n.y : h.x >= h.z ? n.z : n.x;
    vec4 side = h.y < 0.12 ? vec4(p.xz, h.xz) : h.x >= h.z ? vec4(p.xy, h.xy) : vec4(p.zy, h.zy);
    if (broad > 0.8 && min(side.z, side.w) > 0.38) {
      vec2 far = side.zw - abs(side.xy) - 0.03;
      thread = max(feltStitch(far.x, side.y, 0.25) * step(0.1, far.y), feltStitch(far.y, side.x, 0.25) * step(0.1, far.x));
    }
  } else if (kind == 5.0) {
    vec2 q = p.xz / feltScale.xz;
    thread = feltStitch((feltKind.x - length(q)) * 0.9, atan(q.y, q.x) / 6.2832 * 130.0 * 0.46, 0.46);
  }
  vec3 wool = mix(vec3(y), diffuseColor.rgb, 0.86);
  wool *= (1.0 + (w.r - 0.5) * 0.7) * shade;
  if (feltUp > 0.0) wool = mix(wool, vec3(y), 0.1) * (1.0 + feltUp * 0.35); // loose fibres catch the light
  else wool *= 0.9;
  vec3 yarn = y > 0.5 ? diffuseColor.rgb * 0.55 : mix(diffuseColor.rgb, vec3(0.95, 0.88, 0.74), 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb * (y < 0.03 ? 0.5 : 1.0), mix(wool, yarn, feltUp > 0.0 ? 0.0 : thread), feltSoft);
}`;
const ROUGH = `
#include <roughnessmap_fragment>
if (feltOn > 0.5) roughnessFactor = mix(0.13, 1.0, feltSoft);`;
const NORMAL = `
#include <normal_fragment_maps>
float feltEdge = 0.0;
if (feltOn > 0.5) {
  feltEdge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  normal = normalize(normal + feltTurn * (feltFold - feltLean * 1.3) * feltSoft);
}`;
const LIGHT = `
if (feltOn > 0.5) {
  // Light goes a little way into wool and out again, most at the edge. A bead mirrors a warm lamp.
  vec3 woolly = totalDiffuse * (1.0 + pow(feltEdge, 2.0) * 0.55);
  float lamp = smoothstep(0.72, 0.86, normal.x) * smoothstep(0.99, 0.93, normal.x) * smoothstep(0.5, 0.15, abs(normal.y + 0.1));
  outgoingLight = mix(outgoingLight + vec3(1.0, 0.52, 0.16) * lamp * 0.4 * step(dot(diffuseColor.rgb, vec3(1.0)), 0.3), woolly + totalEmissiveRadiance, feltSoft);
}
#include <opaque_fragment>`;

const swap = (source: string, from: string, to: string): string => {
  if (!source.includes(from)) throw new Error(`Three.js has changed: no ${from}`);
  return source.replace(from, () => to);
};
// Once, in Three.js's own copy: doing it for each material held up the picture when many were made.
const { physical } = THREE.ShaderLib;
physical.vertexShader = `attribute vec4 feltShape;\nattribute float feltLayer;\nuniform float feltOn;\n${VARYINGS}${swap(physical.vertexShader, '#include <begin_vertex>', VERTEX)}`;
let fragment = swap(physical.fragmentShader, '#include <color_fragment>', COLOR);
fragment = swap(fragment, '#include <roughnessmap_fragment>', ROUGH);
fragment = swap(fragment, '#include <normal_fragment_maps>', NORMAL);
fragment = swap(fragment, '#include <opaque_fragment>', LIGHT);
physical.fragmentShader = VARYINGS + swap(fragment, 'void main() {', `${HELPERS}void main() {`);
// Every material shares the one switch.
THREE.MeshStandardMaterial.prototype.onBeforeCompile = (shader) => void Object.assign(shader.uniforms, FELT_UNIFORMS);
