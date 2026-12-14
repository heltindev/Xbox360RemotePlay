"use strict";
/* Pure, testable client logic for Xbox360RemotePlay (Agent 02 / web client).
   No DOM access here: app.js wires this to the browser, and
   TESTS/WEB/logic.test.js exercises the same code under Node. */
(function (root) {
  const BUTTON_BITS = {
    dpadUp: 1, dpadDown: 2, dpadLeft: 4, dpadRight: 8,
    start: 16, back: 32, leftStick: 64, rightStick: 128,
    lb: 256, rb: 512, a: 4096, b: 8192, x: 16384, y: 32768
  };
  const ACTIONS = Object.keys(BUTTON_BITS);
  const DEFAULT_KEYS = {
    dpadUp: "ArrowUp", dpadDown: "ArrowDown", dpadLeft: "ArrowLeft",
    dpadRight: "ArrowRight", start: "Enter", back: "Backspace",
    leftStick: "KeyF", rightStick: "KeyG", lb: "KeyQ", rb: "KeyW",
    a: "KeyZ", b: "KeyX", x: "KeyA", y: "KeyS",
    lt: "Digit1", rt: "Digit2"
  };
  const NEUTRAL = Object.freeze({ buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 });

  function clamp(value, lo, hi) {
    value = Number(value);
    if (!Number.isFinite(value)) return lo;
    return Math.max(lo, Math.min(hi, value));
  }

  /* Radial-friendly per-axis deadzone with sensitivity, output -32767..32767.
     Xbox Y axes are positive up, browser axes are positive down, so callers
     pass invert=true for stick Y. */
  function axisToInt16(value, deadzone, sensitivity, invert) {
    let v = clamp(value, -1, 1);
    const dz = clamp(deadzone, 0, 0.9);
    if (Math.abs(v) <= dz) return 0;
    v = (Math.abs(v) - dz) / (1 - dz) * Math.sign(v);
    v = clamp(v * clamp(sensitivity, 0.1, 3), -1, 1);
    if (invert) v = -v;
    return Math.round(v * 32767);
  }

  /* Standard-mapping gamepad (Xbox 360/One/Series, DualShock 4, DualSense
     and most USB/Bluetooth pads expose this layout in modern browsers). */
  const GAMEPAD_BUTTONS = ["a", "b", "x", "y", "lb", "rb", null, null,
    "back", "start", "leftStick", "rightStick",
    "dpadUp", "dpadDown", "dpadLeft", "dpadRight"];
  function gamepadState(pad, options) {
    const opts = options || {};
    if (!pad || !Array.isArray(pad.buttons) || !Array.isArray(pad.axes)) {
      return { ...NEUTRAL };
    }
    let buttons = 0;
    GAMEPAD_BUTTONS.forEach((action, i) => {
      if (action && pad.buttons[i] && pad.buttons[i].pressed) {
        buttons |= BUTTON_BITS[action];
      }
    });
    const trigger = (i) => Math.round(clamp(pad.buttons[i] ? pad.buttons[i].value : 0, 0, 1) * 255);
    return {
      buttons,
      lt: trigger(6), rt: trigger(7),
      lx: axisToInt16(pad.axes[0] || 0, opts.deadzone, opts.sensitivity, false),
      ly: axisToInt16(pad.axes[1] || 0, opts.deadzone, opts.sensitivity, true),
      rx: axisToInt16(pad.axes[2] || 0, opts.deadzone, opts.sensitivity, false),
      ry: axisToInt16(pad.axes[3] || 0, opts.deadzone, opts.sensitivity, true)
    };
  }

  function mergeStates(a, b) {
    return {
      buttons: (a.buttons | b.buttons) & 0xffff,
      lt: Math.max(a.lt, b.lt), rt: Math.max(a.rt, b.rt),
      lx: Math.abs(a.lx) >= Math.abs(b.lx) ? a.lx : b.lx,
      ly: Math.abs(a.ly) >= Math.abs(b.ly) ? a.ly : b.ly,
      rx: Math.abs(a.rx) >= Math.abs(b.rx) ? a.rx : b.rx,
      ry: Math.abs(a.ry) >= Math.abs(b.ry) ? a.ry : b.ry
    };
  }

  function keyboardState(pressedCodes, keyMap) {
    let buttons = 0, lt = 0, rt = 0;
    for (const action of ACTIONS) {
      if (pressedCodes.has(keyMap[action])) buttons |= BUTTON_BITS[action];
    }
    if (pressedCodes.has(keyMap.lt)) lt = 255;
    if (pressedCodes.has(keyMap.rt)) rt = 255;
    return { buttons, lt, rt, lx: 0, ly: 0, rx: 0, ry: 0 };
  }

  const DEFAULT_SETTINGS = Object.freeze({
    language: "en", gatewayUrl: "", height: 240, fps: 15, quality: 65,
    volume: 0.8, muted: false, deadzone: 0.12, sensitivity: 1,
    lowLatency: true, touchVisible: true, touchOpacity: 0.55,
    touchScale: 1, keys: { ...DEFAULT_KEYS }
  });

  function sanitizeSettings(input) {
    const s = (input && typeof input === "object") ? input : {};
    const keys = { ...DEFAULT_KEYS };
    if (s.keys && typeof s.keys === "object") {
      for (const action of Object.keys(DEFAULT_KEYS)) {
        if (typeof s.keys[action] === "string" && s.keys[action].length <= 32) {
          keys[action] = s.keys[action];
        }
      }
    }
    const pick = (value, allowed, fallback) => allowed.includes(value) ? value : fallback;
    return {
      language: pick(s.language, ["en", "pt"], "en"),
      gatewayUrl: typeof s.gatewayUrl === "string" ? s.gatewayUrl.slice(0, 200) : "",
      height: pick(Number(s.height), [240, 360, 480, 720], 240),
      fps: Math.round(clamp(s.fps, 1, 30)) || 15,
      quality: Math.round(clamp(s.quality, 30, 90)) || 65,
      volume: clamp(s.volume === undefined ? 0.8 : s.volume, 0, 1),
      muted: s.muted === true,
      deadzone: clamp(s.deadzone === undefined ? 0.12 : s.deadzone, 0, 0.5),
      sensitivity: clamp(s.sensitivity === undefined ? 1 : s.sensitivity, 0.1, 3) || 1,
      lowLatency: s.lowLatency !== false,
      touchVisible: s.touchVisible !== false,
      touchOpacity: clamp(s.touchOpacity === undefined ? 0.55 : s.touchOpacity, 0.1, 1),
      touchScale: clamp(s.touchScale === undefined ? 1 : s.touchScale, 0.6, 1.6) || 1,
      keys
    };
  }

  const I18N = {
    en: {
      tagline: "Play your Xbox 360 in the browser", experimental: "EXPERIMENTAL · PC GATEWAY",
      connectTitle: "Connect to your console", token: "Session token",
      tokenHint: "Shown in the gateway terminal. It is kept in memory only.",
      gateway: "Gateway address", gatewayHint: "Empty = this page's origin (recommended).",
      connect: "Connect", disconnect: "Disconnect", disconnected: "Disconnected",
      connected: "Connected", reconnecting: "Reconnecting…", rejected: "Connection or token rejected",
      waiting: "Connect to the gateway to view the console.",
      noFrame: "Gateway reached, waiting for the first frame from the console.",
      fullscreen: "Fullscreen", fit: "Fit", fill: "Fill",
      statsFps: "FPS", capture: "capture", ping: "ping",
      controls: "Controller", inputOn: "Controller enabled (experimental)",
      inputOff: "Input disabled by gateway", gamepadNone: "No gamepad detected. Press any button on it.",
      gamepadFound: "Gamepad", diagnostics: "Input diagnostics",
      settings: "Settings", language: "Language", resolution: "Resolution",
      fpsTarget: "Requested FPS", quality: "JPEG quality", lowLatency: "Low-latency mode",
      deadzone: "Stick deadzone", sensitivity: "Stick sensitivity",
      keyboard: "Keyboard mapping", pressKey: "Press a key…", resetKeys: "Reset keys",
      touch: "Touch controls", touchShow: "Show touch controls",
      touchOpacity: "Touch opacity", touchScale: "Touch size",
      audio: "Audio", volume: "Volume", mute: "Mute",
      audioUnavailable: "Console audio capture is not implemented yet (Agent 01). No audio is simulated.",
      about: "About", aboutText: "Free and open source remote play for Xbox 360 RGH/JTAG. Video and input run through the PC gateway today; the final goal is hosting everything on the console plugin.",
      notice: "Audio and native console hosting are not implemented yet.",
      keysHint: "Click a key binding, then press the new key. Bindings are ignored while typing in fields."
    },
    pt: {
      tagline: "Jogue seu Xbox 360 no navegador", experimental: "EXPERIMENTAL · GATEWAY NO PC",
      connectTitle: "Conectar ao console", token: "Token da sessão",
      tokenHint: "Aparece no terminal do gateway. Fica só na memória.",
      gateway: "Endereço do gateway", gatewayHint: "Vazio = origem desta página (recomendado).",
      connect: "Conectar", disconnect: "Desconectar", disconnected: "Desconectado",
      connected: "Conectado", reconnecting: "Reconectando…", rejected: "Conexão ou token recusado",
      waiting: "Conecte ao gateway para ver o console.",
      noFrame: "Gateway alcançado, aguardando o primeiro quadro do console.",
      fullscreen: "Tela cheia", fit: "Ajustar", fill: "Preencher",
      statsFps: "FPS", capture: "captura", ping: "ping",
      controls: "Controle", inputOn: "Controle habilitado (experimental)",
      inputOff: "Entrada desabilitada pelo gateway", gamepadNone: "Nenhum controle detectado. Aperte qualquer botão nele.",
      gamepadFound: "Controle", diagnostics: "Diagnóstico de entrada",
      settings: "Configurações", language: "Idioma", resolution: "Resolução",
      fpsTarget: "FPS solicitado", quality: "Qualidade JPEG", lowLatency: "Modo de baixa latência",
      deadzone: "Zona morta dos analógicos", sensitivity: "Sensibilidade dos analógicos",
      keyboard: "Mapeamento do teclado", pressKey: "Aperte uma tecla…", resetKeys: "Restaurar teclas",
      touch: "Controles touch", touchShow: "Mostrar controles touch",
      touchOpacity: "Opacidade do touch", touchScale: "Tamanho do touch",
      audio: "Áudio", volume: "Volume", mute: "Mudo",
      audioUnavailable: "A captura de áudio do console ainda não foi implementada (IA 01). Nenhum áudio é simulado.",
      about: "Sobre", aboutText: "Remote play gratuito e open source para Xbox 360 RGH/JTAG. Hoje vídeo e controle passam pelo gateway no PC; a meta final é hospedar tudo no plugin do console.",
      notice: "Áudio e hospedagem nativa no console ainda não implementados.",
      keysHint: "Clique numa tecla e aperte a nova. Os atalhos são ignorados enquanto você digita nos campos."
    }
  };

  const api = {
    BUTTON_BITS, ACTIONS, DEFAULT_KEYS, NEUTRAL, clamp, axisToInt16,
    gamepadState, mergeStates, keyboardState,
    DEFAULT_SETTINGS, sanitizeSettings, I18N
  };
  root.RPLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
