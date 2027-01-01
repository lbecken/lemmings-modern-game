import { LIGHT_RADIUS } from '../sim/constants';
import { CHUNK, type Terrain } from '../sim/terrain';
import { Mat, type Rect, type WorldId } from '../sim/types';
import { Atlas } from './atlas';
import { drawLayers, drawPaper } from './backdrop';
import { Batch } from './batch';
import { type GL, type Program, type Target, filter, freeTarget, program, target } from './gl';
import { type RGB, THEMES, type Theme, hex } from './palette';
import { type Props, drawProps } from './propArt';
import { type WickFrames, drawWicks } from './wickArt';

const QUAD = 'out vec2 vUv; void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vUv = c; gl_Position = vec4(c * 2.0 - 1.0, 0, 1); }';
/** A rectangle in the level, in cells. */
const FIELD = `uniform vec4 uView, uRect; out vec2 vCell; out vec2 vScreen;
  void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vCell = uRect.xy + c * uRect.zw;
  vec2 clip = (vCell - uView.xy) * uView.zw; vScreen = clip * .5 + .5; gl_Position = vec4(clip, 0, 1); }`;

export interface Camera {
  /** Centre of the view in cells, and device pixels per cell. */
  x: number;
  y: number;
  zoom: number;
}
export interface Glow {
  x: number;
  y: number;
  r: number;
  color: RGB;
  power: number;
}
export interface Scene {
  cam: Camera;
  time: number;
  /** 0: dusk. 1: the backlight is fully up. */
  dawn: number;
  glows: Glow[];
  beacons: { x: number; y: number }[];
  water: Rect[];
  updrafts: Rect[];
  dark: Rect[];
  flash: number;
  /** Just after time was turned back: 1, fading to 0. */
  turned: number;
  /** Fill each batch when its turn comes, back to front. */
  behind(): void;
  front(): void;
  sparks(): void;
}

