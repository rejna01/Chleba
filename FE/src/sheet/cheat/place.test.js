import { test } from "node:test";
import assert from "node:assert/strict";
import { fit, readPlace, startPlace } from "./place.js";

const screen = { w: 1000, h: 700 };

test("a window always fits the screen", () => {
  assert.deepEqual(fit({ x: 100, y: 50, w: 360, h: 500 }, screen), { x: 100, y: 50, w: 360, h: 500 });
  assert.deepEqual(fit({ x: 2400, y: 1300, w: 360, h: 500 }, screen), { x: 640, y: 200, w: 360, h: 500 });
  assert.deepEqual(fit({ x: -90, y: -50, w: 10, h: 10 }, screen), { x: 0, y: 0, w: 280, h: 200 });
  assert.deepEqual(fit({ x: 0, y: 0, w: 3000, h: 3000 }, screen), { x: 0, y: 0, w: 1000, h: 700 });
});

test("the stored place, or the default", () => {
  const place = { x: 1, y: 2, w: 300, h: 400 };
  assert.deepEqual(readPlace(JSON.stringify(place)), place);
  for (const bad of [null, "", "{", "5", '{"x":1}', '{"x":"1","y":2,"w":3,"h":4}', '{"x":null,"y":2,"w":3,"h":4}']) assert.equal(readPlace(bad), null);
  const start = startPlace(screen);
  assert.deepEqual(fit(start, screen), start);
});
