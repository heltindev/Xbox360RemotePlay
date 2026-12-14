"use strict";
/* Xbox360RemotePlay web client (Agent 02).
   Transport today: authenticated JPEG polling + JSON input over HTTP.
   The transport boundary below is where MJPEG/H.264/WebRTC plug in later;
   none of those are claimed as working until the backend offers them. */
const L = window.RPLogic;
const $ = (id) => document.getElementById(id);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Settings (non-sensitive only; token stays in memory) ---------- */
const SETTINGS_KEY = "rp-settings-v1";
let settings = L.sanitizeSettings(loadSettings());
function loadSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); }
  catch { return {}; }
}
function saveSettings() {
  settings = L.sanitizeSettings(settings);
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
}
const t = (key) => L.I18N[settings.language][key] || key;

function applyLanguage() {
  document.documentElement.lang = settings.language === "pt" ? "pt-BR" : "en";
  document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
  $("lang").value = settings.language;
  renderKeymap();
  renderPadmap();
}

/* ---------- Audio module (prepared, honestly unavailable) ----------
   Bounded WebAudio buffer player for when Agent 01 delivers real console
   audio. Until status.audio is true it stays silent and labelled. */
class AudioPlayer {
  constructor() { this.ctx = null; this.gain = null; this.available = false; this.queued = 0; }
  ensure() {
    if (!this.ctx && window.AudioContext) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.connect(this.ctx.destination);
    }
    this.applyVolume();
  }
  applyVolume() {
    if (this.gain) this.gain.gain.value = settings.muted ? 0 : settings.volume;
  }
  /* Accepts real PCM chunks from a future backend; drops instead of
     growing an unbounded buffer (sync strategy: play near-live, max ~250ms). */
  pushPcm(float32, sampleRate) {
    if (!this.available || !this.ctx || this.queued > 0.25) return false;
    const buffer = this.ctx.createBuffer(1, float32.length, sampleRate);
    buffer.copyToChannel(float32, 0);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gain);
    source.onended = () => { this.queued = Math.max(0, this.queued - buffer.duration); };
    this.queued += buffer.duration;
    source.start();
    return true;
  }
}
const audio = new AudioPlayer();

/* ---------- Input sources: keyboard, gamepad, touch ---------- */
const pressed = new Set();
const touchButtons = new Set();
const touchSticks = { lx: 0, ly: 0, rx: 0, ry: 0 };
let touchTriggers = { lt: 0, rt: 0 };
let listeningAction = null;

function isTyping() {
  const el = document.activeElement;
  return el && ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName);
}
addEventListener("keydown", (e) => {
  if (listeningAction) {
    e.preventDefault();
    settings.keys[listeningAction] = e.code;
    listeningAction = null;
    saveSettings(); renderKeymap();
    return;
  }
  if (isTyping()) return;
  if (Object.values(settings.keys).includes(e.code)) e.preventDefault();
  pressed.add(e.code);
});
addEventListener("keyup", (e) => pressed.delete(e.code));

function clearInput() {
  pressed.clear(); touchButtons.clear();
  touchSticks.lx = touchSticks.ly = touchSticks.rx = touchSticks.ry = 0;
  touchTriggers = { lt: 0, rt: 0 };
  document.querySelectorAll("#touch button.active").forEach((b) => b.classList.remove("active"));
}
addEventListener("blur", clearInput);
document.addEventListener("visibilitychange", () => { if (document.hidden) clearInput(); });

function currentGamepad() {
  if (!navigator.getGamepads || document.hidden || !document.hasFocus()) return null;
  return Array.from(navigator.getGamepads()).find((p) => p && p.connected) || null;
}
function inputState() {
  let state = L.keyboardState(pressed, settings.keys);
  let touchState = { ...L.NEUTRAL, ...touchSticks, ...touchTriggers };
  for (const bit of touchButtons) touchState.buttons |= bit;
  state = L.mergeStates(state, touchState);
  const pad = currentGamepad();
  if (pad) state = L.mergeStates(state, L.gamepadState(pad, settings));
  return state;
}

