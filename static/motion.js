"use strict";

const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const pressable = ".button, .text-button, .icon-btn, .mode, .drop-area";
const touches = new Map();
let touchFrame = 0, touchTime = 0;

function touchOf(node) {
  if (!touches.has(node)) touches.set(node, { value: 0, speed: 0, target: 0, dx: 0, dy: 0, startX: 0, startY: 0, width: node.offsetWidth, pointer: null });
  return touches.get(node);
}
function runTouches() { if (!touchFrame) { touchTime = performance.now(); touchFrame = requestAnimationFrame(stepTouches); } }
function stepTouches(now) {
  touchFrame = 0;
  const dt = Math.min(.034, Math.max(.001, (now - touchTime) / 1000)); touchTime = now;
  for (const [node, touch] of touches) {
    const [tempo, damping] = touch.target ? [20, .7] : [15, .36];
    for (let i = 0; i < 4; i++) {
      touch.speed += (tempo * tempo * (touch.target - touch.value) - 2 * damping * tempo * touch.speed) * dt / 4;
      touch.value += touch.speed * dt / 4;
    }
    if (!touch.target) { touch.dx *= Math.exp(-dt / .07); touch.dy *= Math.exp(-dt / .07); }
    const settled = !touch.target && Math.abs(touch.value) < .002 && Math.abs(touch.speed) < .02;
    node.style.setProperty("--glow", settled ? "0" : Math.max(0, Math.min(1, touch.value)).toFixed(3));
    if (settled || motionPreference.matches) node.style.transform = "";
    else {
      const grow = 1 + Math.min(.25, 14 / touch.width) * touch.value;
      const long = 1 + 1.2 * (Math.abs(touch.dx) - Math.abs(touch.dy)) / Math.max(120, touch.width);
      node.style.transform = `translate(${touch.dx.toFixed(2)}px,${touch.dy.toFixed(2)}px) scale(${(grow * long).toFixed(4)},${(grow / long).toFixed(4)})`;
    }
    if (settled || !node.isConnected) touches.delete(node);
  }
  if (touches.size) touchFrame = requestAnimationFrame(stepTouches);
}
function placeGlow(node, x, y) {
  const bounds = node.getBoundingClientRect();
  node.style.setProperty("--glow-x", `${x - bounds.left}px`); node.style.setProperty("--glow-y", `${y - bounds.top}px`);
}
function release(pointer) {
  for (const touch of touches.values()) if (touch.pointer === pointer) { touch.target = 0; touch.pointer = null; }
  runTouches();
}

document.addEventListener("pointerdown", event => {
  const node = event.target.closest(pressable);
  if (!node || node.disabled || event.button) return;
  const touch = touchOf(node);
  Object.assign(touch, { target: 1, startX: event.clientX, startY: event.clientY, pointer: event.pointerId });
  placeGlow(node, event.clientX, event.clientY); runTouches();
});
document.addEventListener("pointermove", event => {
  for (const [node, touch] of touches) if (touch.pointer === event.pointerId) {
    touch.dx = 8 * Math.tanh((event.clientX - touch.startX) / 90); touch.dy = 8 * Math.tanh((event.clientY - touch.startY) / 90);
    placeGlow(node, event.clientX, event.clientY);
  }
}, { passive: true });
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, event => release(event.pointerId));
document.addEventListener("keydown", event => {
  const node = event.target.closest?.(pressable);
  if (!node || node.disabled || event.repeat || ![" ", "Enter"].includes(event.key)) return;
  const bounds = node.getBoundingClientRect();
  Object.assign(touchOf(node), { target: 1, pointer: "key" });
  placeGlow(node, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2); runTouches();
});
document.addEventListener("keyup", () => release("key"));
addEventListener("blur", () => { for (const touch of touches.values()) { touch.target = 0; touch.pointer = null; } runTouches(); });
