// Keyboard and mouse controls. Arrows or WASD fly, Shift/Ctrl work the throttle,
// Space drops a parcel, and dragging the mouse steers like a stick.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { active: false, x: 0, y: 0 };
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => { mouse.active = true; mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('pointermove', (e) => { if (mouse.active) { mouse.x = e.clientX; mouse.y = e.clientY; } });
  addEventListener('pointerup', () => { mouse.active = false; });

  const down = (...codes) => codes.some((c) => keys.has(c));
  return {
    // Continuous flight controls for this frame.
    controls() {
      let pitch = (down('ArrowUp', 'KeyW') ? 1 : 0) - (down('ArrowDown', 'KeyS') ? 1 : 0);
      let roll = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0);
      if (mouse.active) {
        roll = Math.max(-1, Math.min(1, (mouse.x / innerWidth - 0.5) * 2.6));
        pitch = Math.max(-1, Math.min(1, (0.5 - mouse.y / innerHeight) * 2.6));
      }
      const throttleDelta = (down('ShiftLeft', 'ShiftRight') ? 0.55 : 0) -
        (down('ControlLeft', 'ControlRight') ? 0.55 : 0);
      return { pitch, roll, throttleDelta };
    },
    // One-shot key presses since the last call (menus, pause, parcel drop...).
    takePressed() { const out = [...pressed]; pressed.clear(); return out; },
    isDown: down,
  };
}
