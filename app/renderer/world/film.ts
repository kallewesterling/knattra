import * as THREE from 'three';

const PAGE = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Close-up photography of small things: what is far away is soft, the colours are warm and quiet,
    and the corners are dark. Only for the felt world. */
export class Film {
  private sharp = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  private soft = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private camera = new THREE.Camera();
  private blur = new THREE.ShaderMaterial({
    uniforms: { picture: { value: null }, step_: { value: new THREE.Vector2() }, depth: { value: this.sharp.depthTexture }, first: { value: 1 } },
    vertexShader: PAGE, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D picture; uniform sampler2D depth; uniform vec2 step_; uniform float first; varying vec2 at;
      void main() {
        // Only what is far away spreads, or everything near would have a halo.
        vec4 sum = vec4(0.0);
        for (float i = -5.0; i <= 5.0; i++) {
          vec2 q = at + step_ * i;
          vec4 c = texture2D(picture, q);
          if (first > 0.5) c = vec4(min(c.rgb, 2.0), 1.0) * mix(0.002, 1.0, step(0.9958, texture2D(depth, q).x));
          sum += c * exp(-i * i / 10.0);
        }
        gl_FragColor = first > 0.5 ? sum : vec4(sum.rgb / sum.a, 1.0);
      }`,
  });
  private print = new THREE.ShaderMaterial({
    uniforms: { sharp: { value: this.sharp.texture }, soft: { value: this.soft[1]!.texture }, depth: { value: this.sharp.depthTexture }, near: { value: 0.1 }, far: { value: 200 }, day: { value: 1 } },
    vertexShader: PAGE, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D sharp; uniform sampler2D soft; uniform sampler2D depth; uniform float near; uniform float far; uniform float day; varying vec2 at;
      void main() {
        float z = texture2D(depth, at).x;
        float away = near * far / (far - z * (far - near));
        float haze = max(smoothstep(24.0, 40.0, away), 0.0);
        vec3 blurred = texture2D(soft, at).rgb;
        vec3 c = mix(texture2D(sharp, at).rgb, blurred, haze * 0.7);
        float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(y), c, 0.88);
        c *= mix(vec3(1.0), vec3(1.22, 1.12, 0.94), day);
        c = c * (1.0 + c * 0.25) / (1.0 + c * 0.42); // light parts bend softly to white
        vec2 q = (at - vec2(0.5, 0.47)) * vec2(1.0, 0.92);
        c *= mix(vec3(1.0), vec3(0.5, 0.41, 0.35), smoothstep(0.3, 0.78, length(q)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });

  constructor(private renderer: THREE.WebGLRenderer) {
    this.page.frustumCulled = false;
  }
  resize(): void {
    const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.sharp.setSize(x, y);
    for (const one of this.soft) one.setSize(Math.ceil(x / 4), Math.ceil(y / 4));
  }
  /** `day` is 1 in daylight and 0 at night, when the lamp is out. */
  render(scene: THREE.Scene, camera: THREE.Camera, day: number): void {
    const { renderer, blur, print, soft } = this;
    renderer.setRenderTarget(this.sharp);
    renderer.render(scene, camera);
    const pass = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void => {
      this.page.material = material;
      renderer.setRenderTarget(to);
      renderer.render(this.page, this.camera);
    };
    const shadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    blur.uniforms.picture!.value = this.sharp.texture;
    blur.uniforms.first!.value = 1;
    blur.uniforms.step_!.value.set(1 / soft[0]!.width, 0);
    pass(blur, soft[0]!);
    blur.uniforms.picture!.value = soft[0]!.texture;
    blur.uniforms.first!.value = 0;
    blur.uniforms.step_!.value.set(0, 1 / soft[0]!.height);
    pass(blur, soft[1]!);
    print.uniforms.day!.value = day;
    pass(print, null);
    renderer.shadowMap.needsUpdate = shadows;
  }
}
