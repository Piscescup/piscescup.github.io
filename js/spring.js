// Closed-form critically damped springs (ζ = 1). A new target retains the
// current velocity, including when layout changes the coordinate system.
(() => {
  'use strict';
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const running = new Set();
  let frame = 0;

  function tick(time) {
    frame = 0;
    for (const spring of running) spring.advance(time);
    if (running.size && !frame) frame = requestAnimationFrame(tick);
  }

  function create(initial, draw, { response = .32, rest } = {}) {
    const keys = Object.keys(initial);
    const position = { ...initial };
    const velocity = Object.fromEntries(keys.map(key => [key, 0]));
    const omega = 2 * Math.PI / response;
    let target = { ...initial };
    let lastTime = 0;

    function stop() {
      running.delete(api);
      if (!running.size && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    function jump(values) {
      stop();
      for (const k of keys) {
        position[k] = target[k] = values[k];
        velocity[k] = 0;
      }
      draw(position);
    }

    function finish() {
      jump(target);
      rest?.(position);
    }

    function advance(time) {
      const dt = Math.max(0, (time - lastTime) / 1000);
      lastTime = time;
      const decay = Math.exp(-omega * dt);
      let settled = true;
      for (const k of keys) {
        const distance = position[k] - target[k];
        const c = velocity[k] + omega * distance;
        const offset = (distance + c * dt) * decay;
        velocity[k] = (velocity[k] - omega * c * dt) * decay;
        position[k] = target[k] + offset;
        if (Math.abs(offset) > .001 || Math.abs(velocity[k]) > .02) settled = false;
      }
      if (settled) finish();
      else draw(position);
    }

    function to(values, { from, speed } = {}) {
      target = { ...values };
      if (reduced?.matches) return finish();
      if (speed) Object.assign(velocity, speed);
      if (from) {
        Object.assign(position, from);
        draw(position);
      }
      lastTime = performance.now();
      running.add(api);
      if (!frame) frame = requestAnimationFrame(tick);
    }

    const api = { advance, finish, jump, to };
    return api;
  }

  reduced?.addEventListener('change', () => {
    if (reduced.matches) for (const animation of running) animation.finish();
  });
  globalThis.siteMotion = Object.freeze({ create, get reduced() { return !!reduced?.matches; } });
})();
