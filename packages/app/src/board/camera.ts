// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/Scripts/Quest/CameraController.cs
// The per-frame part of CameraController (FixedUpdate and Update: wheel, pinch, arrow keys, dragging, limits and the move
// to the target) and the scene's camera, a perspective camera that leans over the board as over a table. The state
// (position, target, limits) is the engine's CameraController. The app may lean the camera more than Valkyrie does: it
// turns around the point Valkyrie's camera looks at, at the same distance, so the middle of the screen shows the same.
import { CameraController, Vector3 } from '@universalis/engine';
import { TILT, pixelsPerUnit, viewCentre, type BoardPoint, type ViewSize } from './lens.ts';

export * from './lens.ts';

// How fast to move the screen when arrows used (per FixedUpdate)
const keyScrollRate = 0.3;
// How much to zoom in/out with wheel
const mouseWheelScrollRate = 15;
// Max zoom in
const maxZoom = -1;
// Max zoom out
const minZoom = -25;
// Pinch zoom speed
const pinchZoomSpeed = 0.05;
/** Unity's Time.fixedDeltaTime: FixedUpdate runs 50 times a second. */
const fixedDeltaTime = 0.02;

export type ArrowKey = 'up' | 'down' | 'left' | 'right';

/** Not in Valkyrie: where the camera goes to show this point in the middle of the screen at this height (the editor's map). */
export function positionShowing(centre: BoardPoint, z: number): Vector3 {
  const height = Math.min(maxZoom, Math.max(minZoom, z));
  return new Vector3(centre.x, centre.y - Math.abs(height) * Math.tan(TILT), height);
}

/** Input.GetAxis("Mouse ScrollWheel") for a wheel event: 0.1 a notch, positive away from the player. */
export function wheelAxis(deltaY: number, deltaMode: number): number {
  // A notch is 100 pixels, 3 lines or a page
  const pixels = deltaMode === 1 ? (deltaY * 100) / 3 : deltaMode === 2 ? deltaY * 100 : deltaY;
  return -pixels / 1000;
}

/** How far the wheel moves the camera. */
export function wheelZoom(axis: number): number {
  return axis * mouseWheelScrollRate;
}

/** How far a pinch moves the camera: the change of the distance between the touches, in device pixels. */
export function pinchZoom(distanceChange: number): number {
  return distanceChange * pinchZoomSpeed;
}

// The wheel and the pinch move the camera up or down
// Valkyrie: CameraController.cs CameraController.FixedUpdate (zoomed)
export function zoom(cc: CameraController, dz: number): void {
  // Translate the camera up/down
  let z = cc.position.z + dz;
  // disable automatic translating to avoid loops
  cc.targetSet = false;

  // Limit how high/low the camera can go
  if (z > maxZoom) z = maxZoom;
  if (z < minZoom) z = minZoom;
  cc.position = new Vector3(cc.position.x, cc.position.y, z);
}

// Check for arrow keys and move camera around (keyScrollRate each FixedUpdate)
// Valkyrie: CameraController.cs CameraController.FixedUpdate (arrow keys)
export function panKeys(cc: CameraController, held: ReadonlySet<ArrowKey>, deltaTime: number): void {
  if (CameraController.panDisable || held.size === 0) return;
  const rate = (keyScrollRate / fixedDeltaTime) * deltaTime;
  let { x, y } = cc.position;
  if (held.has('up')) y += rate;
  if (held.has('down')) y -= rate;
  if (held.has('left')) x -= rate;
  if (held.has('right')) x += rate;
  // disable automatic translating to avoid loops
  cc.targetSet = false;
  cc.position = new Vector3(x, y, cc.position.z);
}

// If mouse is held down update camera: the point grabbed stays under the pointer
// Valkyrie: CameraController.cs CameraController.Update (dragging)
export function drag(cc: CameraController, grabbed: BoardPoint, under: BoardPoint): void {
  cc.position = new Vector3(cc.position.x + grabbed.x - under.x, cc.position.y + grabbed.y - under.y, cc.position.z);
  // dragging disables target moving
  cc.targetSet = false;
}