/* ---------- Touch overlay ---------- */
function buildTouch() {
  const root = $("touch");
  root.innerHTML = "";
  const button = (label, bit, cls) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; if (cls) b.className = cls;
    const on = (e) => {
      e.preventDefault(); b.setPointerCapture(e.pointerId);
      touchButtons.add(bit); b.classList.add("active");
      if (navigator.vibrate) navigator.vibrate(8);
    };
    const off = () => { touchButtons.delete(bit); b.classList.remove("active"); };
    b.addEventListener("pointerdown", on);
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, off);
    return b;
  };
  const trigger = (label, side) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    const on = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); touchTriggers[side] = 255; b.classList.add("active"); };
    const off = () => { touchTriggers[side] = 0; b.classList.remove("active"); };
    b.addEventListener("pointerdown", on);
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, off);
    return b;
  };
  const stick = (xKey, yKey) => {
    const el = document.createElement("div");
    el.className = "stick"; el.innerHTML = "<i></i>";
    const knob = el.firstChild;
    let pointer = null;
    const move = (e) => {
      if (e.pointerId !== pointer) return;
      const r = el.getBoundingClientRect();
      let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const mag = Math.hypot(dx, dy);
      if (mag > 1) { dx /= mag; dy /= mag; }
      knob.style.transform = `translate(calc(-50% + ${dx * 55}%), calc(-50% + ${dy * 55}%))`;
      touchSticks[xKey] = L.axisToInt16(dx, settings.deadzone, settings.sensitivity, false);
      touchSticks[yKey] = L.axisToInt16(dy, settings.deadzone, settings.sensitivity, true);
    };
    const end = (e) => {
      if (e.pointerId !== pointer) return;
      pointer = null; touchSticks[xKey] = 0; touchSticks[yKey] = 0;
      knob.style.transform = "translate(-50%,-50%)";
    };
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); pointer = e.pointerId; el.setPointerCapture(pointer); move(e); });
    el.addEventListener("pointermove", move);
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(ev, end);
    return el;
  };
  const B = L.BUTTON_BITS;
  const left = document.createElement("div"); left.className = "cluster left";
  const dpad = document.createElement("div"); dpad.className = "dpad";
  dpad.append(button("↑", B.dpadUp, "up"), button("←", B.dpadLeft, "leftb"),
              button("→", B.dpadRight, "rightb"), button("↓", B.dpadDown, "down"));
  const leftTop = document.createElement("div"); leftTop.className = "row";
  leftTop.append(trigger("LT", "lt"), button("LB", B.lb));
  left.append(leftTop, dpad, stick("lx", "ly"));

  const right = document.createElement("div"); right.className = "cluster right";
  const abxy = document.createElement("div"); abxy.className = "abxy";
  abxy.append(button("Y", B.y, "y"), button("X", B.x, "x"),
              button("B", B.b, "b"), button("A", B.a, "a"));
  const rightTop = document.createElement("div"); rightTop.className = "row";
  rightTop.append(button("RB", B.rb), trigger("RT", "rt"));
  right.append(rightTop, abxy, stick("rx", "ry"));

  const center = document.createElement("div"); center.className = "cluster center";
  center.append(button("BACK", B.back), button("START", B.start));
  root.append(left, right, center);
  applyTouchSettings();
}
function applyTouchSettings() {
  const root = $("touch");
  const coarse = matchMedia("(pointer: coarse)").matches;
  root.classList.toggle("on", settings.touchVisible && (coarse || "ontouchstart" in window));
  root.style.setProperty("--touch-opacity", settings.touchOpacity);
  root.style.setProperty("--touch-scale", settings.touchScale);
  root.style.transform = `translateY(${settings.touchOffset}px)`;
  document.documentElement.style.setProperty("--touch-opacity", settings.touchOpacity);
  document.documentElement.style.setProperty("--touch-scale", settings.touchScale);
}

/* ---------- Keymap UI ---------- */
function renderKeymap() {
  const root = $("keymap");
  root.innerHTML = "";
  for (const action of Object.keys(L.DEFAULT_KEYS)) {
    const b = document.createElement("button");
    b.type = "button";
    if (listeningAction === action) b.classList.add("listening");
    b.innerHTML = `<span>${action}</span><b>${listeningAction === action ? t("pressKey") : settings.keys[action]}</b>`;
    b.onclick = () => { listeningAction = action; renderKeymap(); };
    root.append(b);
  }
}

/* ---------- Gamepad remapping ---------- */
let listeningPadAction = null;
function renderPadmap() {
  const root = $("padmap");
  if (!root) return;
  root.innerHTML = "";
  for (const action of Object.keys(L.DEFAULT_GAMEPAD_MAP)) {
    const b = document.createElement("button");
    b.type = "button";
    if (listeningPadAction === action) b.classList.add("listening");
    b.innerHTML = `<span>${action}</span><b>${listeningPadAction === action ? t("pressButton") : "#" + settings.gamepadMap[action]}</b>`;
    b.onclick = () => { listeningPadAction = action; renderPadmap(); };
    root.append(b);
  }
}
setInterval(() => {
  if (!listeningPadAction) return;
  const pad = currentGamepad();
  if (!pad) return;
  const index = pad.buttons.findIndex((b) => b.pressed);
  if (index >= 0) {
    // Swap with whichever action held that button, so no two actions share one.
    const previous = settings.gamepadMap[listeningPadAction];
    for (const action of Object.keys(settings.gamepadMap)) {
      if (settings.gamepadMap[action] === index) settings.gamepadMap[action] = previous;
    }
    settings.gamepadMap[listeningPadAction] = index;
    listeningPadAction = null;
    saveSettings(); renderPadmap();
  }
}, 50);

