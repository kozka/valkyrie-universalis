// The light round a piece of the editor's map: a line along the edge of its picture, whatever its shape, and a glow
// that fades out from it. A quad a little bigger than the piece, whose shader looks for the picture's edge near each
// pixel, so the piece itself is drawn as always. Not in Valkyrie, whose editor marks nothing but a tile's corner.
import { GlProgram, Mesh, MeshGeometry, Shader, UniformGroup, type Texture } from 'pixi.js';
import { boardUniforms, destroyQuad, placeQuad, type Quad } from '../board/perspective.ts';

const vertex = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat4 uBoardToScreen;
void main(void) {
  vec4 p = uBoardToScreen * vec4(aPosition, 0.0, 1.0);
  vec3 target = uProjectionMatrix * vec3(p.xy, p.w);
  gl_Position = vec4(target.xy, p.z, p.w);
  vUV = aUV;
}
`;

// WebGL 2, for textureGrad: a sample inside a branch has no mipmap of its own to choose by.
// vUV goes from 0 to 1 over the piece and beyond it outside; uFrame is where its picture is in the texture
const fragment = `#version 300 es
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uColor;
uniform vec4 uFrame;
uniform vec2 uLine;
uniform vec2 uGlow;
float solid(vec2 at, vec2 dx, vec2 dy) {
  if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return 0.0;
  return smoothstep(0.25, 0.6, textureGrad(uTexture, mix(uFrame.xy, uFrame.zw, at), dx, dy).a);
}
void main(void) {
  vec2 dx = dFdx(vUV) * (uFrame.zw - uFrame.xy);
  vec2 dy = dFdy(vUV) * (uFrame.zw - uFrame.xy);
  float own = solid(vUV, dx, dy);
  // Most of a tile: nothing to look for there
  if (own >= 1.0) discard;
  float line = 0.0;
  float glow = 0.0;
  for (int i = 0; i < 12; i++) {
    float angle = float(i) * 0.52359878;
    vec2 way = vec2(cos(angle), sin(angle));
    line = max(line, max(solid(vUV + way * uLine, dx, dy), solid(vUV + way * uLine * 0.5, dx, dy)));
    // Added up rather than the nearest, so that the rings do not show
    for (int ring = 1; ring <= 5; ring++) glow += solid(vUV + way * uGlow * (float(ring) - 0.5) / 5.0, dx, dy);
  }
  finalColor = uColor * max(line, min(glow / 30.0, 1.0) * 0.8) * (1.0 - own);
}
`;

const program = GlProgram.from({ vertex, fragment, name: 'editor-outline' });

/** Where the piece lies, as placeQuad takes it. */
export type Placement = readonly [x: number, y: number, rotation: number, width: number, height: number];

export interface OutlineLook {
  colour: string;
  alpha: number;
  /** How thick the line and how wide the glow are, in board units. */
  line: number;
  glow: number;
}

export class Outline {
  readonly quad: Quad;
  private readonly uniforms = new UniformGroup({
    uFrame: { value: new Float32Array(4), type: 'vec4<f32>' },
    uLine: { value: new Float32Array(2), type: 'vec2<f32>' },
    uGlow: { value: new Float32Array(2), type: 'vec2<f32>' },
  });

  constructor(texture: Texture) {
    const geometry = new MeshGeometry({ positions: new Float32Array(8), uvs: new Float32Array(8), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    const shader = new Shader({ glProgram: program, resources: { boardUniforms, uTexture: texture.source, outlineUniforms: this.uniforms } });
    this.quad = new Mesh({ geometry, shader, texture });
  }

  draw(texture: Texture, [x, y, rotation, width, height]: Placement, look: OutlineLook): void {
    const { quad } = this;
    if (quad.texture !== texture) {
      quad.texture = texture;
      quad.shader!.resources.uTexture = texture.source;
    }
    const { uFrame, uLine, uGlow } = this.uniforms.uniforms;
    const t = texture.uvs;
    uFrame.set([t.x0, t.y0, t.x2, t.y2]);
    uLine.set([look.line / width, look.line / height]);
    uGlow.set([look.glow / width, look.glow / height]);
    this.uniforms.update();
    const margin = Math.max(look.line, look.glow);
    const u = margin / width;
    const v = margin / height;
    quad.geometry.uvs.set([-u, -v, 1 + u, -v, 1 + u, 1 + v, -u, 1 + v]);
    quad.geometry.getBuffer('aUV').update();
    placeQuad(quad, x, y, rotation, width + 2 * margin, height + 2 * margin);
    quad.tint = look.colour;
    quad.alpha = look.alpha;
  }

  destroy(): void {
    destroyQuad(this.quad);
  }
}
