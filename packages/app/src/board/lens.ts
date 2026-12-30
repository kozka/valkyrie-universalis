// The scene's camera as plain numbers, without the engine: what the board (camera.ts) and the television's view
// (tv/view/), which does not carry the engine, both see through. Not ported from Valkyrie.

/** Where the camera is: the engine's Vector3, or the same three numbers. */
export interface CameraPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The scene's camera: rotation (-10, 0, 0), so it looks a little up the board, and a vertical field of view of 60°. */
export const VALKYRIE_TILT = 10;
export const TILT = (VALKYRIE_TILT * Math.PI) / 180;
const HALF_FIELD_OF_VIEW = Math.PI / 6;
/** The camera's clipping planes: nothing nearer than this is drawn. */
const NEAR_CLIP = 0.3;
const FAR_CLIP = 10000;

export interface ViewSize {
  width: number;
  height: number;
  /** How far the camera leans from looking straight down, in degrees: Valkyrie's when not given. */
  tilt?: number;
}

export interface BoardPoint {
  x: number;
  y: number;
}

/** The point of the board at the middle of the screen, where the camera looks. */
export function viewCentre(position: CameraPosition): BoardPoint {
  return { x: position.x, y: position.y + Math.abs(position.z) * Math.tan(TILT) };
}

/** Screen pixels per board unit at the middle of the screen, for a camera at this height. */
export function pixelsPerUnit(z: number, view: ViewSize): number {
  const distance = Math.abs(z) / Math.cos(TILT);
  return view.height / (2 * distance * Math.tan(HALF_FIELD_OF_VIEW));
}

/** The camera that draws the board: where it is and how it leans. With Valkyrie's tilt it is Valkyrie's camera. */
interface Lens {
  /** In doubles: Vector3 keeps Unity's floats. */
  eye: { x: number; y: number; z: number };
  sin: number;
  cos: number;
  /** Pixels per unit of the view plane at distance 1. */
  focal: number;
}

function lens(position: CameraPosition, view: ViewSize): Lens {
  const tilt = ((view.tilt ?? VALKYRIE_TILT) * Math.PI) / 180;
  const centre = viewCentre(position);
  // The distance from Valkyrie's camera to the point it looks at
  const distance = Math.abs(position.z) / Math.cos(TILT);
  const sin = Math.sin(tilt);
  const cos = Math.cos(tilt);
  return {
    eye: { x: centre.x, y: centre.y - distance * sin, z: -distance * cos },
    sin,
    cos,
    focal: view.height / 2 / Math.tan(HALF_FIELD_OF_VIEW),
  };
}

/** Where the camera that draws the board is: Valkyrie's position when it leans as Valkyrie's. */
export function eye(position: CameraPosition, view: ViewSize): { x: number; y: number; z: number } {
  return lens(position, view).eye;
}

/** Where a board point is on the screen (pixels from the top left; board y goes up, screen y down), in perspective. */
export function boardToScreen(point: BoardPoint, position: CameraPosition, view: ViewSize): BoardPoint {
  const { eye, sin, cos, focal } = lens(position, view);
  const rx = point.x - eye.x;
  const ry = point.y - eye.y;
  const rz = -eye.z;
  // The camera's right is the board's x; its up and its forward lean by the tilt
  const up = ry * cos - rz * sin;
  const depth = ry * sin + rz * cos;
  return { x: view.width / 2 + (focal * rx) / depth, y: view.height / 2 - (focal * up) / depth };
}

// Get mouse position in board space coordinates: the ray from the camera through the pointer meets the board
// Valkyrie: CameraController.cs CameraController.GetMouseBoardPlane
export function screenToBoard(x: number, y: number, position: CameraPosition, view: ViewSize): BoardPoint {
  const { eye, sin, cos, focal } = lens(position, view);
  const a = (x - view.width / 2) / focal;
  const b = -(y - view.height / 2) / focal;
  // Ray direction: right * a + up * b + forward
  const dy = b * cos + sin;
  const dz = -b * sin + cos;
  const distance = -eye.z / dz;
  return { x: eye.x + distance * a, y: eye.y + distance * dy };
}

/**
 * The perspective as a matrix for the board's shader (column-major): a board point (x, y, 0, 1) becomes
 * (px·w, py·w, z, w), with (px, py) its pixel on the screen as boardToScreen gives it, w its depth, and z clipping it
 * at the camera's near and far planes.
 */
export function boardToScreenMatrix(position: CameraPosition, view: ViewSize, out = new Float32Array(16)): Float32Array {
  const { eye, sin, cos, focal } = lens(position, view);
  const halfWidth = view.width / 2;
  const halfHeight = view.height / 2;
  // depth = sin·y + depthOffset; up = cos·y + upOffset
  const depthOffset = -eye.y * sin - eye.z * cos;
  const upOffset = -eye.y * cos + eye.z * sin;
  const zScale = (FAR_CLIP + NEAR_CLIP) / (FAR_CLIP - NEAR_CLIP);
  const zOffset = (-2 * FAR_CLIP * NEAR_CLIP) / (FAR_CLIP - NEAR_CLIP);
  // Column 0: x
  out[0] = focal;
  out[1] = 0;
  out[2] = 0;
  out[3] = 0;
  // Column 1: y
  out[4] = halfWidth * sin;
  out[5] = halfHeight * sin - focal * cos;
  out[6] = zScale * sin;
  out[7] = sin;
  // Column 2: z, always 0 on the board
  out[8] = 0;
  out[9] = 0;
  out[10] = 0;
  out[11] = 0;
  // Column 3: the constant part
  out[12] = halfWidth * depthOffset - focal * eye.x;
  out[13] = halfHeight * depthOffset - focal * upOffset;
  out[14] = zScale * depthOffset + zOffset;
  out[15] = depthOffset;
  return out;
}