/* ---------- Gateway transport ---------- */
let token = "", generation = 0, frameUrl = "", inputEnabled = false, inputBusy = false;
const base = () => settings.gatewayUrl.replace(/\/$/, "");
async function api(path, options = {}) {
  return fetch(base() + path, {
    ...options, cache: "no-store",
    headers: { Authorization: "Bearer " + token, ...(options.headers || {}) }
  });
}
async function sendNeutral(keepalive) {
  if (!token) return;
  try {
    await fetch(base() + "/api/input", {
      method: "POST", keepalive: !!keepalive,
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(L.NEUTRAL)
    });
  } catch {}
}
addEventListener("pagehide", () => { clearInput(); sendNeutral(true); });

setInterval(async () => {
  if (!inputEnabled || !token || inputBusy) return;
  inputBusy = true;
  try {
    await api("/api/input", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(inputState())
    });
  } catch {} finally { inputBusy = false; }
}, 16);

setInterval(() => {
  const pad = currentGamepad();
  $("gamepadstatus").textContent = pad
    ? `${t("gamepadFound")}: ${pad.id} (${pad.mapping || "non-standard"})`
    : t("gamepadNone");
  $("diagnostics").textContent = JSON.stringify(
    { state: inputState(), gamepad: pad ? pad.id : null, audioAvailable: audio.available }, null, 2);
}, 250);

async function pushGatewaySettings() {
  if (!token) return;
  try {
    await api("/api/settings", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ height: settings.height, fps: settings.fps, quality: settings.quality })
    });
  } catch {}
}

async function disconnect() {
  generation++;
  clearInput();
  await sendNeutral(false);
  inputEnabled = false; token = "";
  $("state").textContent = t("disconnected");
  $("state").classList.remove("ok");
  $("inputstatus").textContent = t("inputOff");
  $("screen").hidden = true;
  $("message").hidden = false;
  $("message").textContent = t("waiting");
  if (frameUrl) { URL.revokeObjectURL(frameUrl); frameUrl = ""; }
}

/* MJPEG over fetch so the Authorization header is sent (an <img> cannot).
   Parses multipart parts incrementally; each complete JPEG replaces the
   previous object URL, so no frame queue can build up. */
async function runMjpeg(id) {
  const response = await api("/api/stream.mjpeg");
  if (!response.ok || !response.body) throw new Error(t("rejected"));
  const reader = response.body.getReader();
  let buffer = new Uint8Array(0);
  const append = (chunk) => {
    const next = new Uint8Array(buffer.length + chunk.length);
    next.set(buffer); next.set(chunk, buffer.length); buffer = next;
  };
  while (id === generation) {
    const { value, done } = await reader.read();
    if (done) break;
    append(value);
    for (;;) {
      const text = new TextDecoder("latin1").decode(buffer);
      const headerEnd = text.indexOf("\r\n\r\n");
      if (headerEnd < 0) break;
      const match = /Content-Length: (\d+)/i.exec(text.slice(0, headerEnd));
      if (!match) { buffer = buffer.slice(headerEnd + 4); continue; }
      const length = Number(match[1]);
      const start = headerEnd + 4;
      if (buffer.length < start + length) break;
      const jpeg = buffer.slice(start, start + length);
      buffer = buffer.slice(start + length);
      const url = URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" }));
      const old = frameUrl;
      frameUrl = url;
      $("screen").src = url;
      $("screen").hidden = false;
      $("message").hidden = true;
      if (old) URL.revokeObjectURL(old);
    }
    if (buffer.length > 4 * 1024 * 1024) buffer = new Uint8Array(0);
  }
  try { await reader.cancel(); } catch {}
}

