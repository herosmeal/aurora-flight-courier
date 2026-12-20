// Keyboard + mouse controls. Mouse position steers like a gentle yoke
// (offset from screen centre banks and pitches), the wheel works the
// throttle, and a click drops cargo. Keys always win while held.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, active: false, wheel: 0, clicked: false };
  const pressed = new Set();

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX / innerWidth;
    mouse.y = e.clientY / innerHeight;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    mouse.x = e.clientX / innerWidth;
    mouse.y = e.clientY / innerHeight;
    mouse.clicked = true;
    pressed.add('Pointer');
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    mouse.wheel += e.deltaY < 0 ? 0.09 : -0.09;
  }, { passive: false });

  const held = (...codes) => codes.some((c) => keys.has(c));

  return {
    // One frame of flight controls, consumed by the fixed-step loop.
    flightControls() {
      let bank = 0, pitch = 0, throttleDelta = 0;
      if (held('ArrowLeft', 'KeyA')) bank -= 1;
      if (held('ArrowRight', 'KeyD')) bank += 1;
      if (held('ArrowUp')) pitch += 1;      // up arrow climbs (arcade sense)
      if (held('ArrowDown')) pitch -= 1;
      if (held('KeyW', 'ShiftLeft', 'ShiftRight')) throttleDelta += 0.55;
      if (held('KeyS', 'ControlLeft', 'ControlRight')) throttleDelta -= 0.55;
      if (bank === 0 && mouse.active) bank = deadband((mouse.x - 0.5) * 2.4);
      if (pitch === 0 && mouse.active) pitch = deadband((0.5 - mouse.y) * 2.2);
      if (mouse.wheel !== 0) { throttleDelta += mouse.wheel * 4; mouse.wheel = 0; }
      const drop = pressed.has('Space') || mouse.clicked;
      mouse.clicked = false;
      return { bank, pitch, throttleDelta, drop };
    },
    wasPressed(code) { return pressed.has(code); },
    pointer() { return { x: mouse.x, y: mouse.y }; },
    endFrame() { pressed.clear(); },
  };
}

function deadband(v) {
  return Math.abs(v) < 0.14 ? 0 : Math.max(-1, Math.min(1, v));
}
