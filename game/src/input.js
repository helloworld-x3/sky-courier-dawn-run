// input.js — keyboard and mouse controls.
// Mouse position acts as the stick when the pointer is over the canvas;
// arrow keys / A,D always work. W/S (or Shift/Ctrl) work the throttle lever.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    pitchIn: 0,
    rollIn: 0,
    throttleIn: 0,
    brake: false,
    mouseStick: false,
    mouseX: 0,
    mouseY: 0,
    pressed: new Set(), // edge-triggered keys, drained each frame
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) state.pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    state.mouseY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    state.mouseStick = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    state.pressed.add('click');
    const rect = canvas.getBoundingClientRect();
    state.clickX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    state.clickY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('pointerleave', () => { state.mouseStick = false; });

  const held = (...names) => names.some((n) => keys.has(n));
  const dead = (v, zone = 0.12) => (Math.abs(v) < zone ? 0 : v);

  state.update = (dt) => {
    // Throttle lever stays where you leave it.
    if (held('w', 'shift')) state.throttleIn = Math.min(1, state.throttleIn + dt * 0.85);
    if (held('s', 'control')) state.throttleIn = Math.max(0, state.throttleIn - dt * 0.85);
    if (held('x')) state.throttleIn = 0;

    let pitch = 0;
    let roll = 0;
    if (held('arrowup')) pitch += 1;    // pull back: nose up
    if (held('arrowdown')) pitch -= 1;
    if (held('arrowright', 'd')) roll += 1;
    if (held('arrowleft', 'a')) roll -= 1;

    if (pitch === 0 && roll === 0 && state.mouseStick) {
      roll = dead(state.mouseX) * 1.15;
      pitch = dead(-state.mouseY) * 1.05;
    }
    state.pitchIn = Math.max(-1, Math.min(1, pitch));
    state.rollIn = Math.max(-1, Math.min(1, roll));
    state.brake = held('b', ' ');
  };

  state.takePressed = () => {
    const out = new Set(state.pressed);
    state.pressed.clear();
    return out;
  };

  return state;
}
