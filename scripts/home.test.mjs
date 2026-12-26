import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { gallerySpans } from './home.mjs';

test('gallery preserves the approved order of wide, paired and three-up rows', () => {
  assert.deepEqual(gallerySpans(12), [7, 5, 4, 4, 4, 6, 6, 4, 4, 4, 7, 5]);
  assert.deepEqual(gallerySpans(3, 'general'), [4, 4, 4]);
  assert.deepEqual(gallerySpans(9, 'minecraft'), [6, 6, 4, 4, 4, 7, 5, 6, 6]);
});

test('every row uses exactly twelve columns as the collection grows', () => {
  for (const category of ['all', 'general', 'minecraft']) {
    for (let count = 0; count <= 60; count++) {
      const widths = gallerySpans(count, category);
      assert.equal(widths.length, count);
      let used = 0;
      for (const width of widths) {
        assert(width > 0 && used + width <= 12);
        used = (used + width) % 12;
      }
      assert.equal(used, 0);
    }
  }
});

const source = await readFile(new URL('../js/spring.js', import.meta.url), 'utf8');

// A deterministic frame clock tests the production integrator without a DOM.
function clock() {
  let now = 0;
  let id = 0;
  let onChange;
  const frames = new Map();
  const media = {
    matches: false,
    addEventListener(event, listener) {
      assert.equal(event, 'change');
      onChange = listener;
    }
  };
  const context = {
    performance: { now: () => now },
    matchMedia: () => media,
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(frame) { frames.delete(frame); }
  };
  runInNewContext(source, context);
  return {
    ...context.siteMotion,
    get scheduled() { return frames.size; },
    step(ms) {
      now += ms;
      const batch = [...frames.values()];
      frames.clear();
      for (const fn of batch) fn(now);
    },
    reduce() { media.matches = true; onChange(); }
  };
}

test('critical damping follows the analytical solution independently of frame rate', () => {
  for (const frames of [1, 4, 8, 16]) {
    const time = clock();
    let value = 0;
    const spring = time.create({ x: 0 }, ({ x }) => {
      assert(x >= value && x <= 1);
      value = x;
    }, { response: .32 });
    spring.to({ x: 1 });
    for (let i = 0; i < frames; ++i) time.step(160 / frames);
    const expected = 1 - (1 + Math.PI) * Math.exp(-Math.PI);
    assert(Math.abs(value - expected) < 1e-9);
    time.step(2000);
    assert.equal(value, 1);
    assert.equal(time.scheduled, 0);
  }
});

test('retargeting preserves velocity and only the latest destination settles', () => {
  const time = clock();
  let value;
  const settled = [];
  const spring = time.create({ x: 0 }, ({ x }) => { value = x; }, {
    rest: ({ x }) => settled.push(x)
  });
  spring.to({ x: 100 });
  time.step(52);
  const before = value;
  spring.to({ x: -20 });
  assert.equal(value, before);
  time.step(.1);
  assert(value > before, 'Position and velocity should be continuous at the reversal');
  time.step(19);
  spring.to({ x: 12 }, { from: { x: 17 } });
  assert.equal(value, 17);
  time.step(1500);
  assert.deepEqual(settled, [12]);
  assert.equal(time.scheduled, 0);
});

test('drag scrubbing cancels pending frames and resumes from release velocity', () => {
  const time = clock();
  let value;
  const spring = time.create({ open: 0 }, ({ open }) => { value = open; });
  spring.to({ open: 1 });
  time.step(130);
  spring.jump({ open: .6 });
  assert.equal(time.scheduled, 0);
  spring.to({ open: 0 }, { speed: { open: -4 } });
  time.step(1);
  assert(value <= .596 && value > .595);
  time.step(1200);
  assert.equal(value, 0);
});

test('one idle-stopping frame loop responds to reduced motion even mid-transition', () => {
  const time = clock();
  const values = [];
  const rest = [];
  for (let i = 0; i < 12; ++i) {
    const spring = time.create({ x: 0 }, ({ x }) => { values[i] = x; }, { rest: () => rest.push(i) });
    spring.to({ x: 10 + i });
  }
  assert.equal(time.scheduled, 1);
  time.step(40);
  time.reduce();
  assert.equal(time.scheduled, 0);
  assert.equal(rest.length, 12);
  assert.deepEqual(values, Array.from({ length: 12 }, (_, i) => i + 10));
  const instant = time.create({ x: 0 }, ({ x }) => { values[0] = x; });
  instant.to({ x: 42 });
  assert.equal(values[0], 42);
  assert.equal(time.scheduled, 0);
});
