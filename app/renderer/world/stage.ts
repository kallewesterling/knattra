import * as THREE from 'three';
import { FELT_UNIFORMS, isFelt } from './felt';
import { Film } from './film';
import { clamp01, dice, ease } from './kit';

/** One moment of light. The session moves slowly from one to the next. */
interface Light { top: string; bottom: string; sun: string; sunPower: number; fill: number; angle: number }
const DAY: Light[] = [
  { top: '#8ccdf0', bottom: '#fbe6c8', sun: '#ffe0b0', sunPower: 2.0, fill: 2.1, angle: 0.25 }, // 0 morning
  { top: '#79c8f2', bottom: '#d8f0f7', sun: '#fff3dc', sunPower: 2.5, fill: 2.3, angle: 0.42 }, // 1 day
  { top: '#7fb4dd', bottom: '#ffd9a0', sun: '#ffc87a', sunPower: 2.3, fill: 1.9, angle: 0.7 }, // 2 golden
  { top: '#4a5b99', bottom: '#f0a987', sun: '#ff9f6b', sunPower: 1.1, fill: 1.4, angle: 0.9 }, // 3 dusk
  { top: '#1d2550', bottom: '#41518a', sun: '#a9bbf0', sunPower: 0.75, fill: 0.75, angle: 0.35 }, // 4 night
];
const SEA: Light[] = [
  { top: '#5cc0dc', bottom: '#1f7fae', sun: '#e9fbff', sunPower: 1.9, fill: 1.7, angle: 0.4 },
  { top: '#62c8e2', bottom: '#2388b8', sun: '#f2fdff', sunPower: 2.2, fill: 1.9, angle: 0.45 },
  { top: '#5fb4c8', bottom: '#2a7a9e', sun: '#ffe2b0', sunPower: 1.8, fill: 1.6, angle: 0.6 },
  { top: '#3a6f9e', bottom: '#1f4f7c', sun: '#c8b8d8', sunPower: 1.0, fill: 1.2, angle: 0.7 },
  { top: '#17305c', bottom: '#10233f', sun: '#9fc0f0', sunPower: 0.6, fill: 0.8, angle: 0.4 },
];