async function connect() {
  await disconnect();
  token = $("token").value.trim();
  settings.gatewayUrl = $("gateway").value.trim();
  saveSettings();
  if (!token) return;
  audio.ensure();
  const id = ++generation;
  let seq = -1, failures = 0;
  await pushGatewaySettings();
  if (settings.transport !== "jpeg-polling") {
    runMjpeg(id).catch(() => { /* status loop reports/reconnects */ });
  }
  while (id === generation) {
    try {
      const started = performance.now();
      const r = await api("/api/status");
      if (!r.ok) throw new Error(t("rejected"));
      const s = await r.json();
      if (id !== generation) break;
      failures = 0;
      inputEnabled = !!s.input;
      audio.available = !!s.audio;
      $("inputstatus").textContent = inputEnabled ? t("inputOn") : t("inputOff");
      $("state").textContent = s.connected ? t("connected") : (s.error || t("noFrame"));
      $("state").classList.toggle("ok", !!s.connected);
      $("fps").textContent = `${s.fps} ${t("statsFps")}`;
      $("size").textContent = s.width ? `${s.width} × ${s.height}` : "—";
      $("latency").textContent = `${s.capture_ms} ms ${t("capture")}`;
      $("ping").textContent = `${Math.round(performance.now() - started)} ms ${t("ping")}`;
      $("bandwidth").textContent = `${s.kbps} kbps`;
      if (!s.connected) {
        $("screen").hidden = true;
        $("message").hidden = false;
        $("message").textContent = t("noFrame");
      } else if (settings.transport === "jpeg-polling" && s.seq !== seq) {
        /* Latest-frame polling: a slow fetch never queues stale frames,
           the next poll simply takes the newest sequence. */
        const f = await api("/api/frame");
        if (f.ok && id === generation) {
          const blob = await f.blob();
          const next = URL.createObjectURL(blob);
          const old = frameUrl;
          frameUrl = next;
          $("screen").src = next;
          $("screen").hidden = false;
          $("message").hidden = true;
          if (old) URL.revokeObjectURL(old);
          seq = s.seq;
        }
      }
    } catch (e) {
      if (id !== generation) break;
      failures++;
      inputEnabled = false;
      $("state").textContent = failures > 2 ? t("reconnecting") : e.message;
      $("state").classList.remove("ok");
      await delay(Math.min(3000, 400 * failures));
    }
    await delay(settings.lowLatency ? 33 : 80);
  }
}

/* ---------- Wire up controls ---------- */
function bindSettings() {
  $("lang").value = settings.language;
  $("gateway").value = settings.gatewayUrl;
  $("height").value = String(settings.height);
  $("fpsTarget").value = settings.fps;
  $("quality").value = settings.quality;
  $("lowLatency").checked = settings.lowLatency;
  $("deadzone").value = settings.deadzone;
  $("sensitivity").value = settings.sensitivity;
  $("touchVisible").checked = settings.touchVisible;
  $("touchOpacity").value = settings.touchOpacity;
  $("touchScale").value = settings.touchScale;
  $("touchOffset").value = settings.touchOffset;
  $("transport").value = settings.transport;
  $("volume").value = settings.volume;
  $("mute").checked = settings.muted;

  $("lang").onchange = () => { settings.language = $("lang").value; saveSettings(); applyLanguage(); };
  const gatewaySetting = (id, key, parse) => {
    $(id).onchange = () => { settings[key] = parse($(id).value); saveSettings(); pushGatewaySettings(); };
  };
  gatewaySetting("height", "height", Number);
  gatewaySetting("fpsTarget", "fps", Number);
  gatewaySetting("quality", "quality", Number);
  $("lowLatency").onchange = () => { settings.lowLatency = $("lowLatency").checked; saveSettings(); };
  $("deadzone").oninput = () => { settings.deadzone = Number($("deadzone").value); saveSettings(); };
  $("sensitivity").oninput = () => { settings.sensitivity = Number($("sensitivity").value); saveSettings(); };
  $("touchVisible").onchange = () => { settings.touchVisible = $("touchVisible").checked; saveSettings(); applyTouchSettings(); };
  $("touchOpacity").oninput = () => { settings.touchOpacity = Number($("touchOpacity").value); saveSettings(); applyTouchSettings(); };
  $("touchScale").oninput = () => { settings.touchScale = Number($("touchScale").value); saveSettings(); applyTouchSettings(); };
  $("volume").oninput = () => { settings.volume = Number($("volume").value); saveSettings(); audio.ensure(); };
  $("mute").onchange = () => { settings.muted = $("mute").checked; saveSettings(); audio.applyVolume(); };
  $("resetKeys").onclick = () => { settings.keys = { ...L.DEFAULT_KEYS }; saveSettings(); renderKeymap(); };
  $("resetGamepad").onclick = () => { settings.gamepadMap = { ...L.DEFAULT_GAMEPAD_MAP }; saveSettings(); renderPadmap(); };
  $("touchOffset").oninput = () => { settings.touchOffset = Number($("touchOffset").value); saveSettings(); applyTouchSettings(); };
  $("transport").onchange = () => { settings.transport = $("transport").value; saveSettings(); };
  $("connect").onclick = connect;
  $("disconnect").onclick = disconnect;
  $("fullscreen").onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : $("player").requestFullscreen?.();
  $("fit").onclick = () => {
    const fill = $("screen").classList.toggle("fill");
    $("fit").textContent = fill ? t("fill") : t("fit");
  };
  addEventListener("gamepadconnected", () => { if (navigator.vibrate) navigator.vibrate(20); });
}

bindSettings();
buildTouch();
applyLanguage();
$("state").textContent = t("disconnected");
$("inputstatus").textContent = t("inputOff");
