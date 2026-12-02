// .worktrees/pages-studio-notes/bouldergamedev/bouldergamedev-website/public/site/src/game/physics.ts
var WIDTH = 900;
var HEIGHT = 800;
var STEP = 1 / 120;
var HAND_Y = 22;
var HOOK_SPEED = 900;
var HOOK_RANGE = 420;
var GRAVITY = 1050;
var SPAWN = { x: 170, y: 702 };
var clamp = (n, min, max) => Math.max(min, Math.min(max, n));
var course = [
  [110, 702, 130, 0, 0, 0],
  [285, 575, 105, 110, 0.9, 0],
  [105, 440, 90, 65, 1.05, 1.2],
  [520, 610, 100, 105, 0.8, 2],
  [420, 420, 110, 0, 0, 0],
  [695, 465, 95, 80, 0.95, 1],
  [270, 300, 85, 100, 1.1, 2.1],
  [560, 275, 90, 120, 0.85, 3.5],
  [90, 215, 90, 45, 0.9, 1.5],
  [715, 325, 85, 70, 1.15, 0.5],
  [390, 155, 85, 100, 1, 2.4],
  [735, 190, 90, 0, 0, 0]
];
var ledges = course.map(([x, y, width, range, speed, phase]) => ({ x, y, width, range, speed, phase }));
var REST_PLATFORM = 4;
var SUMMIT = ledges.length - 1;
var platformX = (index, time) => {
  const p = ledges[index];
  return p.x + Math.sin(time * p.speed + p.phase) * p.range;
};
function getLedges(time, output = ledges.map(({ x, y, width }) => ({ x, y, width }))) {
  for (let i = 0;i < output.length; i++)
    output[i].x = platformX(i, time);
  return output;
}
function createClimber() {
  return {
    ...SPAWN,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: true,
    platform: 0,
    elapsed: 0,
    altitude: 0,
    visited: [0],
    won: false,
    jumpBuffer: 0,
    coyote: 0.1,
    grapple: null,
    platforms: getLedges(0),
    previousPlatforms: getLedges(0)
  };
}
function releaseGrapple(p) {
  p.grapple = null;
}
function jump(p) {
  if (!p.won)
    p.jumpBuffer = 0.14;
}
function useGrapple(p) {
  if (p.won)
    return;
  if (p.grapple) {
    if (p.grapple.phase !== "swinging")
      return;
    releaseGrapple(p);
    p.grounded = false;
    p.platform = -1;
    p.coyote = p.jumpBuffer = 0;
    return "launched";
  }
  p.grapple = {
    platform: -1,
    phase: "flying",
    hookX: p.x,
    hookY: p.y - HAND_Y,
    vx: p.facing * HOOK_SPEED / Math.SQRT2,
    vy: -HOOK_SPEED / Math.SQRT2,
    distance: 0,
    offsetX: 0,
    offsetY: 0,
    length: 0
  };
  return "fired";
}
function hitRect(x, y, dx, dy, left, top, width, height) {
  if (!dx && (x < left || x > left + width) || !dy && (y < top || y > top + height))
    return Infinity;
  const ax = dx ? (left - x) / dx : -Infinity, bx = dx ? (left + width - x) / dx : Infinity;
  const ay = dy ? (top - y) / dy : -Infinity, by = dy ? (top + height - y) / dy : Infinity;
  const enter = Math.max(0, Math.min(ax, bx), Math.min(ay, by));
  return enter <= Math.min(1, Math.max(ax, bx), Math.max(ay, by)) ? enter : Infinity;
}
function land(p, index) {
  p.y = ledges[index].y;
  p.vy = 0;
  p.grounded = true;
  p.platform = index;
  p.altitude = Math.max(p.altitude, ledges[0].y - p.y);
  if (!p.visited.includes(index))
    p.visited.push(index);
  if (index === SUMMIT) {
    p.won = true;
    p.vx = 0;
    p.grapple = null;
    return "summit";
  }
}
function stepClimber(p, direction, dt, reel = 0) {
  if (p.won)
    return;
  const { x: oldX, y: oldY, platforms: previous } = p;
  p.elapsed += dt;
  const current = p.platforms = getLedges(p.elapsed, p.previousPlatforms);
  p.previousPlatforms = previous;
  const carrierDx = p.grounded && p.platform >= 0 ? current[p.platform].x - previous[p.platform].x : 0;
  p.x += carrierDx;
  if (direction)
    p.facing = direction;
  p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
  p.coyote = p.grounded ? 0.1 : Math.max(0, p.coyote - dt);
  if (p.jumpBuffer > 0 && p.coyote > 0) {
    p.vy = -460;
    p.vx += carrierDx / dt;
    p.grounded = false;
    p.platform = -1;
    p.jumpBuffer = p.coyote = 0;
  }
  let event, hook = p.grapple;
  if (hook?.phase === "flying") {
    const flight = Math.min(dt, (HOOK_RANGE - hook.distance) / HOOK_SPEED);
    const dx = hook.vx * flight, dy = hook.vy * flight;
    let first = Infinity, target = -1;
    for (let i = 0;i < previous.length; i++) {
      const ledge = previous[i], relativeDx = dx - (current[i].x - ledge.x) * flight / dt;
      const hit = Math.min(hitRect(hook.hookX, hook.hookY, relativeDx, dy, ledge.x - 5, ledge.y, ledge.width + 10, 10), hitRect(hook.hookX, hook.hookY, relativeDx, dy, ledge.x + 10, ledge.y + 10, ledge.width - 20, 10));
      if (hit < first) {
        first = hit;
        target = i;
      }
    }
    if (target >= 0) {
      hook.platform = target;
      hook.phase = "swinging";
      hook.offsetX = hook.hookX + dx * first - previous[target].x - (current[target].x - previous[target].x) * flight / dt * first;
      hook.offsetY = hook.hookY + dy * first - previous[target].y;
      hook.length = Math.max(25, Math.hypot(current[target].x + hook.offsetX - p.x, current[target].y + hook.offsetY - p.y + HAND_Y) * 0.95);
      p.grounded = false;
      p.platform = -1;
      p.coyote = 0;
      event = "latched";
    } else {
      hook.hookX += dx;
      hook.hookY += dy;
      hook.distance += HOOK_SPEED * flight;
      if (hook.distance >= HOOK_RANGE || hook.hookX < 0 || hook.hookX > WIDTH || hook.hookY < 0) {
        p.grapple = hook = null;
        event = "miss";
      }
    }
  }
  const swinging = hook?.phase === "swinging";
  if (swinging && hook) {
    hook.length = clamp(hook.length + clamp(reel, -1, 1) * 90 * dt, 25, HOOK_RANGE);
    hook.hookX = current[hook.platform].x + hook.offsetX;
    hook.hookY = current[hook.platform].y + hook.offsetY;
    p.vx = clamp(p.vx + direction * 680 * dt, -420, 420);
  } else if (p.grounded || direction)
    p.vx += (direction * 190 - p.vx) * Math.min(1, dt * (p.grounded ? 18 : 8));
  p.vy += (swinging ? 780 : GRAVITY) * dt;
  p.x = clamp(p.x + p.vx * dt, 12, WIDTH - 12);
  p.y += p.vy * dt;
  p.grounded = false;
  p.platform = -1;
  if (swinging && hook) {
    const dx = p.x - hook.hookX, dy = p.y - HAND_Y - hook.hookY, distance = Math.hypot(dx, dy);
    if (distance > hook.length) {
      const nx = dx / distance, ny = dy / distance;
      p.x = hook.hookX + nx * hook.length;
      p.y = hook.hookY + ny * hook.length + HAND_Y;
      const anchorVx = (current[hook.platform].x - previous[hook.platform].x) / dt;
      const outward = (p.vx - anchorVx) * nx + p.vy * ny;
      if (outward > 0) {
        p.vx -= outward * nx;
        p.vy -= outward * ny;
      }
    }
  } else if (p.vy >= 0) {
    let first = Infinity, landing = -1;
    for (let i = 0;i < current.length; i++) {
      const ledge = current[i];
      if (oldY > ledge.y + 0.001 || p.y < ledge.y || p.y <= oldY)
        continue;
      const fraction = Math.max(0, (ledge.y - oldY) / (p.y - oldY));
      const x = oldX + (p.x - oldX) * fraction, left = previous[i].x + (ledge.x - previous[i].x) * fraction;
      if (!fraction && (p.x + 7 <= ledge.x || p.x - 7 >= ledge.x + ledge.width))
        continue;
      if (fraction < first && x + 7 > left && x - 7 < left + ledge.width) {
        first = fraction;
        landing = i;
      }
    }
    if (landing >= 0)
      event = land(p, landing) ?? event;
  }
  if (p.y > HEIGHT + 60) {
    p.x = SPAWN.x;
    p.y = SPAWN.y;
    p.vx = p.vy = p.jumpBuffer = p.altitude = 0;
    p.grapple = null;
    p.grounded = true;
    p.platform = 0;
    p.facing = 1;
    p.visited = [0];
    p.coyote = 0.1;
    event = "fall";
  }
  return event;
}

