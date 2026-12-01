// Keyboard and mouse, read once per frame into a plain input snapshot the
// game loop and the screenshot autopilot both use.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    gather: false, // E held (edge-triggered by the game)
    attack: false, // Space or left click (edge-triggered)
    eat: false, // Q
    cook: false, // C
    buildKey: 0, // 1, 2 or 3 pressed this frame, else 0
    pause: false, // P or Escape
    mute: false, // M
    restart: false, // R
    start: false, // Enter or click on the title screen
    mouseX: 0,
    mouseY: 0, // canvas pixels
    mouseDown: false,
    mouseSeen: false, // true once the mouse has moved (drives the build ghost)
    clicked: false, // left button pressed this frame
    clickedX: 0,
    clickedY: 0,
  };
  const pressed = new Set(); // keys pressed since last snapshot (edge)

  function keyName(e) {
    return e.key.toLowerCase();
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!e.repeat) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(keyName(e));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    input.mouseSeen = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const r = canvas.getBoundingClientRect();
    input.mouseDown = true;
    input.clicked = true;
    input.clickedX = (e.clientX - r.left) * (canvas.width / r.width);
    input.clickedY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /** Fill `input` from the live devices. Call once per frame. */
  input.poll = function poll() {
    input.up = keys.has('w') || keys.has('arrowup');
    input.down = keys.has('s') || keys.has('arrowdown');
    input.left = keys.has('a') || keys.has('arrowleft');
    input.right = keys.has('d') || keys.has('arrowright');
    input.gather = pressed.has('e');
    input.attack = pressed.has(' ') || input.clicked;
    input.eat = pressed.has('q');
    input.cook = pressed.has('c');
    input.buildKey = pressed.has('1') ? 1 : pressed.has('2') ? 2 : pressed.has('3') ? 3 : 0;
    input.pause = pressed.has('p') || pressed.has('escape');
    input.mute = pressed.has('m');
    input.restart = pressed.has('r');
    input.start = pressed.has('enter') || input.clicked;
    pressed.clear();
    // NOTE: input.clicked is NOT cleared here — update() consumes it (a
    // click is a build or a swing, decided there). Clearing it here would
    // swallow every mouse click before the game ever saw it.
  };
  return input;
}

/** A blank input snapshot, for the autopilot in shots.js to drive. */
export function blankInput() {
  return {
    up: false, down: false, left: false, right: false,
    gather: false, attack: false, eat: false, cook: false,
    buildKey: 0, pause: false, mute: false, restart: false, start: false,
    mouseX: 0, mouseY: 0, mouseDown: false, mouseSeen: false, clicked: false, clickedX: 0, clickedY: 0,
    poll() {},
  };
}