export class Renderer {
  readonly gl: GL;
  readonly wicks: WickFrames;
  readonly props: Props;
  readonly wickBatch: Batch;
  readonly propBatch: Batch;
  /** Lower on slow devices: 1 is full resolution. */
  quality = 1;
  private hdr: boolean;
  private scene!: Target;
  private light!: Target;
  private bloom: Target[] = [];
  private soft?: [Target, Target];
  private softDirty = true;
  private mask?: WebGLTexture;
  private maskSize = [0, 0];
  private seen: number[] = [];
  private theme: Theme = THEMES.fern;
  private layers = new Map<WorldId, WebGLTexture[]>();
  private world: WorldId = 'fern';
  private paper: WebGLTexture;
  private p: Record<'sky' | 'blur' | 'terrain' | 'water' | 'air' | 'dark' | 'light' | 'down' | 'up' | 'final', Program>;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    const wa = new Atlas(2048, 6.7);
    this.wicks = drawWicks(wa);
    wa.upload(gl);
    const pa = new Atlas(1024, 6);
    this.props = drawProps(pa);
    pa.upload(gl);
    this.wickBatch = new Batch(gl, wa);
    this.propBatch = new Batch(gl, pa);
    this.paper = drawPaper(gl);
    this.p = {
      sky: program(gl, QUAD, GLOW + SKY),
      blur: program(gl, QUAD, BLUR),
      terrain: program(gl, FIELD, GLOW + TERRAIN),
      water: program(gl, FIELD, GLOW + WATER),
      air: program(gl, FIELD, AIR),
      dark: program(gl, FIELD, GLOW + DARK),
      light: program(gl, `layout(location=0) in float unused; uniform vec4 uView, uG; uniform float uR; out vec2 vP;
        void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vP = c; gl_Position = vec4((uG.xy + c * uR - uView.xy) * uView.zw, 0, 1); }`.replace('layout(location=0) in float unused; ', ''),
        'in vec2 vP; uniform vec3 uC; out vec4 o; void main(){ float d = max(0.0, 1.0 - dot(vP, vP)); o = vec4(uC * d * d, 1); }'),
      down: program(gl, QUAD, DOWN),
      up: program(gl, QUAD, UP),
      final: program(gl, QUAD, FINAL),
    };
    this.resize();
  }

  get lightTexture(): WebGLTexture {
    return this.light.tex;
  }

  setWorld(world: WorldId): void {
    this.world = world;
    this.theme = THEMES[world];
    if (!this.layers.has(world)) this.layers.set(world, drawLayers(this.gl, world));
  }

  resize(): void {
    const { gl, canvas } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (this.scene && canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    for (const t of [this.scene, this.light, ...this.bloom]) if (t) freeTarget(gl, t);
    this.scene = target(gl, w, h, this.hdr);
    this.light = target(gl, Math.ceil(w / 4), Math.ceil(h / 4), this.hdr);
    this.bloom = [];
    for (let i = 1; i <= 5; i++) this.bloom.push(target(gl, Math.max(2, w >> i), Math.max(2, h >> i), this.hdr));
  }

  /** Copy the chunks that changed since last time to the graphics card. */
  syncTerrain(t: Terrain): void {
    const { gl } = this;
    const w = t.cols * CHUNK;
    const h = t.rows * CHUNK;
    if (!this.mask || this.maskSize[0] !== w || this.maskSize[1] !== h) {
      if (this.mask) gl.deleteTexture(this.mask);
      this.mask = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.mask);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      filter(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
      this.maskSize = [w, h];
      this.seen = [];
      if (this.soft) this.soft.forEach((s) => freeTarget(gl, s));
      this.soft = [target(gl, w / 2, h / 2, this.hdr), target(gl, w / 2, h / 2, this.hdr)];
    }
    const px = new Uint8Array(CHUNK * CHUNK * 4);
    gl.bindTexture(gl.TEXTURE_2D, this.mask);
    for (let i = 0; i < t.revs.length; i++) {
      if (this.seen[i] === t.revs[i]) continue;
      this.seen[i] = t.revs[i]!;
      const d = t.chunkData(i);
      const cx = (i % t.cols) * CHUNK;
      const cy = Math.floor(i / t.cols) * CHUNK;
      px.fill(0);
      for (let y = 0; y < CHUNK; y++)
        for (let x = 0; x < CHUNK; x++) {
          // Past the level's edge, repeat its last row and column so no bare rim shows.
          const m = d[Math.min(y, t.h - 1 - cy) * CHUNK + Math.min(x, t.w - 1 - cx)]!;
          if (m !== Mat.Air) px[(y * CHUNK + x) * 4 + m - 1] = 255;
        }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, cx, cy, CHUNK, CHUNK, gl.RGBA, gl.UNSIGNED_BYTE, px);
      this.softDirty = true;
    }
  }
  /** Revisions restart with a new level, so forget what was uploaded. */
  resetTerrain(): void {
    this.seen = [];
  }

  private pass(t: Target | null): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height);
  }
  private quad(): void {
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  private blurMask(): void {
    if (!this.softDirty || !this.soft || !this.mask) return;
    this.softDirty = false;
    const { gl, p } = this;
    const [w, h] = this.maskSize as [number, number];
    gl.disable(gl.BLEND);
    p.blur.use();
    p.blur.f('uStep', 2 / w, 0);
    p.blur.tex('uTex', 0, this.mask);
    p.blur.i('uFirst', 1);
    this.pass(this.soft[1]);
    this.quad();
    p.blur.f('uStep', 0, 2 / h);
    p.blur.tex('uTex', 0, this.soft[1].tex);
    p.blur.i('uFirst', 0);
    this.pass(this.soft[0]);
    this.quad();
  }

  viewOf(c: Camera): number[] {
    return [c.x, c.y, (2 * c.zoom) / this.canvas.width, (-2 * c.zoom) / this.canvas.height];
  }
  ambientOf(dawn: number): RGB {
    const k = 1 - 0.55 * (this.theme.night ?? 0) * (1 - dawn);
    return [(0.8 + dawn * 0.3) * k, (0.74 + dawn * 0.32) * k, (0.84 + dawn * 0.18) * k];
  }

  render(s: Scene): void {
    const { gl, p, canvas } = this;
    if (gl.isContextLost() || !this.mask || !this.soft) return;
    const c = this.theme;
    const view = this.viewOf(s.cam);
    const ambient = this.ambientOf(s.dawn);
    this.blurMask();

    // Light: soft discs added together at a quarter of the resolution.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.pass(this.light);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    p.light.use();
    p.light.f('uView', ...view);
    for (const g of s.glows) {
      p.light.f('uG', g.x, g.y, 0, 0);
      p.light.f('uR', g.r);
      p.light.f('uC', g.color[0] * g.power, g.color[1] * g.power, g.color[2] * g.power);
      this.quad();
    }

    this.pass(this.scene);
    gl.disable(gl.BLEND);
    p.sky.use();
    this.layers.get(this.world)!.forEach((t, i) => p.sky.tex(`uL${i}`, i, t));
    p.sky.tex('uPaper', 3, this.paper);
    p.sky.tex('uLight', 4, this.light.tex);
    p.sky.f('uCam', s.cam.x, s.cam.y);
    p.sky.f('uSpan', canvas.width / s.cam.zoom, canvas.height / s.cam.zoom);
    p.sky.f('uDawn', s.dawn);
    p.sky.f('uNight', (c.night ?? 0) * (1 - s.dawn));
    p.sky.f('uGlow', ...hex(c.glow));
    p.sky.f('uSky', ...hex(c.sky));
    c.layers.forEach((l, i) => p.sky.f(`uC${i}`, ...hex(l)));
    this.quad();

    gl.enable(gl.BLEND);
    const field = (q: Program, r: Rect) => {
      q.use();
      q.f('uView', ...view);
      q.f('uRect', r.x, r.y, r.w, r.h);
      q.f('uTime', s.time);
    };
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const r of s.updrafts) {
      field(p.air, r);
      p.air.f('uSize', r.w, r.h);
      p.air.f('uColor', ...hex(c.glow));
      this.quad();
    }

    s.behind();
    this.propBatch.flush(view, ambient, this.light.tex);

    const [w, h] = this.maskSize as [number, number];
    field(p.terrain, { x: -400, y: -60, w: w + 800, h: h + 500 });
    const t = p.terrain;
    t.tex('uMask', 0, this.mask);
    t.tex('uSoft', 1, this.soft[0].tex);
    t.tex('uPaper', 2, this.paper);
    t.tex('uLight', 3, this.light.tex);
    t.f('uSize', w, h);
    t.f('uAmbient', ...ambient);
    t.f('uZoom', s.cam.zoom);
    c.sheets.forEach((v, i) => t.f(`uS${i}`, ...hex(v)));
    t.f('uTop', ...hex(c.top));
    t.f('uRock', ...hex(c.rock));
    t.f('uPlank', ...hex(c.plank));
    const lights = new Float32Array(24);
    s.beacons.slice(0, 8).forEach((b, i) => lights.set([b.x, b.y, LIGHT_RADIUS], i * 3));
    t.fv('uBeacon', 3, lights);
    this.quad();

    s.front();
    this.propBatch.flush(view, ambient, this.light.tex);
    this.wickBatch.flush(view, ambient, this.light.tex);

    for (const r of s.water) {
      field(p.water, { x: r.x, y: r.y - 3, w: r.w, h: r.h + 3 });
      p.water.tex('uLight', 0, this.light.tex);
      p.water.tex('uSoft', 1, this.soft[0].tex);
      p.water.f('uSize', w, h);
      p.water.f('uTop', r.y);
      p.water.f('uColor', ...hex(c.water));
      p.water.f('uAmbient', ...ambient);
      this.quad();
    }

    // Darkness hangs in front of everything and gives way to light, big or small.
    for (const r of s.dark) {
      field(p.dark, { x: r.x - 8, y: r.y - 50, w: r.w + 16, h: r.h + 64 });
      p.dark.tex('uLight', 0, this.light.tex);
      p.dark.tex('uPaper', 1, this.paper);
      p.dark.f('uZone', r.x, r.y, r.w, r.h);
      p.dark.fv('uBeacon', 3, lights);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.quad();
    }

    s.sparks();
    this.propBatch.flush(view, ambient, this.light.tex, true);

    // Bloom: shrink the bright parts step by step, then add them back up.
    gl.disable(gl.BLEND);
    p.down.use();
    let src = this.scene;
    this.bloom.forEach((b, i) => {
      p.down.tex('uTex', 0, src.tex);
      p.down.f('uPx', 1 / src.w, 1 / src.h);
      p.down.f('uCut', i === 0 ? 1 : 0);
      this.pass(b);
      this.quad();
      src = b;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    p.up.use();
    for (let i = this.bloom.length - 1; i > 0; i--) {
      const b = this.bloom[i]!;
      p.up.tex('uTex', 0, b.tex);
      p.up.f('uPx', 1 / b.w, 1 / b.h);
      this.pass(this.bloom[i - 1]!);
      this.quad();
    }

    gl.disable(gl.BLEND);
    this.pass(null);
    p.final.use();
    p.final.tex('uScene', 0, this.scene.tex);
    p.final.tex('uBloom', 1, this.bloom[0]!.tex);
    p.final.f('uFlash', s.flash);
    p.final.f('uTurned', s.turned);
    p.final.f('uDawn', s.dawn);
    this.quad();
  }
}

/** Light from a crowd levels off instead of burning out. */
const GLOW = 'vec3 glow(sampler2D t, vec2 p){ return 1.25 * (1.0 - exp(-texture(t, p).rgb * .95)); }\n';

const SKY = `in vec2 vUv; out vec4 o;
uniform sampler2D uL0, uL1, uL2, uPaper, uLight; uniform vec2 uCam, uSpan; uniform float uDawn, uNight;
uniform vec3 uGlow, uSky, uC0, uC1, uC2;
// Each sheet drops a soft shadow on the one behind it: read a blurred mip, shifted.
vec3 sheet(vec3 col, sampler2D t, vec2 cell, float par, vec3 tone, float size){
  vec2 uv = vec2((uCam.x * par + cell.x) / (512.0 * size) + .13, (cell.y + uCam.y * par * .4) / (256.0 * size) + .5);
  uv.y = clamp(uv.y, .01, .99);
  float shade = textureLod(t, uv + vec2(-.006, -.012), 3.2).a;
  col *= 1.0 - .34 * shade;
  float a = texture(t, uv).a;
  float rim = a - texture(t, uv + vec2(-.0012, -.003)).a;
  vec3 c = tone * (1.0 + .10 * (texture(uPaper, cell * .017).r - .5)) + max(rim, 0.0) * .22;
  c = mix(c, uGlow, .10 * smoothstep(.75, .2, uv.y));
  return mix(col, c, a);
}
void main(){
  vec2 cell = (vec2(vUv.x, 1.0 - vUv.y) - .5) * uSpan;
  vec3 back = mix(vec3(.84, .79, .86), vec3(1.10, 1.07, 1.0), uDawn);
  float d = length((cell + vec2(0, 34)) * vec2(.8, 1.15)) / 200.0;
  vec3 col = mix(uGlow * 1.12, uSky, smoothstep(0.0, .95, d));
  col *= 1.0 + .06 * (texture(uPaper, cell * .012).r - .5);
  col = sheet(col, uL0, cell, .12, uC0, 1.0);
  col = sheet(col, uL1, cell, .28, uC1, 1.12);
  col = sheet(col, uL2, cell, .5, uC2, 1.24);
  vec3 lamp = glow(uLight, vUv);
  col = mix(col, col * vec3(.42, .50, .72), uNight * 1.35);
  o = vec4(col * (back + lamp * (.42 + uNight * .9)), 1);
}`;

const BLUR = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform int uFirst;
float at(vec2 p){ vec4 m = texture(uTex, p); return uFirst == 1 ? min(1.0, m.r + m.g + m.a) : m.r; }
void main(){ float s = 0.0, w = 0.0;
  for (int i = -11; i <= 11; i++) { float k = exp(-float(i*i) / 34.0); s += at(vUv + uStep * float(i)) * k; w += k; }
  o = vec4(vec3(s / w), 1); }`;

const TERRAIN = `in vec2 vCell; in vec2 vScreen; out vec4 o;
uniform sampler2D uMask, uSoft, uPaper, uLight; uniform vec2 uSize; uniform float uZoom, uTime;
uniform vec3 uAmbient, uS0, uS1, uS2, uS3, uTop, uRock, uPlank; uniform vec3 uBeacon[8];
vec4 mask(vec2 c){
  // The level edge carries on as rock so the world never shows a bare end.
  return texture(uMask, clamp(c, vec2(.5), uSize - .5) / uSize);
}
vec4 smoothMask(vec2 c){ vec4 s = vec4(0);
  for (int i = 0; i < 4; i++) s += mask(c + vec2(float(i & 1) - .5, float(i >> 1) - .5) * 1.1);
  return s * .25; }
float soft(vec2 c){ return texture(uSoft, clamp(c, vec2(.5), uSize - .5) / uSize).r; }
void main(){
  vec4 m = smoothMask(vCell);
  float lit = 0.0;
  for (int i = 0; i < 8; i++) if (uBeacon[i].z > 0.0) lit = max(lit, smoothstep(uBeacon[i].z + .8, uBeacon[i].z - .8, distance(vCell, uBeacon[i].xy)));
  float aa = clamp(.9 / uZoom, .02, .3);
  float hard = m.r + m.g + m.b;
  float solid = smoothstep(.5 - aa, .5 + aa, hard + m.a);
  float isPlank = smoothstep(.3, .6, m.b), isRock = smoothstep(.4, .6, m.g), isGlim = smoothstep(.4, .6, m.a);

  float d = soft(vCell);
  vec2 grad = vec2(soft(vCell + vec2(2, 0)) - soft(vCell - vec2(2, 0)), soft(vCell + vec2(0, 2)) - soft(vCell - vec2(0, 2)));
  vec2 n = -grad / max(length(grad), 1e-4);
  float edge = clamp(length(grad) * 7.0, 0.0, 1.0);
  float fibre = texture(uPaper, vCell * .016).r - .5;
  float wob = (texture(uPaper, vCell * .0035).r - .5) * .05;

  // Stacked sheets: each inner contour is cut a little deeper and throws a shadow inwards.
  vec3 col = uS0;
  float px = clamp(1.2 / uZoom, .004, .05) * .6;
  float dl = soft(vCell + vec2(-2.0, -3.4));
  float cuts[3] = float[3](.68, .84, .955);
  vec3 tones[3] = vec3[3](uS1, uS2, uS3);
  for (int i = 0; i < 3; i++) {
    float k = cuts[i] + wob;
    float in_ = smoothstep(k - px, k + px, d);
    float under = smoothstep(k + .035, k - .03, dl) * in_;
    col = mix(col, tones[i], in_);
    col *= 1.0 - .30 * under;
    col += .10 * smoothstep(px * 5.0, 0.0, abs(d - k + px * 2.0)) * (1.0 - in_);
  }
  // Deep ground: wavy strata, each one another sheet of paper.
  float deep = smoothstep(.965, .995, d);
  float sy = vCell.y + sin(vCell.x * .021) * 9.0 + sin(vCell.x * .053 + 2.0) * 4.0;
  float band = fract(sy / 27.0), row = floor(sy / 27.0);
  vec3 strata = mix(uS3, uS2, .25 + .35 * fract(sin(row * 41.7) * 91.3)) * (.80 + .2 * smoothstep(0.0, .3, band));
  strata += .05 * smoothstep(.035, 0.0, abs(band - .02));
  col = mix(col, strata, deep * .75);
  // Grass, sand or crystal dust on surfaces that face up.
  float air = 1.0;
  for (int i = 1; i <= 4; i++) { vec4 q = mask(vCell - vec2(0, float(i) * 1.15)); air = min(air, q.r + q.g + q.a); }
  float blade = 3.1 + 1.3 * sin(vCell.x * 1.9) * sin(vCell.x * .77 + 1.0);
  float above = 0.0;
  for (int i = 0; i < 5; i++) { vec4 q = mask(vCell - vec2(0, blade * float(i + 1) / 5.0)); above = max(above, 1.0 - min(1.0, q.r + q.g + q.a)); }
  float up = smoothstep(.35, .75, -n.y) * smoothstep(.4, .7, above);
  col = mix(col, uTop * (.86 + .22 * smoothstep(.2, .9, 1.0 - air)), up);

  // Rock that cannot be dug: pale, cool and cross-hatched, so it reads at a glance.
  vec2 hx = vec2(vCell.x + vCell.y, vCell.x - vCell.y) / 9.0;
  vec2 f = abs(fract(hx) - .5);
  float line = smoothstep(.44, .49, max(f.x, f.y));
  vec3 rock = uRock * (.82 + .24 * step(.5, fract(hx.x * .5 + floor(hx.y) * .5)) * .5 + .18 * smoothstep(.95, .6, d));
  rock = mix(rock, uRock * 1.5, line * .45);
  col = mix(col, rock, isRock);

  vec3 wood = uPlank * (.9 + .12 * sin(vCell.x * 1.57)) * (.84 + .3 * smoothstep(.4, 1.0, m.b));
  col = mix(col, wood, isPlank);

  vec3 light = uAmbient + glow(uLight, vScreen) * (.62 + .5 * edge);
  col *= (1.0 + .20 * fibre) * light;

  // Glimmerstone: a dashed ghost in the dark, bright facets in the light.
  if (isGlim > 0.0) {
    vec2 g = vec2(vCell.x * .5 + vCell.y, vCell.x * .5 - vCell.y) / 7.0;
    float facet = fract(sin(dot(floor(g), vec2(12.9, 78.2))) * 43758.5);
    float tw = .5 + .5 * sin(uTime * 2.2 + facet * 30.0);
    vec3 bright = mix(uTop * .72, vec3(1.0, .98, 1.0), facet * .55 + .22 * tw) * 1.12;
    float rim = 1.0 - smoothstep(.55, .95, m.a);
    float ghost = max(rim * step(.45, fract((vCell.x + vCell.y) * .14 - uTime * .25)), .16 + .10 * facet);
    col = mix(col, mix(uTop * ghost * 1.1, bright, lit), isGlim);
    solid *= mix(1.0, mix(ghost, 1.0, lit), isGlim);
  }

  float shadow = soft(vCell - vec2(2.5, 5.0)) * .5 * (1.0 - solid);
  o = vec4(col * solid, solid + shadow * (1.0 - solid));
}`;

const WATER = `in vec2 vCell; in vec2 vScreen; out vec4 o;
uniform sampler2D uLight, uSoft; uniform float uTime, uTop; uniform vec3 uColor, uAmbient; uniform vec2 uSize; uniform vec4 uRect;
void main(){
  // Three overlapping paper waves.
  vec3 col = vec3(0); float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float y = uTop + k * 4.0 - .6 + sin(vCell.x * .34 + uTime * (1.1 + k * .4) + k * 2.1) * 1.3 + sin(vCell.x * .13 - uTime * .7 + k) * .9;
    float in_ = smoothstep(-.12, .12, vCell.y - y);
    float foam = smoothstep(.9, .2, abs(vCell.y - y - .5));
    vec3 c = uColor * (1.12 - k * .2) + foam * .3;
    col = mix(col, c, in_); a = max(a, in_ * .9);
  }
  col *= uAmbient + glow(uLight, vScreen) * .8 + .12;
  o = vec4(col * a, a);
}`;

const AIR = `in vec2 vCell; out vec4 o; uniform vec4 uRect; uniform vec2 uSize; uniform float uTime; uniform vec3 uColor;
void main(){
  vec2 u = (vCell - uRect.xy) / uSize;
  float side = smoothstep(0.0, .16, u.x) * smoothstep(1.0, .84, u.x) * smoothstep(0.0, .25, u.y);
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float x = (k + .5) / 4.0 + .05 * sin(vCell.y * .06 + uTime * 1.3 + k * 1.7);
    float dash = smoothstep(.35, .5, fract(vCell.y / 46.0 + uTime * (.7 + k * .13) + k * .37)) * smoothstep(1.0, .8, fract(vCell.y / 46.0 + uTime * (.7 + k * .13) + k * .37));
    s += smoothstep(1.1, .3, abs(u.x - x) * uSize.x) * dash;
  }
  o = vec4(uColor * (s * .5 + .11) * side, (s * .3 + .05) * side);
}`;

const DARK = `in vec2 vCell; in vec2 vScreen; out vec4 o;
uniform sampler2D uLight, uPaper; uniform vec4 uZone; uniform vec3 uBeacon[8]; uniform float uTime;
void main(){
  // A heavy curtain: pleated, frayed at the sides, thinning out towards the top, with a scalloped hem on the floor.
  float fray = (texture(uPaper, vCell * vec2(.004, .013)).r - .5) * 5.0 + sin(vCell.y * .09 + uTime * .6) * .7;
  float side = min(vCell.x - uZone.x, uZone.x + uZone.z - vCell.x);
  float cover = smoothstep(-1.6, 1.6, side + fray * .5) * smoothstep(-46.0, 14.0, vCell.y - uZone.y);
  cover *= smoothstep(6.0, 3.5, vCell.y - uZone.y - uZone.w - 2.6 * abs(sin(vCell.x * .21)) + fray * .3);
  float bright = 0.0, rim = 0.0;
  for (int i = 0; i < 8; i++) if (uBeacon[i].z > 0.0) {
    float d = distance(vCell, uBeacon[i].xy) - uBeacon[i].z;
    bright = max(bright, smoothstep(2.5, -3.5, d));
    rim = max(rim, smoothstep(3.0, 0.0, abs(d + .5)));
  }
  float near = dot(glow(uLight, vScreen), vec3(.4));
  float a = cover * (1.0 - .97 * bright) * (1.0 - .9 * smoothstep(.03, .55, near)) * .85;
  float pleat = sin(vCell.x * .42 + sin(vCell.y * .025) * 1.6);
  vec3 col = vec3(.050, .052, .125) * (1.0 + .45 * pleat) + .03 * smoothstep(3.0, 0.0, abs(side + fray * .5 - 1.5));
  rim *= cover * (1.0 - smoothstep(.2, 1.0, bright * .5));
  o = vec4(col * a + vec3(1.0, .80, .50) * rim * .16, a);
}`;

const DOWN = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uCut;
void main(){ vec3 s = vec3(0);
  for (int i = 0; i < 4; i++) s += texture(uTex, vUv + (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0) * uPx).rgb;
  s *= .25;
  if (uCut > .5) { float b = max(s.r, max(s.g, s.b)); s *= smoothstep(.95, 1.6, b); s = min(s, vec3(4)); }
  o = vec4(s, 1); }`;