/** The ordinary view: how high and far away the eye is, and the height it looks at. */
const VIEW = { y: 6.4, z: 18.5, at: 1.75 };

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  private renderer: THREE.WebGLRenderer;
  private sky: THREE.ShaderMaterial;
  private sun = new THREE.DirectionalLight('#ffffff', 2);
  private fill = new THREE.HemisphereLight('#ffffff', '#c4cba4', 1.5);
  private stars: THREE.Points;
  private starSizes: Float32Array;
  private base: Float32Array;
  private lights = DAY;
  /** 0 in sunshine, towards 1 under dark clouds. */
  gloom = 0;
  private grey = new THREE.Color();
  private time = 1;
  private calm = false;
  private frame = 0;
  private film: Film | null = null;
  private filmFits = false;
  /** Pixels that a panel covers on the left, now and wanted. The world fits in the rest. */
  private covered = 0;
  private cover = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    Object.assign(this.sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 60 });
    this.sky = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, ...FELT_UNIFORMS },
      vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform float feltOn; uniform sampler2D feltFibres; varying vec2 p;
        void main() { gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.7, 0.95, p.y)), 1.0);
        if (feltOn > 0.5) { // a painted cloth, dusty and far away
          float y = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          gl_FragColor.rgb = mix(vec3(y), gl_FragColor.rgb, 0.72) * vec3(0.86, 0.8, 0.72);
          gl_FragColor.rgb *= 1.0 + (texture2D(feltFibres, p * vec2(3.4, 2.1)).r - 0.5) * 0.4;
        }
        #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    });
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sky);
    backdrop.frustumCulled = false;
    backdrop.renderOrder = -10;

    const roll = dice(77), count = 90;
    this.base = Float32Array.from({ length: count }, () => roll(2.5, 6));
    this.starSizes = this.base.slice();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(
      Float32Array.from({ length: count * 3 }, (_, i) => [roll(-34, 34), roll(1, 24), -45][i % 3]!), 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(this.starSizes, 1));
    this.stars = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms: { shown: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float size; void main() { gl_PointSize = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float shown; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 0.96, 0.82, shown * smoothstep(0.5, 0.2, d)); }',
    }));
    this.scene.add(backdrop, this.stars, this.sun, this.sun.target, this.fill);
    this.tilt(0);
    addEventListener('resize', () => this.resize());
    this.resize();
    this.light(1);
  }

  setCalm(calm: boolean): void {
    this.calm = calm;
    this.renderer.shadowMap.enabled = !calm;
    this.sun.castShadow = !calm;
    this.resize();
  }
  setUnderWater(sea: boolean): void {
    this.lights = sea ? SEA : DAY;
    this.fill.groundColor.set(sea ? '#9cc9d4' : '#c4cba4');
    this.light(this.time);
  }

  /** `time` runs 0 morning, 1 day, 2 golden, 3 dusk, 4 night. */
  light(time: number): void {
    this.time = Math.min(3.999, Math.max(0, time));
    const i = Math.floor(this.time), f = this.time - i;
    const a = this.lights[i]!, b = this.lights[i + 1]!;
    const mix = (x: string, y: string, into: THREE.Color): THREE.Color => into.set(x).lerp(new THREE.Color(y), f);
    mix(a.top, b.top, this.sky.uniforms.top!.value);
    mix(a.bottom, b.bottom, this.sky.uniforms.bottom!.value);
    mix(a.sun, b.sun, this.sun.color);
    for (const { value } of [this.sky.uniforms.top!, this.sky.uniforms.bottom!] as { value: THREE.Color }[]) {
      // As grey as it is light, so that clouds at dusk do not brighten the sky.
      const y = 0.2126 * value.r + 0.7152 * value.g + 0.0722 * value.b;
      value.lerp(this.grey.setRGB(y * 0.62, y * 0.7, y * 0.82), this.gloom * 0.85);
    }
    this.sun.intensity = (a.sunPower + (b.sunPower - a.sunPower) * f) * (1 - this.gloom * 0.6);
    this.fill.intensity = (a.fill + (b.fill - a.fill) * f) * (1 - this.gloom * 0.1);
    if (isFelt()) { // one lamp, and less light from everywhere
      this.sun.color.lerp(this.grey.set('#ffc98a'), 0.45);
      this.sun.intensity *= 1.25;
      this.fill.intensity *= 0.62;
    }
    const angle = (a.angle + (b.angle - a.angle) * f) * Math.PI;
    this.sun.position.set(-Math.cos(angle) * 16 - 3, 9 + Math.sin(angle) * 9, 13);
    (this.stars.material as THREE.ShaderMaterial).uniforms.shown!.value = clamp01((time - 3) * 1.4);
  }
  /** One star grows and settles. */
  twinkle(x: number): void {
    const i = Math.floor(clamp01(x) * 0.999 * this.starSizes.length);
    this.starSizes[i] = 17;
  }

  /** Shadows are drawn every other frame, or with `shadows` in this one. */
  render(dt: number, shadows: boolean): void {
    this.frame++;
    if (this.calm && !isFelt() && this.frame % 2) return;
    if (this.covered !== this.cover) {
      this.covered = ease(this.covered, this.cover, 3, dt);
      if (Math.abs(this.covered - this.cover) < 0.5) this.covered = this.cover;
      this.look();
    }
    for (let i = 0; i < this.base.length; i++) this.starSizes[i] = ease(this.starSizes[i]!, this.base[i]!, 1.2, dt);
    this.stars.geometry.attributes.size!.needsUpdate = true;
    this.renderer.shadowMap.needsUpdate = shadows || this.frame % 2 === 1;
    if (isFelt() && !this.calm) {
      this.film ??= new Film(this.renderer);
      if (!this.filmFits) this.film.resize();
      this.filmFits = true;
      this.film.render(this.scene, this.camera, clamp01(3.6 - this.time));
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }
  /** Goes up and over the world by this angle, always looking at its middle. */
  tilt(angle: number): void {
    const up = Math.atan2(VIEW.y - VIEW.at, VIEW.z) + angle, far = Math.hypot(VIEW.y - VIEW.at, VIEW.z) * (1 + Math.sin(angle) * 0.2); // room for all of the island
    // From above the ground is in the middle, not the heads of the animals.
    const at = VIEW.at * Math.cos(angle);
    this.camera.position.set(0, at + Math.sin(up) * far, Math.cos(up) * far);
    this.camera.lookAt(0, at, 0);
  }
  /** `left` pixels are behind a panel. */
  aside(left: number, atOnce = false): void {
    this.cover = left;
    if (atOnce) this.covered = left;
    this.resize();
  }
  resize(): void {
    this.renderer.setPixelRatio(this.calm ? 1 : Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.filmFits = false;
    this.camera.aspect = innerWidth / innerHeight;
    // Keep the same width of world in view on a narrower screen.
    this.camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(18)) * Math.max(1, 1.6 / this.camera.aspect)));
    this.look();
  }
  private look(): void {
    const share = 1 - this.covered / innerWidth;
    this.camera.setViewOffset(innerWidth * share, innerHeight * share, -this.covered, (-innerHeight * (1 - share)) / 2, innerWidth, innerHeight);
  }
}
