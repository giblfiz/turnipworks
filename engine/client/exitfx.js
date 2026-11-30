// AN AREA EXIT'S LOOK (2026-11-27; core/exits.js; Harry: "we need a visual language that says METAGAME TABLE. Maybe an
// arrow that goes on the floor, a big translucent arrow that says 'to wherever'"). It is drawn as the table's own UI, in
// the family of the grid, the selection rings and the pings, never as scenery:
//   a big flat ARROW on the floor (two squares by two), translucent, unlit (light, darkness and time of day leave it as it
//   is), in a muted UI tint (slate blue unless the GM chose another), a crisp outline and slow chevrons running along it
//   toward its tip. The chip that says where it leads ("To New Jack City", the area's picture) is a DOM label laid over
//   the view by surfaces/exits.js, like a room's label.
//   Hidden from players (the GM side): the hidden violet, fainter, its outline dashed (and the world's "Hidden" pill).
//   Leads nowhere (not set up, unlinked): grey and still. Locked: fainter, still.
// It is the thing's own visual (world.js visualOf), so the cut, the fog of war and a far building's sleep hide it as they
// hide any thing; nothing of another area is ever drawn. One small pane per exit, one draw, a few lines of maths a pixel.
import * as THREE from 'three';
import { exitColor, exitUse, EXIT_DIMS, EXIT_COLOR } from '../core/exits.js';
import { MARK_DIMS, isLanding } from '../core/travel.js';

