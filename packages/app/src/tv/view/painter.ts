// Draws the board's pieces on the television: with WebGL where there is one, and with the page's own 3D otherwise, since
// Google does not promise WebGL on its receivers. Both are given the camera's matrix (board/lens.ts) and pieces in board
// units. Without PixiJS, which would be most of what a television has to load. Not in Valkyrie.

/** A piece as it is drawn this frame. */
export interface Drawn {
  id: number;
  picture: string;
  x: number;
  y: number;
  turn: number;
  width: number;
  height: number;
  colour: readonly [number, number, number, number];
}

export interface Painter {
  readonly webgl: boolean;
  picture(id: string, blob: Blob): Promise<void>;
  forget(id: string): void;
  /** The pieces, the lowest first, seen by this camera on a stage this big, in CSS pixels. */
  draw(pieces: readonly Drawn[], camera: Float32Array, width: number, height: number): void;
}

const VERTEX = `
attribute vec2 corner;
uniform mat4 camera;
uniform vec2 screen;
uniform vec4 place;
uniform vec2 turn;
varying vec2 at;
void main() {
  vec2 p = corner * place.zw;
  vec4 seen = camera * vec4(place.x + p.x * turn.x - p.y * turn.y, place.y + p.x * turn.y + p.y * turn.x, 0.0, 1.0);
  gl_Position = vec4(seen.x * 2.0 / screen.x - seen.w, seen.w - seen.y * 2.0 / screen.y, seen.z, seen.w);
  at = vec2(corner.x + 0.5, 0.5 - corner.y);
}`;

const FRAGMENT = `
precision mediump float;
varying vec2 at;
uniform sampler2D picture;
uniform vec4 colour;
void main() {
  gl_FragColor = texture2D(picture, at) * vec4(colour.rgb * colour.a, colour.a);
}`;

/** A WebGL painter on this canvas, or null where there is none. */
export function webglPainter(canvas: HTMLCanvasElement): Painter | null {
  const options: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' };
  const modern = canvas.getContext('webgl2', options);
  const gl: WebGLRenderingContext | WebGL2RenderingContext | null = modern ?? canvas.getContext('webgl', options);
  if (gl === null) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (shader === null) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [camera, screen, place, turn, colour] = [at('camera'), at('screen'), at('place'), at('turn'), at('colour')];
  const sharper = gl.getExtension('EXT_texture_filter_anisotropic');
  const textures = new Map<string, WebGLTexture>();
  return {
    webgl: true,
    async picture(id, blob) {
      const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      // The first WebGL makes smaller copies only of pictures whose sides are powers of two
      if (modern !== null) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, modern !== null ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (sharper !== null) gl.texParameteri(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      bitmap.close();
      textures.set(id, texture);
    },
    forget(id) {
      gl.deleteTexture(textures.get(id) ?? null);
      textures.delete(id);
    },
    draw(pieces, matrix, width, height) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix4fv(camera!, false, matrix);
      gl.uniform2f(screen!, width, height);
      for (const p of pieces) {
        const texture = textures.get(p.picture);
        if (texture === undefined) continue;
        const angle = (p.turn * Math.PI) / 180;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform4f(place!, p.x, p.y, p.width, p.height);
        gl.uniform2f(turn!, Math.cos(angle), Math.sin(angle));
        gl.uniform4f(colour!, ...p.colour);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
  };
}

/** CSS pixels a board unit takes on the plane the browser draws before it leans it. */
const DENSITY = 100;

/** The same with images on a plane that the browser leans. A piece's tint is lost: only its opacity shows. */
export function pagePainter(stage: HTMLElement): Painter {
  const plane = document.createElement('div');
  plane.className = 'tv-plane';
  stage.append(plane);
  const urls = new Map<string, string>();
  const images = new Map<number, HTMLImageElement>();
  return {
    webgl: false,
    picture(id, blob) {
      urls.set(id, URL.createObjectURL(blob));
      return Promise.resolve();
    },
    forget(id) {
      const url = urls.get(id);
      if (url !== undefined) URL.revokeObjectURL(url);
      urls.delete(id);
    },
    draw(pieces, m) {
      // The board's y goes up and the page's down; nothing has height, so z goes
      const s = 1 / DENSITY;
      plane.style.transform = `matrix3d(${[m[0]! * s, m[1]! * s, 0, m[3]! * s, -m[4]! * s, -m[5]! * s, 0, -m[7]! * s, 0, 0, 1, 0, m[12]!, m[13]!, 0, m[15]!].join()})`;
      const alive = new Set<number>();
      pieces.forEach((p, order) => {
        const url = urls.get(p.picture);
        if (url === undefined) return;
        alive.add(p.id);
        let image = images.get(p.id);
        if (image === undefined) {
          image = document.createElement('img');
          images.set(p.id, image);
          plane.append(image);
        }
        if (image.src !== url) image.src = url;
        const [w, h] = [p.width * DENSITY, p.height * DENSITY];
        image.style.cssText = `width:${w}px;height:${h}px;z-index:${order};opacity:${p.colour[3]};transform:translate(${p.x * DENSITY - w / 2}px,${-p.y * DENSITY - h / 2}px) rotate(${-p.turn}deg)`;
      });
      for (const [id, image] of images) {
        if (alive.has(id)) continue;
        image.remove();
        images.delete(id);
      }
    },
  };
}
