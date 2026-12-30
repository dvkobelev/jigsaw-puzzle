import assert from "node:assert/strict";
import { test } from "node:test";
import { bevel } from "./bevel.ts";
import { rotatePoint } from "../board/pose.ts";

globalThis.Path2D = class {
  rect() {}
};

test("bevel keeps every highlight and shade pass in the same world direction", () => {
  function offsets(angle, geometry = 4) {
    const translations = [];
    const ctx = {
      translate(x, y) {
        translations.push({
          x,
          y,
          color: this.fillStyle,
          alpha: this.globalAlpha,
        });
      },
      save() {},
      restore() {},
      fill() {},
    };
    bevel(
      ctx,
      new Path2D(),
      100,
      30,
      geometry,
      160,
      160,
      "source-atop",
      1,
      angle,
    );
    return translations;
  }
  for (const geometry of [1, 4]) {
    const reference = offsets(0, geometry);
    assert.ok(reference[0].x > 0 && reference[0].y > 0);
    for (const angle of [
      Math.PI / 8,
      Math.PI / 2,
      Math.PI,
      Math.PI * 1.5,
      6.123,
    ]) {
      const converted = offsets(angle, geometry);
      assert.equal(converted.length, reference.length);
      converted.forEach((offset, index) => {
        const world = rotatePoint(offset.x, offset.y, angle);
        assert.ok(Math.abs(world.x - reference[index].x) < 1e-10);
        assert.ok(Math.abs(world.y - reference[index].y) < 1e-10);
        assert.equal(offset.color, reference[index].color);
        assert.equal(offset.alpha, reference[index].alpha);
      });
    }
  }
});