export const EXIT_CLOCK = { value: 0 }; // seconds; world.js frame sets it (one clock for every exit)
const HIDDEN = '#9b7bff', NOWHERE = '#9aa0a8';
const VERT = /* glsl */`varying vec2 vP; uniform vec2 uSize; void main() { vP = (uv - 0.5) * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// vP: feet in the arrow's own frame, x across, y along (its tip at +y = the thing's +z)
const FRAG = /* glsl */`
uniform float uTime; uniform vec3 uColor; uniform vec2 uSize; uniform float uOn; uniform float uRun; uniform float uDash; varying vec2 vP;
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2, v0 = p - p0, v1 = p - p1, v2 = p - p2;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0), pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0), pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
void main() {
  float w = uSize.x, d = uSize.y, zh = d * 0.04;
  float shaft = sdBox(vP - vec2(0.0, (-d * 0.5 + 0.5 + zh) * 0.5), vec2(w * 0.17, (zh - (-d * 0.5 + 0.5)) * 0.5));
  float head = sdTri(vP, vec2(-w * 0.45, zh), vec2(w * 0.45, zh), vec2(0.0, d * 0.5 - 0.35));
  float sd = min(shaft, head);
  if (sd > 0.25) discard;
  float edge = 1.0 - smoothstep(0.0, 0.22, abs(sd + 0.09));
  float dash = uDash > 0.5 ? step(0.5, fract((vP.x + vP.y) * 0.45)) : 1.0;
  float inside = 1.0 - smoothstep(-0.05, 0.05, sd);
  float chev = fract((vP.y - abs(vP.x) * 0.7) / 2.6 - uTime * 0.35 * uRun);
  float band = smoothstep(0.0, 0.12, chev) * (1.0 - smoothstep(0.28, 0.42, chev)) * inside * smoothstep(0.35, 1.2, -sd);
  float a = (inside * 0.13 + band * 0.3 * uRun + edge * 0.85 * dash) * uOn;
  gl_FragColor = vec4(mix(uColor, vec3(1.0), edge * 0.2 + band * 0.3), clamp(a, 0.0, 0.9));
}`;
// the arrow of an exit entity (its group's frame: lying on y = 0, its tip toward +z)
export function exitVisual(e, gmSide = false) {
  const [w, , d] = e.dims || EXIT_DIMS, g = new THREE.Group();
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uTime: EXIT_CLOCK, uColor: { value: new THREE.Color(exitColor(e)) }, uSize: { value: new THREE.Vector2(w, d) }, uOn: { value: 1 }, uRun: { value: 1 }, uDash: { value: 0 } } });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  pane.rotation.x = Math.PI / 2; // (its +y, the tip, onto the thing's +z) pane.position.y = 0.07; pane.renderOrder = 4; // (over floor tiles at 0.02 and rugs at 0.04)
  pane.userData.noGhost = true; pane.userData.exitArrow = true; pane.castShadow = pane.receiveShadow = false;
  g.add(pane); g.userData.exit = true;
  tuneExit(g, e, gmSide);
  return g;
}
// its tint and state, when the exit changes (world.js place)
export function tuneExit(v, e, gmSide = false) {
  const pane = v?.children?.find?.(o => o.userData.exitArrow); if (!pane) return;
  const U = pane.material.uniforms, hid = gmSide && e.hidden, nowhere = !e.exit?.to, locked = exitUse(e) === 'locked';
  U.uTime = EXIT_CLOCK;
  U.uColor.value.set(hid ? HIDDEN : nowhere ? NOWHERE : exitColor(e));
  U.uOn.value = hid ? 0.6 : locked ? 0.55 : 1;
  U.uRun.value = nowhere || locked || reduced() ? 0 : 1;
  U.uDash.value = hid ? 1 : 0;
  pane.visible = gmSide || !nowhere; // (an exit that leads nowhere, or nowhere a player can see, is not shown to players)
}
const reduced = () => typeof matchMedia !== 'undefined' && (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));

// THE AREA ENTRANCE AND A ONE-WAY EXIT'S LANDING (2026-11-29; core/travel.js; Harry: "a circle in the SAME table-UI visual
// language as the exit arrows ... with INWARD chevrons (the exit arrow points out)"). The same family as the arrow: flat on
// its floor, translucent, unlit, the muted slate, a crisp outline. Inside it, slow chevrons come in from the back of the
// circle to its middle, pointing the way an arriving pawn then faces (the thing's +z, its Turn), and a brighter arc on
// the rim in front says the same at a glance. Only the GM side ever has one to draw (the relay never sends them to
// players); the chip ("Entrance", "Arrival · from <area>") is a DOM label, surfaces/exits.js. Red: no floor (placing).
const MARK_FRAG = /* glsl */`
uniform float uTime; uniform vec3 uColor; uniform vec2 uSize; uniform float uOn; uniform float uRun; varying vec2 vP;
void main() {
  float R = min(uSize.x, uSize.y) * 0.5 - 0.3, r = length(vP);
  float sd = r - R;
  if (sd > 0.3) discard;
  float inside = 1.0 - smoothstep(-0.05, 0.05, sd);
  float front = smoothstep(0.82, 0.97, vP.y / max(r, 1e-3));
  float edge = 1.0 - smoothstep(0.0, 0.2 + 0.25 * front, abs(sd + 0.08));
  // the chevrons: from the back rim to the middle, pointing +y (the way in), fading as they arrive
  float lane = 1.0 - smoothstep(R * 0.42, R * 0.55, abs(vP.x));
  float come = smoothstep(-R + 0.2, -R + 1.2, vP.y) * (1.0 - smoothstep(-R * 0.35, R * 0.12, vP.y));
  float chev = fract((vP.y + abs(vP.x) * 0.75) / 2.0 - uTime * 0.3 * uRun); // (each a ^ whose point is the way in: +y)
  float band = smoothstep(0.0, 0.1, chev) * (1.0 - smoothstep(0.3, 0.42, chev)) * inside * lane * come;
  float hub = 1.0 - smoothstep(0.35, 0.6, r);
  float a = (inside * 0.11 + band * 0.42 + hub * 0.18 + edge * (0.8 + 0.15 * front)) * uOn;
  gl_FragColor = vec4(mix(uColor, vec3(1.0), edge * (0.18 + 0.3 * front) + band * 0.35), clamp(a, 0.0, 0.9));
}`;
export function markVisual(e) {
  const [w, , d] = MARK_DIMS, g = new THREE.Group();
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: MARK_FRAG, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uTime: EXIT_CLOCK, uColor: { value: new THREE.Color(EXIT_COLOR) }, uSize: { value: new THREE.Vector2(w, d) }, uOn: { value: 1 }, uRun: { value: 1 } } });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  pane.rotation.x = Math.PI / 2; pane.position.y = 0.07; pane.renderOrder = 4; // (as the arrow: over floor tiles and rugs)
  pane.userData.noGhost = true; pane.userData.exitArrow = true; pane.userData.markCircle = true; pane.castShadow = pane.receiveShadow = false;
  g.add(pane); g.userData.exit = true; g.userData.mark = true;
  tuneMark(g, e);
  return g;
}
export function tuneMark(v, e, bad = false) {
  const pane = v?.children?.find?.(o => o.userData.markCircle); if (!pane) return;
  const U = pane.material.uniforms;
  U.uTime = EXIT_CLOCK; U.uColor.value.set(bad ? '#e0564a' : EXIT_COLOR); U.uRun.value = reduced() ? 0 : 1; U.uOn.value = isLanding(e) ? 0.92 : 1;
}
