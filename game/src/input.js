// Input: keyboard, mouse drag steering, wheel throttle and touch pads.
// One shape out: { pitch, roll, throttleUp, throttleDown, throttleSet, brake }
// plus edge-triggered actions the main loop polls (flaps, gear, camera, pause...).

export function createInput(canvas) {
  const keys = new Set();
  const actions = [];
  const state = {
    pitch: 0, roll: 0, throttleUp: false, throttleDown: false,
    throttleSet: null, brake: false, mouseSteer: false,
  };
  let dragStart = null;
  let wheelThrottle = null;

  const down = (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    const map = {
      KeyF: 'flaps', KeyG: 'gear', KeyC: 'camera', KeyM: 'map',
      KeyP: 'pause', Escape: 'pause', KeyR: 'restart', Enter: 'confirm',
      KeyH: 'help', Digit1: 'cam1', Digit2: 'cam2', Digit3: 'cam3',
    };
    if (map[e.code]) actions.push(map[e.code]);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  };
  const up = (e) => keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  canvas.addEventListener('pointerdown', (e) => {
    dragStart = { x: e.clientX, y: e.clientY };
    state.mouseSteer = true;
    actions.push('pointer');
    state.pointer = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    state.pointer = { x: e.clientX, y: e.clientY };
    if (!dragStart) return;
    state.roll = Math.max(-1, Math.min(1, (e.clientX - dragStart.x) / 130));
    state.pitch = Math.max(-1, Math.min(1, (dragStart.y - e.clientY) / 130));
  });
  const release = () => { dragStart = null; state.mouseSteer = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointerleave', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheelThrottle = (wheelThrottle === null ? 0.6 : wheelThrottle) + (e.deltaY < 0 ? 0.06 : -0.06);
    wheelThrottle = Math.max(0, Math.min(1, wheelThrottle));
  }, { passive: false });

  // Touch pads: left half steers by drag (above), right-edge taps work the throttle.
  canvas.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      if (t.clientX > window.innerWidth * 0.82) {
        actions.push(t.clientY < window.innerHeight / 2 ? 'throttleTapUp' : 'throttleTapDown');
      }
    }
  }, { passive: true });

  function poll() {
    if (!state.mouseSteer) {
      state.roll = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
                 - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      // ArrowUp pushes the nose down (stick forward), ArrowDown pulls up.
      state.pitch = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
    }
    state.throttleUp = keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    state.throttleDown = keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight');
    state.brake = keys.has('Space');
    state.throttleSet = wheelThrottle;
    wheelThrottle = null;
    return state;
  }

  function takeActions() {
    const out = actions.slice();
    actions.length = 0;
    return out;
  }

  return { poll, takeActions, state };
}