// .worktrees/pages-studio-notes/bouldergamedev/bouldergamedev-website/public/site/src/game/controls.ts
var bindings = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  Space: "hook",
  KeyS: "release"
};
var help = {
  ready: "← → / A D move · ↑ jump · Space fires 45° forward · Space again to launch.",
  swinging: "← → / A D swing · ↑ retract / ↓ extend cable · Space launch · S release."
};
var touchHelp = {
  ready: "Hold ← → to move · ↑ to jump · A fires a hook 45° forward; tap A again to launch.",
  swinging: "Hold ← → to swing · ↑ pulls cable in / ↓ lets it out · A launches you."
};
var description = `${help.ready} While attached: ${help.swinging} Hooks attach wherever they hit a platform. Reach the summit flag; falls return you to the starting point.`;

// .worktrees/pages-studio-notes/bouldergamedev/bouldergamedev-website/public/site/src/game/render.ts
function sprite(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  return canvas;
}
function climberSprite(stride, airborne = false) {
  return sprite(32, 42, (ctx) => {
    ctx.translate(14, 40);
    const block = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    block(-9, -34, 18, 30, "#071d2b");
    block(-11, -26, 6, 15, "#568551");
    block(-11, -26, 3, 9, "#9ebc70");
    block(-6, -23, 15, 14, "#f25732");
    block(-6, -23, 4, 12, "#ff8d49");
    block(-6 - stride, -10, 6, 8, "#214655");
    block(3 + stride, -10, 6, 8, "#173a49");
    block(-9 - stride, -3, 9, 3, "#f4e5bd");
    block(3 + stride, -3, 9, 3, "#f4e5bd");
    block(-3, -32, 12, 9, "#ffd29a");
    block(6, -30, 3, 3, "#09232f");
    block(-6, -37, 12, 6, "#ffdd67");
    block(-6, -34, 18, 3, "#ffe99a");
    block(6, airborne ? -30 : -21, 6, 9, "#ff8150");
    block(9, airborne ? -33 : -15, 3, 6, "#ffd29a");
    block(-12, -25, 9, 3, "#ffdf71");
  });
}
function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx)
    return;
  const trails = [0.28, 0.56, 0.84].map((age) => ({ age, positions: getLedges(0) }));
  const climbers = [climberSprite(0), climberSprite(-3), climberSprite(3), climberSprite(0, true)];
  const platforms = getLedges(0).map((p, i) => sprite(p.width + 10, 20, (c) => {
    c.fillStyle = "#0a2c3a";
    c.fillRect(0, 0, p.width + 10, 10);
    c.fillRect(15, 10, p.width - 20, 10);
    c.fillStyle = i === 0 || i === REST_PLATFORM ? "#8bbd81" : "#ffd092";
    c.fillRect(5, 0, p.width, 5);
    c.fillStyle = "#ad7848";
    c.fillRect(15, 5, p.width - 20, 5);
  }));
  return {
    resize() {
      canvas.width = Math.max(1, Math.min(WIDTH, Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2))));
      canvas.height = Math.round(canvas.width * HEIGHT / WIDTH);
      ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
      ctx.imageSmoothingEnabled = false;
    },
    draw(p, reducedMotion) {
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      if (!reducedMotion)
        for (const trail of trails) {
          getLedges(Math.max(0, p.elapsed - trail.age), trail.positions);
          ctx.globalAlpha = 0.1 * (1 - trail.age);
          ctx.fillStyle = "#ffd092";
          trail.positions.forEach((ledge, i) => {
            if (i !== 0 && i !== REST_PLATFORM && i !== SUMMIT)
              ctx.fillRect(Math.round(ledge.x), ledge.y, ledge.width, 3);
          });
        }
      ctx.globalAlpha = 1;
      p.platforms.forEach((ledge, i) => {
        ctx.drawImage(platforms[i], Math.round(ledge.x) - 5, ledge.y);
        if (i) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = p.visited.includes(i) ? "#8fd082" : "#fff1af";
          ctx.fillRect(ledge.x + 8, ledge.y - 2, ledge.width - 16, 3);
          ctx.globalAlpha = 1;
        }
      });
      const rest = p.platforms[REST_PLATFORM], summit = p.platforms[SUMMIT];
      for (let i = 0;i < 3; i++) {
        ctx.fillStyle = i % 2 ? "#fff0bc" : "#b1bd8e";
        ctx.fillRect(rest.x + rest.width - 35 + i * 5, rest.y - 5 - i * 5, 25 - i * 10, 5);
      }
      ctx.fillStyle = "#fff0c9";
      ctx.fillRect(summit.x + summit.width - 25, summit.y - 45, 3, 45);
      ctx.fillStyle = "#ff5835";
      ctx.fillRect(summit.x + summit.width - 22, summit.y - 45 + (reducedMotion ? 0 : Math.round(Math.sin(p.elapsed * 3)) * 5), 25, 15);
      const hook = p.grapple;
      if (hook) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - HAND_Y);
        ctx.lineTo(hook.hookX, hook.hookY);
        ctx.strokeStyle = "#082535";
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = "#e9bd78";
        ctx.lineWidth = 2;
        ctx.stroke();
        if (hook.phase === "swinging") {
          ctx.strokeStyle = "#092535";
          ctx.lineWidth = 7;
          ctx.strokeRect(hook.hookX - 7, hook.hookY - 7, 14, 14);
          ctx.strokeStyle = "#fff0a5";
          ctx.lineWidth = 3;
          ctx.strokeRect(hook.hookX - 7, hook.hookY - 7, 14, 14);
        }
        ctx.fillStyle = "#fff0bc";
        ctx.fillRect(hook.hookX - 5, hook.hookY - 5, 10, 4);
        ctx.fillRect(hook.hookX - 5, hook.hookY - 5, 4, 10);
        ctx.fillRect(hook.hookX + 2, hook.hookY - 5, 4, 10);
      } else if (!p.won) {
        ctx.fillStyle = "#fff0a599";
        for (let i = 2;i <= 5; i++)
          ctx.fillRect(p.x + p.facing * i * 8 - 1, p.y - HAND_Y - i * 8 - 1, 3, 3);
      }
      const frame = !p.grounded ? 3 : Math.abs(p.vx) > 15 ? Math.sin(p.elapsed * 15) > 0 ? 2 : 1 : 0;
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      ctx.scale(p.facing, 1);
      ctx.drawImage(climbers[frame], -14, -40);
      ctx.restore();
    }
  };
}

