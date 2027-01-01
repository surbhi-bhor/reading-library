import {test} from "node:test";
import assert from "node:assert/strict";
import {STEP, comeAbout, jointAt, pawAt} from "../src/components/cat.js";

test("a paw on the ground slides back exactly as far as the cat walks, and lifts only to swing ahead", () => {
  const moved = pawAt(0.5).x - pawAt(0.1).x;
  assert.ok(Math.abs(moved + 0.4 * STEP) < 1e-9);
  assert.equal(pawAt(0.3).y, 0);
  assert.ok(pawAt(0.8).y < 0);
  assert.ok(Math.abs(pawAt(0.9999).x - pawAt(0).x) < 0.01); // no jump between steps
});

test("a leg's joint keeps both bones their length, and a paw out of reach does not break it", () => {
  const knee = jointAt(0, 0, 10, 30, 25, 22, 1);
  assert.ok(Math.abs(Math.hypot(knee.x, knee.y) - 25) < 1e-9);
  assert.ok(Math.abs(Math.hypot(10 - knee.x, 30 - knee.y) - 22) < 1e-9);
  assert.ok(Number.isFinite(jointAt(0, 0, 0, 90, 25, 22, 1).x));
});

test("coming about, the head leads, the tail is last, and all end up the other way", () => {
  assert.deepEqual(comeAbout(0), {head: 1, body: 1, tail: 1});
  assert.deepEqual(comeAbout(1), {head: -1, body: -1, tail: -1});
  const mid = comeAbout(0.45);
  assert.ok(mid.head < mid.body && mid.body < mid.tail);
});