const UP = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx;
void main(){ vec3 s = texture(uTex, vUv).rgb * 4.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) if (i != 0 || j != 0) s += texture(uTex, vUv + vec2(float(i), float(j)) * uPx * 1.2).rgb * (i * j == 0 ? 2.0 : 1.0);
  o = vec4(s / 16.0 * .85, 1); }`;
const FINAL = `in vec2 vUv; out vec4 o; uniform sampler2D uScene, uBloom; uniform float uFlash, uDawn, uTurned;
void main(){
  // Turning back: rings run inwards and the colour drains to an old photograph.
  vec2 mid = vUv - .5;
  vec2 at = vUv + mid * sin(length(mid) * 30.0 + uTurned * 22.0) * .03 * uTurned * uTurned;
  vec3 c = texture(uScene, at).rgb + texture(uBloom, at).rgb * .42;
  c = mix(c, vec3(1.06, .95, .76) * dot(c, vec3(.3, .55, .15)), .8 * uTurned);
  c += uFlash * vec3(1.0, .93, .8);
  c = mix(c, c * c * (3.0 - 2.0 * min(c, 1.0)), .22);
  c = c / (1.0 + max(max(c.r, max(c.g, c.b)) - .82, 0.0) * .75);
  vec2 v = vUv - .5;
  c *= 1.0 - dot(v, v) * (.5 - .3 * uDawn);
  o = vec4(c, 1);
}`;
