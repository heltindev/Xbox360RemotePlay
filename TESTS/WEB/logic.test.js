"use strict";
/* Host-only tests with explicitly synthetic input data.
   Run: node --test TESTS/WEB/logic.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../../WEB/logic.js");

test("deadzone, sensitivity and Y inversion", () => {
  assert.equal(L.axisToInt16(0.05, 0.12, 1, false), 0);
  assert.equal(L.axisToInt16(1, 0.12, 1, false), 32767);
  assert.equal(L.axisToInt16(1, 0.12, 1, true), -32767);
  assert.ok(L.axisToInt16(0.5, 0.12, 2, false) > L.axisToInt16(0.5, 0.12, 1, false));
});

test("standard gamepad mapping (synthetic pad)", () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  buttons[0].pressed = true;            // A
  buttons[9].pressed = true;            // Start
  buttons[6].value = 0.5;               // LT
  buttons[7].value = 1;                 // RT
  const pad = { buttons, axes: [1, -1, 0, 0] };
  const s = L.gamepadState(pad, { deadzone: 0.12, sensitivity: 1 });
  assert.equal(s.buttons, L.BUTTON_BITS.a | L.BUTTON_BITS.start);
  assert.equal(s.lt, 128);
  assert.equal(s.rt, 255);
  assert.equal(s.lx, 32767);
  assert.equal(s.ly, 32767); // browser up (-1) becomes Xbox up (+)
});

test("keyboard mapping and triggers", () => {
  const s = L.keyboardState(new Set(["KeyZ", "ArrowUp", "Digit2"]), L.DEFAULT_KEYS);
  assert.equal(s.buttons, L.BUTTON_BITS.a | L.BUTTON_BITS.dpadUp);
  assert.equal(s.rt, 255);
  assert.equal(s.lt, 0);
});

test("merging input sources keeps strongest axis", () => {
  const merged = L.mergeStates(
    { buttons: 4096, lt: 10, rt: 0, lx: 100, ly: 0, rx: 0, ry: 0 },
    { buttons: 8192, lt: 0, rt: 200, lx: -5000, ly: 0, rx: 0, ry: 0 });
  assert.equal(merged.buttons, 4096 | 8192);
  assert.equal(merged.lx, -5000);
  assert.equal(merged.rt, 200);
});

test("settings sanitization rejects junk and keeps defaults", () => {
  const s = L.sanitizeSettings({ language: "fr", height: 999, fps: 999, volume: 5, keys: { a: "KeyP", bogus: "KeyQ" } });
  assert.equal(s.language, "en");
  assert.equal(s.height, 240);
  assert.equal(s.fps, 30);
  assert.equal(s.volume, 1);
  assert.equal(s.keys.a, "KeyP");
  assert.equal(s.keys.b, L.DEFAULT_KEYS.b);
});

test("English and Portuguese strings have identical keys", () => {
  assert.deepEqual(Object.keys(L.I18N.en).sort(), Object.keys(L.I18N.pt).sort());
  for (const lang of ["en", "pt"]) {
    for (const value of Object.values(L.I18N[lang])) assert.ok(value.length > 0);
  }
});

test("gamepad remapping moves actions to other buttons", () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  buttons[2].pressed = true; // physically X, remapped to A below
  buttons[5].value = 1;      // physically RB, remapped to RT below
  const pad = { buttons, axes: [0, 0, 0, 0] };
  const map = { ...L.DEFAULT_GAMEPAD_MAP, a: 2, x: 0, rt: 5, rb: 7 };
  const s = L.gamepadState(pad, { deadzone: 0.12, sensitivity: 1, gamepadMap: map });
  assert.equal(s.buttons, L.BUTTON_BITS.a);
  assert.equal(s.rt, 255);
  const clean = L.sanitizeSettings({ transport: "webrtc", touchOffset: 999, gamepadMap: { a: 99, b: 3 } });
  assert.equal(clean.transport, "auto");
  assert.equal(clean.touchOffset, 80);
  assert.equal(clean.gamepadMap.a, L.DEFAULT_GAMEPAD_MAP.a);
  assert.equal(clean.gamepadMap.b, 3);
});