// Limit camera movement
// Valkyrie: CameraController.cs CameraController.FixedUpdate and Update (limit camera position)
export function limit(cc: CameraController): void {
  let { x, y } = cc.position;
  if (cc.minLimit) {
    if (x < cc.minPanX) x = cc.minPanX;
    if (y < cc.minPanY) y = cc.minPanY;
  }
  if (cc.maxLimit) {
    if (x > cc.maxPanX) x = cc.maxPanX;
    if (y > cc.maxPanY) y = cc.maxPanY;
  }
  if (x !== cc.position.x || y !== cc.position.y) cc.position = new Vector3(x, y, cc.position.z);
}

// If we are moving to a target position
// Valkyrie: CameraController.cs CameraController.Update (targetSet)
// Not in Valkyrie: keepZoom (an advanced option, Valkyrie issue #466) moves only across the board, at the player's zoom
export function followTarget(cc: CameraController, deltaTime: number, keepZoom = false): void {
  if (!cc.targetSet) return;
  if (keepZoom && cc.camTarget.z !== cc.position.z) cc.camTarget = new Vector3(cc.camTarget.x, cc.camTarget.y, cc.position.z);
  // Calculate distance to target
  const camJumpDist = distance(cc.position, cc.camTarget);
  // Are we close?
  if (camJumpDist > 0.1) {
    // How many units to move this frame
    const moveDist = deltaTime * CameraController.autoPanSpeed;
    cc.position = moveTowards(cc.position, cc.camTarget, moveDist);
  } else {
    // Close enough to target, finish move
    cc.targetSet = false;
  }
}

/** Vector3.MoveTowards */
export function moveTowards(current: Vector3, target: Vector3, maxDistanceDelta: number): Vector3 {
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const dz = target.z - current.z;
  const sqdist = dx * dx + dy * dy + dz * dz;
  if (sqdist === 0 || (maxDistanceDelta >= 0 && sqdist <= maxDistanceDelta * maxDistanceDelta)) return target;
  const dist = Math.sqrt(sqdist);
  return new Vector3(current.x + (dx / dist) * maxDistanceDelta, current.y + (dy / dist) * maxDistanceDelta, current.z + (dz / dist) * maxDistanceDelta);
}

function distance(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** A box on the board, in board units: what the pieces on it cover. */
export interface BoardBox {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/**
 * Not in Valkyrie (16 November 2026): how far from the pieces the middle of the screen may go, as a share of half the
 * screen, so that some piece always stays in view.
 */
export const REACH = 0.5;

/**
 * Not in Valkyrie (16 November 2026), whose camera goes anywhere unless the scenario limits it: the middle of the screen
 * stays within REACH of half a screen from the pieces on the board, so the board cannot be lost. On an iPad whose map had
 * gone black, a player dragged blindly and saved with the camera sixty units away from every tile: the map then stayed
 * black. A game saved like that comes back to its board on its first frame. Nothing moves while the camera heads for an
 * event's target, nor without pieces.
 */
export function keepBoardInReach(cc: CameraController, pieces: BoardBox | null, view: ViewSize): void {
  if (pieces === null || cc.targetSet || view.width <= 0 || view.height <= 0) return;
  const perUnit = pixelsPerUnit(cc.position.z, view);
  const reachX = (view.width / 2 / perUnit) * REACH;
  const reachY = (view.height / 2 / perUnit) * REACH;
  const centre = viewCentre(cc.position);
  const x = Math.min(pieces.right + reachX, Math.max(pieces.left - reachX, centre.x));
  const y = Math.min(pieces.top + reachY, Math.max(pieces.bottom - reachY, centre.y));
  if (x === centre.x && y === centre.y) return;
  cc.position = new Vector3(x, cc.position.y + y - centre.y, cc.position.z);
}
