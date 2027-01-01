import type { Atlas, Frame } from './atlas';
import { type GL, type Program, program } from './gl';
import type { RGB } from './palette';

const FLOATS = 20;

export interface SpriteOpts {
  scale?: number;
  sx?: number;
  sy?: number;
  rot?: number;
  /** Shift of the top edge, in cells: plants bending in the wind. */
  lean?: number;
  flip?: boolean;
  tint?: RGB;
  alpha?: number;
  /** Brightness of the glass layer. Above 1 it blooms. */
  glow?: number;
  /** 0: lit by the scene. 1: always full brightness. */
  flat?: number;
  /** Brightness of the ink layer. */
  ink?: number;
}

/** Draws thousands of sprites from one atlas in a single call. */
export class Batch {
  private data = new Float32Array(FLOATS * 4096);
  private n = 0;
  private vao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  private p: Program;

  constructor(
    private gl: GL,
    readonly atlas: Atlas,
  ) {
    this.p = program(
      gl,
      `layout(location=0) in vec4 aPos; layout(location=1) in vec4 aXf; layout(location=2) in vec4 aUv;
       layout(location=3) in vec4 aTint; layout(location=4) in vec4 aFx;
       uniform vec4 uView; out vec2 vUv; out vec4 vTint; out vec3 vFx; out vec2 vScreen;
       void main(){
         vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
         vec2 q = (c - aXf.yz) * aPos.zw;
         q.x += aXf.w * (1.0 - c.y);
         float s = sin(aXf.x), k = cos(aXf.x);
         vec2 w = aPos.xy + vec2(q.x*k - q.y*s, q.x*s + q.y*k);
         vec2 clip = (w - uView.xy) * uView.zw;
         gl_Position = vec4(clip, 0, 1);
         vScreen = clip * .5 + .5;
         vUv = mix(aUv.xy, aUv.zw, c); vTint = aTint; vFx = aFx.xyz;
       }`,
      `in vec2 vUv; in vec4 vTint; in vec3 vFx; in vec2 vScreen; out vec4 o;
       uniform sampler2D uGlass, uInk, uLight; uniform vec3 uAmbient;
       void main(){
         // Lean towards the sharper drawing when it is scaled down.
         vec4 g = texture(uGlass, vUv, -.7), k = texture(uInk, vUv, -.7);
         vec3 light = mix(uAmbient + .9 * (1.0 - exp(-texture(uLight, vScreen).rgb)), vec3(1), vFx.y);
         vec3 col = g.rgb * vTint.rgb * vFx.x * (1.0 - k.a) + k.rgb * light * vFx.z;
         o = vec4(col, g.a * (1.0 - k.a) + k.a) * vTint.a;
       }`,
    );
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }

  add(f: Frame, x: number, y: number, o: SpriteOpts = {}): void {
    if ((this.n + 1) * FLOATS > this.data.length) return;
    const s = o.scale ?? 1;
    const t = o.tint ?? WHITE;
    this.data.set(
      [
        x, y, f.w * s * (o.sx ?? 1), f.h * s * (o.sy ?? 1),
        o.rot ?? 0, o.flip ? 1 - f.ax : f.ax, f.ay, o.lean ?? 0,
        o.flip ? f.u1 : f.u0, f.v0, o.flip ? f.u0 : f.u1, f.v1,
        t[0], t[1], t[2], o.alpha ?? 1,
        o.glow ?? 1, o.flat ?? 0, o.ink ?? 1, 0,
      ],
      this.n++ * FLOATS,
    );
  }

  flush(view: number[], ambient: RGB, light: WebGLTexture, additive = false): void {
    if (!this.n) return;
    const { gl, p } = this;
    p.use();
    p.tex('uGlass', 0, this.atlas.glassTex);
    p.tex('uInk', 1, this.atlas.inkTex);
    p.tex('uLight', 2, light);
    p.f('uView', ...view);
    p.f('uAmbient', ...ambient);
    gl.blendFunc(gl.ONE, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    gl.bindVertexArray(null);
    this.n = 0;
  }
}
const WHITE: RGB = [1, 1, 1];