// .worktrees/pages-studio-notes/bouldergamedev/bouldergamedev-website/public/site/src/game/game.ts
var messages = {
  fired: "Hook fired 45 degrees forward.",
  launched: "Launched with your swing momentum. Your hook is ready again.",
  summit: "Great climb! Play again?",
  fall: "Back at the starting point. Your hook is ready.",
  latched: `Hook attached. ${help.swinging}`,
  miss: "Hook missed. Reposition or jump, then fire again."
};
function initGame(root) {
  const canvas = root.querySelector("canvas"), renderer = createRenderer(canvas);
  if (!renderer)
    return;
  const instructions = root.querySelector("#game-instructions"), status = root.querySelector('[role="status"]');
  const summit = root.querySelector(".summit-message"), replay = summit.querySelector("button");
  const motion = matchMedia("(prefers-reduced-motion: reduce)"), keys = new Set;
  const touchLayout = matchMedia("(max-width: 720px), (pointer: coarse)");
  const buttons = root.querySelectorAll("[data-action]");
  const pointers = new Map;
  const codes = Object.entries(bindings), held = (action) => codes.some(([code, name]) => name === action && keys.has(code)) || [...pointers.values()].some((input) => input.action === action);
  let player = createClimber(), visible = false, frame = 0, last = 0, elapsed = 0, painted = 0;
  const clearInput = () => {
    keys.clear();
    pointers.clear();
    buttons.forEach((button) => button.classList.remove("is-held"));
    player.jumpBuffer = 0;
  };
  function updateUI(event) {
    const hints = touchLayout.matches ? touchHelp : help;
    const text = player.grapple?.phase === "swinging" ? hints.swinging : hints.ready;
    if (instructions.textContent !== text)
      instructions.textContent = text;
    if (event)
      status.textContent = event === "latched" ? `Hook attached. ${hints.swinging}` : messages[event];
    if (event === "summit") {
      summit.hidden = false;
      clearInput();
      replay.focus({ preventScroll: true });
    }
  }
  function tick(now) {
    frame = 0;
    elapsed += last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    while (elapsed >= STEP && !player.won) {
      const event = stepClimber(player, Number(held("right")) - Number(held("left")), STEP, Number(held("down")) - Number(held("up")));
      if (event)
        updateUI(event);
      elapsed -= STEP;
    }
    if (player.won || now - painted >= 1000 / 60) {
      renderer.draw(player, motion.matches);
      painted = now - (now - painted) % (1000 / 60);
    }
    if (!player.won)
      frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    frame = last = elapsed = 0;
    clearInput();
    if (visible && !document.hidden && !player.won)
      frame = requestAnimationFrame(tick);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  const resize = new ResizeObserver(() => {
    renderer.resize();
    renderer.draw(player, motion.matches);
  });
  resize.observe(canvas);
  function activate(action) {
    if (action === "up" && player.grapple?.phase !== "swinging")
      jump(player);
    if (action === "hook") {
      if (held("left") !== held("right"))
        player.facing = held("left") ? -1 : 1;
      updateUI(useGrapple(player));
    }
    if (action === "release" && player.grapple) {
      releaseGrapple(player);
      updateUI();
      status.textContent = "Hook released.";
    }
  }
  buttons.forEach((button) => {
    const action = button.dataset.action;
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !visible || player.won)
        return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      button.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { action, button });
      button.classList.add("is-held");
      activate(action);
    });
    const release = (event) => {
      pointers.delete(event.pointerId);
      if (![...pointers.values()].some((input) => input.button === button))
        button.classList.remove("is-held");
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    button.addEventListener("click", (event) => {
      if (event.detail === 0 && visible && !player.won)
        activate(action);
    });
  });
  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey)
      return;
    if (![canvas, document.body, document.documentElement].includes(event.target) || !visible || player.won)
      return;
    const action = bindings[event.code];
    if (!action)
      return;
    event.preventDefault();
    keys.add(event.code);
    if (!event.repeat)
      activate(action);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", clearInput);
  canvas.addEventListener("blur", clearInput);
  canvas.addEventListener("pointerdown", () => canvas.focus({ preventScroll: true }));
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", () => renderer.draw(player, motion.matches));
  touchLayout.addEventListener("change", () => {
    clearInput();
    updateUI();
  });
  replay.addEventListener("click", () => {
    player = createClimber();
    summit.hidden = true;
    updateUI();
    status.textContent = "Climb restarted.";
    canvas.focus({ preventScroll: true });
    sync();
  });
  updateUI();
  renderer.resize();
  renderer.draw(player, motion.matches);
}

// .worktrees/pages-studio-notes/bouldergamedev/bouldergamedev-website/public/pages/climb.ts
var climb = document.querySelector(".mountain-experience");
if (climb) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting)
      return;
    observer.disconnect();
    const controls = climb.querySelector(".game-controls");
    initGame(climb);
    if (controls)
      controls.hidden = false;
  });
  observer.observe(climb);
}
