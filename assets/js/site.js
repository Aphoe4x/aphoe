(() => {
  "use strict";

  const root = document.documentElement;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Hero eye: adenekan-style typed bubble and cursor-tracking eyes */

  const heroEye = document.querySelector("[data-hero-eye]");
  if (heroEye) {
    const tip = heroEye.querySelector("[data-hero-eye-tip]");
    const tipText = heroEye.querySelector("[data-hero-eye-text]");
    const eyeGroups = Array.from(heroEye.querySelectorAll("[data-hero-eye-g]"));
    const eyeRects = eyeGroups.map((g) => g.querySelector(".hero-eye-rect"));
    const tipLines = [
      "Hey, I see you.",
      "Boop.",
      "That tickles.",
      "Hi there!",
      "Stop poking me.",
      "I'm watching you.",
      "Again? Okay.",
      "You found me.",
    ];
    const tipTints = ["#3b5bff", "#179c52", "#e0307f"];
    let tipRun = 0;
    let tipLast = -1;
    const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

    if (tip && tipText) {
      heroEye.addEventListener("click", async () => {
        const run = ++tipRun;
        let lineIndex = Math.floor(Math.random() * tipLines.length);
        if (tipLines.length > 1 && lineIndex === tipLast) {
          lineIndex = (lineIndex + 1) % tipLines.length;
        }
        tipLast = lineIndex;
        const line = tipLines[lineIndex];
        tip.style.setProperty("--tint", tipTints[Math.floor(Math.random() * tipTints.length)]);
        tipText.textContent = "";
        tip.classList.add("is-visible", "is-typing");
        for (let i = 1; i <= line.length; i++) {
          await wait(38 + Math.random() * 30);
          if (run !== tipRun) return;
          tipText.textContent = line.slice(0, i);
        }
        tip.classList.remove("is-typing");
        await wait(1500);
        if (run !== tipRun) return;
        tip.classList.remove("is-visible");
      });
    }

    if (!prefersReduced && eyeGroups.length === 2 && eyeRects.every(Boolean)) {
      const EYE_P = 0.1976;
      const EYE = { w: 11.7, h: 19.5, r: 5.85 };
      const base = [-EYE_P, EYE_P];
      const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
      const target = { x: 0, y: 0 };
      const pos = { x: 0, y: 0 };
      let nextBlink = performance.now() + 2200;
      let blinkStart = -1e9;

      const setPointer = (event) => {
        const rect = heroEye.getBoundingClientRect();
        const dx = event.clientX - (rect.left + rect.width / 2);
        const dy = event.clientY - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const reach = Math.max(60, 0.28 * Math.min(window.innerWidth, window.innerHeight));
        const strength = Math.min(0.85, Math.tanh(dist / reach) * 0.6);
        target.x = (dx / dist) * strength;
        target.y = (dy / dist) * strength;
      };

      window.addEventListener("pointermove", setPointer, { passive: true });
      document.documentElement.addEventListener("pointerleave", () => {
        target.x = 0;
        target.y = 0;
      });

      const drawEyes = (now) => {
        const yaw = Math.asin(clamp(pos.x, -0.92, 0.92));
        const pitch = -Math.asin(clamp(pos.y, -0.92, 0.92));
        const roll = 64 * pos.x * pos.y;
        if (now > nextBlink) {
          blinkStart = now;
          nextBlink = now + 2600 + Math.random() * 3200;
        }
        let blink = 1;
        if (now - blinkStart < 160) {
          blink = 1 - 0.9 * Math.sin(((now - blinkStart) / 160) * Math.PI);
        }
        for (let i = 0; i < 2; i++) {
          const e = base[i];
          const n = Math.sqrt(1 - e * e);
          const a = e * Math.cos(yaw) + n * Math.sin(yaw);
          const s = -e * Math.sin(yaw) + n * Math.cos(yaw);
          const cx = a;
          const cy = -s * Math.sin(pitch);
          const cz = s * Math.cos(pitch);
          const depth = clamp(cz, 0, 1);
          const d = 0.45 + 0.55 * depth;
          const scaleW = d * (0.7 + 0.3 * depth);
          const w = EYE.w * scaleW;
          const h = Math.max(0.6, EYE.h * d * blink);
          const rect = eyeRects[i];
          rect.setAttribute("x", (-w / 2).toFixed(2));
          rect.setAttribute("y", (-h / 2).toFixed(2));
          rect.setAttribute("width", w.toFixed(2));
          rect.setAttribute("height", h.toFixed(2));
          rect.setAttribute("rx", Math.min(EYE.r, w / 2, h / 2).toFixed(2));
          eyeGroups[i].setAttribute(
            "transform",
            `translate(${(50 + 50 * cx).toFixed(2)} ${(50 + 50 * cy).toFixed(2)}) rotate(${roll.toFixed(2)})`
          );
          eyeGroups[i].style.opacity = cz < 0.05 ? "0" : "1";
        }
      };

      const eyeLoop = (now) => {
        pos.x += (target.x - pos.x) * 0.14;
        pos.y += (target.y - pos.y) * 0.14;
        drawEyes(now);
        window.requestAnimationFrame(eyeLoop);
      };
      window.requestAnimationFrame(eyeLoop);
    }
  }

  /* Inline monitor: clicking outside collapses it back to small */

  function closeHeroInline(except) {
    document.querySelectorAll(".hero-inline.is-open").forEach((inline) => {
      if (inline !== except) inline.classList.remove("is-open");
    });
  }

  document.addEventListener("pointerdown", (event) => {
    const inline = event.target instanceof Element ? event.target.closest(".hero-inline") : null;
    closeHeroInline(inline);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeHeroInline(null);
  });

  /* Sound */

  const soundButtons = Array.from(document.querySelectorAll("[data-sound-toggle]"));
  let soundOn = true;
  try {
    soundOn = localStorage.getItem("aphoe-sound") !== "off";
  } catch (_) {}

  let audioCtx = null;
  let audioMaster = null;
  let noiseBuffer = null;
  let audioPrimed = false;

  function primeAudio(ctx) {
    if (!ctx || audioPrimed) return;
    audioPrimed = true;
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch (_) {}
  }

  function resumeAudio(ctx) {
    if (!ctx) return;
    if (ctx.state === "running") {
      primeAudio(ctx);
      return;
    }
    if (ctx.state === "suspended") {
      try {
        const resumed = ctx.resume();
        if (resumed && typeof resumed.then === "function") {
          resumed
            .then(() => {
              primeAudio(ctx);
            })
            .catch(() => {});
        }
      } catch (_) {}
    }
  }

  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        audioCtx = new AC();
        audioMaster = audioCtx.createGain();
        audioMaster.gain.value = 0.65;
        const compressor = audioCtx.createDynamicsCompressor();
        compressor.threshold.value = -8;
        compressor.knee.value = 6;
        compressor.ratio.value = 12;
        audioMaster.connect(compressor);
        compressor.connect(audioCtx.destination);
      } catch (_) {
        audioCtx = null;
        audioMaster = null;
        return null;
      }
    }
    resumeAudio(audioCtx);
    return audioCtx;
  }

  function unlockAudio() {
    if (!soundOn) return null;
    return ensureAudio();
  }

  function getNoise(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
    const frameCount = Math.floor(ctx.sampleRate * 1);
    noiseBuffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < frameCount; i += 1) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function playBar(ctx, layer, strength, at) {
    const partials = layer.partials || [1, 2];
    const start = ctx.currentTime + at;
    partials.forEach((mult, index) => {
      const duration = layer.ms / 1000 / (1 + 1.5 * index);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = layer.wave || "sine";
      osc.frequency.setValueAtTime(layer.hz * mult * 1.03, start);
      osc.frequency.exponentialRampToValueAtTime(layer.hz * mult, start + 0.04);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, (layer.gain * strength) / (1 + 2.2 * index)),
        start + 0.006
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(audioMaster);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    });
  }

  function playTone(ctx, layer, strength, at) {
    const start = ctx.currentTime + at;
    const duration = layer.ms / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = layer.wave || "sine";
    osc.frequency.setValueAtTime(layer.hz, start);
    if (layer.to) osc.frequency.exponentialRampToValueAtTime(layer.to, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, layer.gain * strength), start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(audioMaster);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function playNoise(ctx, layer, strength, at) {
    const start = ctx.currentTime + at;
    const duration = layer.ms / 1000;
    const source = ctx.createBufferSource();
    source.buffer = getNoise(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = layer.type || "bandpass";
    filter.frequency.setValueAtTime(layer.hz, start);
    if (layer.to) filter.frequency.exponentialRampToValueAtTime(layer.to, start + duration);
    filter.Q.value = layer.q || 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, layer.gain * strength), start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioMaster);
    source.start(start, Math.random() * 0.5);
    source.stop(start + duration + 0.03);
  }

  const SOUND_LAYERS = {
    press: [{ kind: "bar", hz: 460, ms: 90, gain: 0.12 }],
    release: [{ kind: "bar", hz: 800, ms: 65, gain: 0.08 }],
    tap: [{ kind: "bar", hz: 700, ms: 85, gain: 0.12 }],
    tick: [{ kind: "bar", hz: 1000, ms: 45, gain: 0.06 }],
    select: [{ kind: "bar", hz: 780, ms: 80, gain: 0.1 }],
    toggleOn: [
      { kind: "bar", hz: 523, ms: 120, gain: 0.12 },
      { kind: "bar", hz: 784, ms: 170, gain: 0.12, at: 60 },
    ],
    toggleOff: [
      { kind: "bar", hz: 784, ms: 120, gain: 0.11 },
      { kind: "bar", hz: 523, ms: 170, gain: 0.12, at: 60 },
    ],
    open: [
      { kind: "bar", hz: 440, ms: 130, gain: 0.12 },
      { kind: "bar", hz: 660, ms: 170, gain: 0.1, at: 60 },
    ],
    close: [
      { kind: "bar", hz: 660, ms: 110, gain: 0.1 },
      { kind: "bar", hz: 440, ms: 170, gain: 0.12, at: 60 },
    ],
    pop: [
      { kind: "tone", hz: 420, to: 820, ms: 80, gain: 0.11 },
      { kind: "bar", hz: 1100, ms: 55, gain: 0.04, at: 50 },
    ],
    stick: [
      { kind: "noise", hz: 520, ms: 60, gain: 0.06, type: "lowpass", q: 0.7 },
      { kind: "tone", hz: 190, to: 120, ms: 75, gain: 0.06 },
    ],
    flick: [{ kind: "noise", hz: 1300, to: 600, ms: 140, gain: 0.06, q: 0.8 }],
    thud: [
      { kind: "tone", hz: 300, to: 170, ms: 150, gain: 0.1 },
      { kind: "noise", hz: 700, ms: 45, gain: 0.05, type: "lowpass", q: 0.7 },
    ],
    shake: [
      { kind: "noise", hz: 420, ms: 240, gain: 0.07, type: "lowpass", q: 0.7 },
      { kind: "tone", hz: 180, to: 110, ms: 200, gain: 0.07 },
    ],
  };

  function playSound(name, strength = 1, options = {}) {
    if (!soundOn && !options.force) return;
    const ctx = ensureAudio();
    if (!ctx || !audioMaster) return;
    const layers = SOUND_LAYERS[name];
    if (!layers) return;
    layers.forEach((layer) => {
      const at = (layer.at || 0) / 1000;
      if (layer.kind === "noise") playNoise(ctx, layer, strength, at);
      else if (layer.kind === "tone") playTone(ctx, layer, strength, at);
      else playBar(ctx, layer, strength, at);
    });
  }

  function syncSoundUI() {
    root.setAttribute("data-sound", soundOn ? "on" : "off");
    soundButtons.forEach((button) => {
      const label = soundOn ? "Turn sound off" : "Turn sound on";
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
      button.setAttribute("aria-pressed", String(soundOn));
    });
  }

  soundButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const next = !soundOn;
      if (!next) playSound("toggleOff", 1, { force: true });
      soundOn = next;
      try {
        localStorage.setItem("aphoe-sound", soundOn ? "on" : "off");
      } catch (_) {}
      syncSoundUI();
      if (soundOn) playSound("toggleOn");
    });
  });
  syncSoundUI();

  window.aphoeSound = {
    play: playSound,
    isOn: () => soundOn,
    unlock: unlockAudio,
    audioState: () => (audioCtx ? audioCtx.state : "none"),
  };

  ["pointerdown", "touchstart", "touchend", "click", "keydown"].forEach((type) => {
    document.addEventListener(type, unlockAudio, { capture: true, passive: true });
  });

  function soundTarget(event) {
    const el =
      event.target instanceof Element
        ? event.target.closest("a[href], button, [role='button'], summary, label[for]")
        : null;
    if (!el || el.closest("[data-sound='own']") || el.matches(":disabled, [aria-disabled='true']")) {
      return null;
    }
    return el;
  }

  let soundPressTarget = null;

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0) return;
      const target = soundTarget(event);
      if (!target) return;
      soundPressTarget = target;
      playSound("press", 0.72);
    },
    true
  );

  document.addEventListener(
    "pointerup",
    (event) => {
      if (soundPressTarget && soundTarget(event) === soundPressTarget) {
        playSound("release", 0.72);
      }
      soundPressTarget = null;
    },
    true
  );

  document.addEventListener(
    "pointercancel",
    () => {
      soundPressTarget = null;
    },
    true
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      const target = soundTarget(event);
      if (target) playSound("tap", 0.72);
    },
    true
  );

  /* Theme */

  const themeButtons = Array.from(document.querySelectorAll("[data-theme-toggle]"));
  const themeSetButtons = Array.from(document.querySelectorAll("[data-theme-set]"));
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function syncThemeUI() {
    const dark = currentTheme() === "dark";
    themeButtons.forEach((button) => {
      const label = dark ? "Switch to light theme" : "Switch to dark theme";
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
      button.setAttribute("aria-pressed", String(dark));
    });
    themeSetButtons.forEach((button) => {
      const isDark = button.getAttribute("data-theme-set") === "dark";
      button.setAttribute("aria-pressed", String(isDark === dark));
    });
    if (themeMeta) themeMeta.setAttribute("content", dark ? "#0e0e0d" : "#ffffff");
  }

  function applyTheme(theme, persist) {
    if (theme === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.setAttribute("data-theme", "light");
    }
    if (persist) {
      try {
        localStorage.setItem("aphoe-theme", theme);
      } catch (_) {}
    }
    syncThemeUI();
  }

  themeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      playSound(next === "dark" ? "toggleOn" : "toggleOff");
      applyTheme(next, true);
    });
  });
  themeSetButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const next = button.getAttribute("data-theme-set") === "dark" ? "dark" : "light";
      if (next === currentTheme()) return;
      playSound(next === "dark" ? "toggleOn" : "toggleOff");
      applyTheme(next, true);
    });
  });
  syncThemeUI();

  /* Dynamic island */

  const island = document.querySelector("[data-island]");
  const islandStage = island ? island.querySelector("[data-island-stage]") : null;
  const islandPill = island ? island.querySelector("[data-island-toggle]") : null;
  const islandOrb = island ? island.querySelector("[data-island-open]") : null;
  const islandStrip = island ? island.querySelector("[data-island-strip]") : null;
  const islandFull = island ? island.querySelector("[data-island-full]") : null;
  const islandGreeting = island ? island.querySelector("[data-island-greeting]") : null;
  const islandTimeEl = island ? island.querySelector("[data-island-time]") : null;
  const islandHourHand = island ? island.querySelector("[data-island-hour]") : null;
  const islandMinuteHand = island ? island.querySelector("[data-island-minute]") : null;
  const islandControls = island ? island.querySelector("[data-island-controls]") : null;
  const islandPrev = island ? island.querySelector("[data-island-prev]") : null;
  const islandPlay = island ? island.querySelector("[data-island-play]") : null;
  const islandQuit = island ? island.querySelector("[data-island-quit]") : null;

  let islandOpen = false;
  let islandSceneIndex = 0;
  let islandTimeOfDay = "night";
  let islandSceneTimer = 0;
  let islandClockTimer = 0;
  let islandRaf = 0;
  let islandLast = 0;
  let islandLastDraw = 0;
  let islandAnimTime = 0;
  let islandDpr = 1;
  let islandDp = 2.143;
  let islandFullDirty = true;
  let islandFullPainted = false;
  let islandPlaying = false;
  let islandGame = null;
  let islandGameKey = "";

  const ISLAND_SCENES = ["horse", "sailboat", "rocket", "fireworks"];
  const ISLAND_PALETTES = {
    horse: ["#f4f4f2", "#ffbf3f", "#ff8a4c", "#f2e8c0", "#c5d0e6", "#6f9461", "#8c93a3", "#ee8b3a", "#ff4a3a"],
    sailboat: ["#f4f4f2", "#ffbf3f", "#ff8a4c", "#f2e8c0", "#c5d0e6", "#5f8fd6", "#ee7a58", "#8c93a3", "#ff4a3a"],
    rocket: ["#f4f4f2", "#ffbf3f", "#ff8a4c", "#f2e8c0", "#c5d0e6", "#ee7a3a", "#ffd37a", "#8a93a6", "#6fb6ff"],
    fireworks: ["#f4f4f2", "#ffbf3f", "#ff8a4c", "#f2e8c0", "#c5d0e6", "#ff6f5c", "#ffc83d", "#5bd0ff", "#b58cff", "#56607a"],
  };

  const ISLAND_PLANT_TALL = ["  #  ", " ### ", "  #  ", "#####", "  #  "];
  const ISLAND_PLANT_SMALL = [" ### ", "#####", " ### "];
  const ISLAND_PINE_TALL = ["  #  ", " ### ", "  #  ", "#####"];
  const ISLAND_PINE_SMALL = [" ### ", "#####", " ### "];
  const ISLAND_ROCKET_BIG = [
    "...###...",
    "..#ooo#..",
    "..#ooo#..",
    "..#ooo#..",
    "..#ooo#..",
    "..#ooo#..",
    ".##ooo##.",
    "##.ooo.##",
    "#..ooo..#",
    "...###...",
    "..#.#.#..",
  ];
  const ISLAND_ROCKET_SMALL = [
    "..#..",
    ".#o#.",
    ".#o#.",
    ".#o#.",
    "#####",
    "#.#.#",
  ];
  const ISLAND_GAME_ROCKET = [
    "..#..",
    ".###.",
    ".###.",
    ".###.",
    ".###.",
    ".###.",
    ".###.",
    "#####",
    "#.#.#",
  ];
  const ISLAND_GAME_OBSTACLE = [" ### ", "#####", "#####"];
  const ISLAND_GAME_FENCE = [
    "  ##  ",
    " #### ",
    "######",
    "######",
    "######",
    "######",
    "######",
    "######",
  ];
  const ISLAND_GAME_BRANCH = ["o#o#o#o#o", "#########"];
  const ISLAND_GAME_LOG = ["# ## ### # ", "###########"];
  const ISLAND_GAME_ROCK = ["  ##  ", " #### ", "######", "######"];
  const ISLAND_FONT = {
    A: "010101111101101",
    B: "110101110101110",
    C: "011100100100011",
    D: "110101101101110",
    E: "111100110100111",
    F: "111100110100100",
    G: "011100101101011",
    H: "101101111101101",
    I: "111010010010111",
    J: "001001001101010",
    K: "101101110101101",
    L: "100100100100111",
    M: "101111111101101",
    N: "110101101101101",
    O: "010101101101010",
    P: "110101110100100",
    Q: "010101101111011",
    R: "110101110101101",
    S: "011100010001110",
    T: "111010010010010",
    U: "101101101101111",
    V: "101101101101010",
    W: "101101111111101",
    X: "101101010101101",
    Y: "101101010010010",
    Z: "111001010100111",
    0: "111101101101111",
    1: "010110010010111",
    2: "110001010100111",
    3: "110001010001110",
    4: "101101111001001",
    5: "111100110001110",
    6: "011100110101010",
    7: "111001010010010",
    8: "010101010101010",
    9: "010101011001110",
    "!": "010010010000010",
    " ": "000000000000000",
  };

  let islandTimeFmt = null;
  let islandHourFmt = null;
  try {
    islandTimeFmt = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    islandHourFmt = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
    });
  } catch (_) {
    islandTimeFmt = null;
    islandHourFmt = null;
  }

  function islandGrid(cols, rows) {
    return {
      cols,
      rows,
      lum: new Float32Array(cols * rows),
      col: new Uint8Array(cols * rows),
    };
  }

  function islandHash(x, y) {
    const v = 43758.5453 * Math.sin(127.1 * x + 311.7 * y);
    return v - Math.floor(v);
  }

  function islandWrap(v, m) {
    return ((v % m) + m) % m;
  }

  function islandDot(g, x, y, lum, col) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= g.cols || iy >= g.rows || lum <= 0) return;
    const i = iy * g.cols + ix;
    if (lum > g.lum[i]) {
      g.lum[i] = lum > 1 ? 1 : lum;
      g.col[i] = col || 0;
    }
  }

  function islandCircle(g, cx, cy, r, lum, col) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.2) {
          islandDot(g, x, y, lum, col);
        }
      }
    }
  }

  function islandSetDot(g, x, y, lum, col) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= g.cols || iy >= g.rows) return;
    const i = iy * g.cols + ix;
    g.lum[i] = lum;
    g.col[i] = col;
  }

  function islandBitmap(g, rows, x, y, lum, col) {
    const map = { "#": 1, o: 0.6, ".": 0.3 };
    for (let r = 0; r < rows.length; r += 1) {
      const row = rows[r];
      for (let c = 0; c < row.length; c += 1) {
        const v = map[row[c]];
        if (v) islandDot(g, x + c, y + r, v * lum, col);
      }
    }
  }

  function islandLine(g, x0, y0, x1, y1, lum, col) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let s = 0; s <= steps; s += 1) {
      islandDot(g, x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, lum, col);
    }
  }

  function islandCurve(g, fn, lum, col) {
    let prev = fn(0);
    for (let x = 0; x < g.cols; x += 1) {
      const cur = fn(x);
      const lo = Math.round(Math.min(prev, cur));
      const hi = Math.round(Math.max(prev, cur));
      for (let y = lo; y <= hi; y += 1) islandDot(g, x, y, lum, col);
      prev = cur;
    }
  }

  function islandStars(g, t, count, maxY, seed, speed, twinkle) {
    for (let i = 0; i < count; i += 1) {
      const sx = islandWrap(
        islandHash(i, seed) * g.cols - t * speed * (0.4 + islandHash(i, 9)),
        g.cols
      );
      const sy = islandHash(i, seed + 5) * maxY;
      const lum =
        (0.12 +
          0.34 *
            (0.5 + 0.5 * Math.sin(t * (0.8 + 1.6 * islandHash(i, 3)) + islandHash(i, 4) * Math.PI * 2)) *
            (0.5 + 0.5 * islandHash(i, 6))) *
        twinkle;
      islandDot(g, sx, sy, lum, 0);
    }
  }

  function islandKeep(list, keep) {
    let w = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (keep(list[i])) list[w++] = list[i];
    }
    list.length = w;
  }

  function islandScale(g, factor) {
    for (let i = 0; i < g.lum.length; i += 1) g.lum[i] *= factor;
  }

  function islandText(g, text, y, scale, lum, col) {
    const startX = Math.round((g.cols - (4 * text.length * scale - scale)) / 2);
    const startY = Math.round(y);
    for (let pass = 0; pass < 2; pass += 1) {
      let cx = startX;
      for (let n = 0; n < text.length; n += 1) {
        const glyph = ISLAND_FONT[text[n]] || ISLAND_FONT[" "];
        for (let i = 0; i < 15; i += 1) {
          if (glyph[i] !== "1") continue;
          const gx = cx + (i % 3) * scale;
          const gy = startY + Math.floor(i / 3) * scale;
          const grow = pass === 0 ? 1 : 0;
          for (let dy = -grow; dy < scale + grow; dy += 1) {
            for (let dx = -grow; dx < scale + grow; dx += 1) {
              islandSetDot(g, gx + dx, gy + dy, pass === 0 ? 0 : lum, pass === 0 ? 0 : col);
            }
          }
        }
        cx += 4 * scale;
      }
    }
  }

  function islandClamp(v, min = 0, max = 1) {
    return Math.min(max, Math.max(min === undefined ? 0 : min, v));
  }

  function islandTri(v) {
    return Math.abs((((v % 2) + 2) % 2) - 1);
  }

  function islandPlant(g, x, y, compact, seed) {
    const tall = islandHash(seed, 7) > 0.35;
    const art = tall
      ? compact
        ? [" # ", "###", " # "]
        : ISLAND_PLANT_TALL
      : compact
        ? ["###"]
        : ISLAND_PLANT_SMALL;
    islandBitmap(g, art, x, y, 0.75, 5);
  }

  function islandSky(g, t, time, opts) {
    const o = opts || {};
    const compact = g.cols < 60;
    const stars = o.stars == null ? (compact ? 8 : 26) : o.stars;
    const maxY = o.maxY == null ? g.rows * 0.5 : o.maxY;
    const seed = o.seed || 1;
    for (let i = 0; i < stars; i += 1) {
      const sx = islandWrap(islandHash(i, seed) * g.cols - t * 0.6 * (0.4 + islandHash(i, 9)), g.cols);
      const sy = islandHash(i, seed + 5) * maxY;
      const tw =
        0.14 +
        0.34 *
          (0.5 + 0.5 * Math.sin(t * (0.8 + 1.6 * islandHash(i, 3)) + islandHash(i, 4) * Math.PI * 2)) *
          (0.5 + 0.5 * islandHash(i, 6));
      islandDot(g, sx, sy, tw * (time === "night" ? 1 : time === "day" ? 0.25 : 0.45), 0);
    }
    const r = compact ? 0.46 : 1;
    const u = Math.max(1.1, 2.4 * r);
    if (o.celestial !== false) {
      if (time === "night") {
        const cx = g.cols * 0.84;
        const cy = g.rows * 0.2 + 0.4 * u;
        islandCircle(g, cx, cy, u, 0.85, 3);
        islandCircle(g, cx, cy, u + 1.4 * r, 0.1, 3);
        for (let y = Math.floor(cy - u - 1); y <= Math.ceil(cy + u + 1); y += 1) {
          for (let x = Math.floor(cx - u - 1); x <= Math.ceil(cx + u + 1); x += 1) {
            if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) continue;
            const d1 = (x - cx) ** 2 + (y - cy) ** 2;
            const d2 = (x - (cx + u * 0.55)) ** 2 + (y - (cy - u * 0.18)) ** 2;
            const i = y * g.cols + x;
            if (d1 <= (u + 0.35) ** 2 && d2 <= (u * 0.88) ** 2 && g.col[i] === 3) {
              g.lum[i] = 0;
            }
          }
        }
      } else if (time === "day") {
        const sx = g.cols * 0.8;
        const sy = g.rows * 0.2 + 0.4 * u;
        islandCircle(g, sx, sy, u, 0.95, 1);
        for (let n = 0; n < 8; n += 1) {
          const ang = (n * Math.PI * 2) / 8 + 0.15 * t;
          islandDot(
            g,
            sx + Math.cos(ang) * (u + 1.5 * r),
            sy + Math.sin(ang) * (u + 1.5 * r),
            0.4 + 0.2 * Math.sin(2 * t + n),
            1
          );
        }
      } else {
        const sx = g.cols * (time === "dawn" ? 0.28 : 0.74);
        const sy = g.rows * 0.52;
        islandCircle(g, sx, sy, u, 0.9, time === "dawn" ? 1 : 2);
        for (let x = 0; x < g.cols; x += 1) {
          for (let a = 0; a < Math.max(2, Math.round(4 * r)); a += 1) {
            if ((x + a) % 2 === 0) {
              islandDot(g, x, sy - a, 0.2 * (1 - a / Math.max(2, 4 * r)), 2);
            }
          }
        }
      }
    }
    if (o.clouds !== false && time !== "night") {
      const count = compact ? 2 : 3;
      const cloudR = Math.max(2, Math.round(6 * r));
      for (let a = 0; a < count; a += 1) {
        const cx = islandWrap(islandHash(a, 21) * (g.cols + 40) - t * (0.9 + 0.5 * a), g.cols + 40) - 20;
        const cy = g.rows * (0.2 + 0.16 * a) + 1;
        for (let n = -cloudR; n <= cloudR; n += 1) {
          const hgt = Math.round(0.6 + 1.5 * Math.sqrt(Math.max(0, 1 - (n / cloudR) ** 2)));
          for (let k = 0; k < hgt; k += 1) {
            islandDot(g, cx + n, cy - k, time === "day" ? 0.42 : 0.2, 4);
          }
        }
      }
    }
  }

  function islandHorseRider(g, cx, groundY, t, jump) {
    const compact = g.cols < 60;
    const l = compact ? 0.46 : 1;
    const shapes = [];
    const gait = 9.6 * t;
    const ellipse = (ax, ay, rx, ry, v) => shapes.push({ e: true, ax, ay, rx, ry, v });
    const capsule = (ax, ay, bx, by, ra, rb, v) =>
      shapes.push({ e: false, ax, ay, bx, by, ra, rb, v });
    const leg = (hipX, hipY, phase, stride, legLen, thick, front) => {
      const i = gait + phase;
      const swing = (front ? 1.05 : 1.2) * Math.sin(i);
      const kneeX = hipX + Math.sin(swing) * stride;
      const kneeY = hipY + Math.cos(swing) * stride;
      const bend = swing - 1.3 * Math.max(0, Math.cos(i - 0.5)) * (front ? 1 : 0.8);
      const hoofX = kneeX + Math.sin(bend) * legLen;
      const hoofY = kneeY + Math.cos(bend) * legLen;
      capsule(hipX, hipY, kneeX, kneeY, 1.45, 0.9, thick);
      capsule(kneeX, kneeY, hoofX, hoofY, 0.85, 0.6, thick);
      capsule(hoofX, hoofY, hoofX + 0.8 + 0.2 * Math.sin(bend), hoofY + 0.4, 0.75, 0.7, thick);
      return hoofY + 1;
    };
    ellipse(0, 0, 6.8, 2.5, 1);
    ellipse(3.6, 0.3, 3.8, 3, 1);
    ellipse(-4.8, -0.5, 3, 2.8, 1);
    capsule(5.2, -1.8, 9.4, -7.8, 2.1, 1.25, 1);
    capsule(9.4, -8.1, 13.4, -5.4, 1.4, 0.8, 1);
    ellipse(10.3, -7.1, 1.5, 1.4, 1);
    capsule(9.3, -9.4, 9, -11.4, 0.55, 0.3, 1);
    capsule(10.4, -9.2, 10.5, -11, 0.5, 0.3, 0.7);
    capsule(4.6, -4.2, 7.9, -9.4, 0.75, 0.5, 0.5);
    const tail0 = 0.8 * Math.sin(1.1 * gait);
    const tail1 = 1.1 * Math.sin(1.1 * gait + 1);
    capsule(-7.4, -1.8, -11.4, -1.2 + tail0, 1.1, 0.95, 0.7);
    capsule(-11.4, -1.2 + tail0, -15.2, 1.6 + tail1, 0.95, 0.45, 0.6);
    const lowest = Math.max(
      leg(-5.2, 1.6, 0.5, 4, 4.2, 0.6, false),
      leg(3.6, 1.8, Math.PI + 1.1, 3.7, 4, 0.6, true),
      leg(-5.8, 1.6, 0, 4, 4.2, 1, false),
      leg(4.8, 1.8, Math.PI + 0.6, 3.7, 4, 1, true)
    );
    const bob = -1.5 * Math.abs(Math.sin(0.5 * gait + 0.3));
    const tilt = 0.05 * Math.sin(0.5 * gait + 0.3);
    const cy = groundY - (jump || 0) - (lowest - 0.4 - bob) * l;
    for (let k = 0; k < shapes.length; k += 1) {
      const s = shapes[k];
      s.ax *= l;
      s.ay *= l;
      s.bx = (s.bx || 0) * l;
      s.by = (s.by || 0) * l;
      s.ra = (s.ra || 0) * l;
      s.rb = (s.rb || 0) * l;
      s.rx = (s.rx || 0) * l;
      s.ry = (s.ry || 0) * l;
    }
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    const minX = Math.floor(cx - 20 * l);
    const maxX = Math.ceil(cx + 19 * l);
    const minY = Math.floor(cy - 15 * l);
    const maxY = Math.ceil(groundY + 1);
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        let sum = 0;
        for (let sy = 0; sy < 3; sy += 1) {
          for (let sx = 0; sx < 3; sx += 1) {
            const oy = y - 0.5 + (sy + 0.5) / 3 - cy;
            const ox = x - 0.5 + (sx + 0.5) / 3 - cx;
            const lx = ox * cos + oy * sin;
            const ly = -ox * sin + oy * cos;
            let v = 0;
            for (let k = 0; k < shapes.length; k += 1) {
              const s = shapes[k];
              if (s.v <= v) continue;
              if (s.e) {
                const dx = (lx - s.ax) / s.rx;
                const dy = (ly - s.ay) / s.ry;
                if (dx * dx + dy * dy <= 1) v = s.v;
              } else {
                const dx = s.bx - s.ax;
                const dy = s.by - s.ay;
                let p = ((lx - s.ax) * dx + (ly - s.ay) * dy) / (dx * dx + dy * dy || 1);
                p = p < 0 ? 0 : p > 1 ? 1 : p;
                const qx = s.ax + dx * p - lx;
                const qy = s.ay + dy * p - ly;
                const rr = s.ra + (s.rb - s.ra) * p;
                if (qx * qx + qy * qy <= rr * rr) v = s.v;
              }
            }
            sum += v;
          }
        }
        if (sum > 0.5) islandDot(g, x, y, sum / 9, 0);
      }
    }
  }

  function islandSceneHorse(g, t, time) {
    const compact = g.cols < 60;
    const ground = g.rows - (compact ? 3 : 4);
    const scrollFar = compact ? 12 : 18;
    islandSky(g, t, time, {
      stars: compact ? 9 : 30,
      maxY: g.rows * (compact ? 0.5 : 0.55),
      seed: 1,
    });
    if (!compact) {
      for (let x = 0; x < g.cols; x += 1) {
        const y = Math.round(
          g.rows * 0.67 -
            (0.6 * islandTri((x + 4 * t) / 38) + 0.4 * islandTri((x + 4 * t) / 17 + 1.3)) * 11
        );
        islandDot(g, x, y, 0.34, 6);
        islandDot(g, x, y + 1, 0.16, 6);
      }
      const lineY = (x) =>
        g.rows -
        9 +
        2.2 * Math.sin((x + 11 * t) * 0.07) +
        0.9 * Math.sin((x + 11 * t) * 0.19);
      for (let x = 0; x < g.cols; x += 1) {
        const a = Math.round(lineY(x));
        const b = Math.round(lineY(x + 1));
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        for (let y = lo; y <= hi; y += 1) islandDot(g, x, y, 0.4, 6);
      }
      for (let i = 0; i < 12; i += 1) {
        const px = islandWrap(13 * i + 8 * islandHash(i, 5) - 24 * t, g.cols + 24) - 6;
        const art = islandHash(i, 1) > 0.3 ? ISLAND_PINE_TALL : ISLAND_PINE_SMALL;
        islandBitmap(g, art, Math.round(px), g.rows - 14, 0.45, 5);
      }
    }
    for (let a = 0; a < 2; a += 1) {
      for (let x = 0; x < g.cols; x += 1) {
        const y = g.rows - (compact ? 2 : 3) + a;
        if (Math.floor(x + t * (compact ? 16 : 26) * (a === 0 ? 1 : 0.6)) % (a === 0 ? 2 : 3) === 0) {
          islandDot(g, x, y, a === 0 ? 0.55 : 0.22, 0);
        }
      }
    }
    const plants = compact ? 5 : 9;
    for (let i = 0; i < plants; i += 1) {
      const px = islandWrap(i * (compact ? 11 : 17) + 9 * islandHash(i, 2) - t * scrollFar, g.cols + 24) - 6;
      const tall = islandHash(i, 7) > 0.35;
      const art = tall
        ? compact
          ? [" # ", "###", " # "]
          : ISLAND_PLANT_TALL
        : compact
          ? ["###"]
          : ISLAND_PLANT_SMALL;
      islandBitmap(
        g,
        art,
        Math.round(px),
        tall ? g.rows - (compact ? 6 : 9) : g.rows - (compact ? 4 : 7),
        0.8,
        5
      );
    }
    for (let i = 0; i < (compact ? 2 : 4); i += 1) {
      const fx = islandWrap(33 * i + 9 - t * (compact ? 12 : 18), g.cols + 24) - 6;
      islandDot(g, fx + 6, ground + 1, 0.5 + 0.4 * Math.sin(5 * t + 2 * i), 7);
    }
    islandHorseRider(g, g.cols * (0.45 + 0.1 * Math.sin(0.35 * t)), ground, t);
  }

  function islandBoat(g, bx, by, tilt, compact, lum, col = 0, hullCol = 6) {
    const hull = compact ? ["########", ".######."] : ["###############", ".#############.", "..###########.."];
    const mastH = compact ? 7 : 12;
    const sailH = compact ? 6 : 11;
    const sailW = compact ? 3 : 6;
    const jibH = compact ? 4 : 8;
    const jibW = compact ? 2 : 4;
    islandBitmap(g, hull, Math.round(bx - hull[0].length / 2), by, lum, hullCol);
    for (let l = 0; l < mastH; l += 1) {
      islandDot(g, Math.round(bx + tilt * l) - 1, by - 1 - l, 0.4 * lum, col);
    }
    for (let l = 0; l < sailH; l += 1) {
      const w = Math.round(sailW * (1 - l / sailH));
      for (let i = 1; i <= w; i += 1) {
        islandDot(g, Math.round(bx + tilt * l) + i, by - 2 - l, lum, col);
      }
    }
    for (let l = 0; l < jibH; l += 1) {
      const w = Math.round(jibW * (1 - l / jibH));
      for (let i = 1; i <= w; i += 1) {
        islandDot(g, Math.round(bx + tilt * l) - 1 - i, by - 2 - l, 0.75 * lum, col);
      }
    }
  }

  function islandSceneSailboat(g, t, time) {
    const compact = g.cols < 60;
    const horizon = Math.round(g.rows * (compact ? 0.46 : 0.58));
    const waveStep = compact ? 2 : 5;
    const waveCount = compact ? 2 : 3;
    const amp = compact ? 0.5 : 1;
    const waveY = (w, x, tt) =>
      horizon +
      (compact ? 2 : 3) +
      w * waveStep +
      (Math.sin(x * (0.11 - 0.02 * w) + tt * (1.4 + 0.5 * w) + 2 * w) * (1.1 + 0.55 * w) +
        0.5 * Math.sin(0.27 * x - 1.1 * tt + w)) *
        amp;
    islandSky(g, t, time, {
      stars: compact ? 8 : 26,
      maxY: horizon - (compact ? 2 : 4),
      seed: 3,
    });
    if (time === "night") {
      for (let y = horizon + 1; y < g.rows - (compact ? 2 : 0); y += 2) {
        const n = (y - horizon) / (g.rows - horizon);
        islandDot(g, 0.86 * g.cols + Math.sin(1.3 * y + 2 * t) * (1 + 3 * n), y, 0.45 * (1 - n), 3);
      }
    }
    for (let x = 0; x < g.cols; x += 3) {
      islandDot(g, x, horizon, time === "day" ? 0.3 : 0.18, 5);
    }
    for (let w = 0; w < waveCount; w += 1) {
      const lum = 0.28 + 0.2 * w + 0.12 * (time === "day" ? 1 : 0);
      for (let x = 0; x < g.cols; x += 1) {
        const y = waveY(w, x, t);
        const prev = x === 0 ? y : waveY(w, x - 1, t);
        const lo = Math.round(Math.min(prev, y));
        const hi = Math.round(Math.max(prev, y));
        for (let yy = lo; yy <= hi; yy += 1) islandDot(g, x, yy, lum, 5);
      }
    }
    const bx = g.cols * (compact ? 0.42 : 0.4) + Math.sin(0.3 * t) * (compact ? 1.5 : 3);
    const tilt = Math.max(-0.4, Math.min(0.4, 0.18 * (waveY(0, bx + 1, t) - waveY(0, bx - 1, t))));
    const by = Math.round(waveY(0, bx, t)) - (compact ? 1 : 3);
    islandBoat(g, bx, by, tilt, compact, 1);
    for (let i = 0; i < (compact ? 3 : 6); i += 1) {
      islandDot(
        g,
        bx - (compact ? 4 : 7.5) - 2 - 2.2 * i - (Math.floor(5 * t) % 2),
        by + (compact ? 2 : 3) + (i % 2),
        0.4 - 0.05 * i,
        0
      );
    }
    for (let i = 0; i < (compact ? 1 : 2); i += 1) {
      const ox = islandWrap(17 * i - 7 * t, g.cols + 30) - 8;
      const oy = Math.round(g.rows * (compact ? 0.18 : 0.2)) + i * 2;
      for (let k = 0; k < 3; k += 1) {
        islandDot(g, ox + k * 2, oy - (k === 1 ? 1 : 0), 0.5, 0);
        islandDot(g, ox + k * 2 + 1, oy + 1, 0.35, 0);
      }
    }
  }

  function islandSceneRocket(g, t, time) {
    const compact = g.cols < 60;
    islandSky(g, t, time, {
      stars: compact ? 10 : 34,
      maxY: g.rows * 0.72,
      seed: 2,
      clouds: time !== "night",
    });
    for (let i = 0; i < (compact ? 8 : 26); i += 1) {
      const sx = islandWrap(
        islandHash(i, 31) * g.cols - t * (6 + 10 * islandHash(i, 32)),
        g.cols
      );
      const sy = islandHash(i, 33) * g.rows;
      islandDot(g, sx, sy, 0.16 + 0.18 * islandHash(i, 34), 4);
    }
    const cx = Math.round(g.cols * 0.52 + Math.sin(t * 1.3) * (compact ? 1 : 2));
    const cy = Math.round(g.rows * 0.42 + Math.sin(t * 0.9) * (compact ? 1 : 2));
    const art = compact ? ISLAND_ROCKET_SMALL : ISLAND_ROCKET_BIG;
    const ox = cx - Math.floor(art[0].length / 2);
    const oy = cy - Math.floor(art.length / 2);
    const fy = oy + art.length;
    const flameLen = compact ? 5 : 9;
    for (let i = 0; i < (compact ? 6 : 16); i += 1) {
      const age = (t * (compact ? 1.2 : 1.4) + i / (compact ? 6 : 16)) % 1;
      const px = cx + Math.round(Math.sin(t * 18 + i * 1.7) * (0.6 + age * 1.6));
      const py = fy + 1 + Math.round(age * (compact ? 3 : 8));
      islandDot(g, px, py, (1 - age) * 0.75, age < 0.3 ? 1 : age < 0.6 ? 2 : 5);
    }
    islandBitmap(g, art, ox, oy, 1, 0);
    islandDot(g, cx, cy - (compact ? 1 : 2), 1, 8);
    for (let k = 0; k < flameLen; k += 1) {
      const t0 = k / flameLen;
      const half = Math.round((1 - t0) * (compact ? 1.5 : 3.2));
      const wob = Math.round(Math.sin(t * 24 + k * 1.1) * (0.4 + t0 * 0.9));
      const lum = (1 - t0) * 0.95;
      const col = k < 2 ? 6 : k < 4 ? 1 : k < 6 ? 2 : 5;
      for (let dx = -half; dx <= half; dx += 1) {
        islandDot(g, cx + wob + dx, fy + k, lum * (dx === 0 ? 1 : 0.72), dx === 0 ? col : col === 6 ? 1 : col);
      }
    }
  }

  function islandSceneFireworks(g, t, time) {
    const compact = g.cols < 60;
    const skyTime = time === "day" ? "dusk" : time;
    islandSky(g, t, skyTime, {
      stars: compact ? 8 : 20,
      maxY: g.rows * 0.5,
      celestial: false,
      clouds: false,
      seed: 7,
    });
    let x = 0;
    let bi = 0;
    while (x < g.cols) {
      const w = (compact ? 3 : 5) + Math.floor(islandHash(bi, 11) * (compact ? 4 : 7));
      const h = Math.max(
        2,
        Math.round(
          g.rows *
            (compact
              ? 0.12 + 0.16 * islandHash(bi, 12)
              : 0.08 + 0.15 * islandHash(bi, 12))
        )
      );
      for (let yy = g.rows - h; yy < g.rows; yy += 1) {
        for (let xx = x; xx < Math.min(g.cols, x + w); xx += 1) {
          islandDot(g, xx, yy, 0.14, 9);
        }
      }
      for (let xx = x; xx < Math.min(g.cols, x + w); xx += 1) {
        islandDot(g, xx, g.rows - h, 0.34, 9);
      }
      if (!compact) {
        for (let yy = g.rows - h + 2; yy < g.rows - 1; yy += 3) {
          for (let xx = x + 1; xx < x + w - 1; xx += 2) {
            if (islandHash(xx, yy) < 0.3) islandDot(g, xx, yy, 0.58, 6);
          }
        }
      }
      x += w;
      bi += 1;
    }
    const bursts = compact ? 2 : 3;
    for (let b = 0; b < bursts; b += 1) {
      const phase = (t * (compact ? 0.42 : 0.34) + b / bursts) % 1;
      const bx = g.cols * (0.34 + 0.5 * islandHash(b + 3, 51));
      const by = g.rows * (0.2 + 0.22 * islandHash(b + 7, 52));
      const tint = 5 + ((b + Math.floor(t * 0.25)) % 4);
      if (phase < 0.16) {
        const p = phase / 0.16;
        const y = g.rows - 2 - (g.rows - 2 - by) * p;
        for (let k = 0; k < (compact ? 2 : 4); k += 1) {
          islandDot(
            g,
            bx + Math.sin((p - k * 0.05) * 18) * 0.8,
            y + k,
            (1 - k * 0.22) * 0.9,
            k === 0 ? 0 : k === 1 ? 6 : 1
          );
        }
      } else {
        const p = (phase - 0.16) / 0.84;
        const fade = Math.pow(1 - p, 1.25);
        const maxR = (compact ? 4.2 : 13) * (0.72 + 0.28 * islandHash(b + 5, 53));
        const radius = maxR * Math.pow(p, 0.45);
        const rays = compact ? 12 : 24;
        for (let i = 0; i < rays; i += 1) {
          const ang = (i / rays) * Math.PI * 2 + b * 0.9;
          const rayLen = radius * (0.7 + 0.3 * islandHash(i + b * 13, 54));
          const steps = compact ? 2 : 3;
          for (let k = 0; k < steps; k += 1) {
            const rr = rayLen * (1 - k * (0.28 + 0.12 * p));
            const lum = fade * (0.95 - k * 0.3);
            if (lum > 0.06) {
              islandDot(
                g,
                bx + Math.cos(ang) * rr,
                by + Math.sin(ang) * rr + p * p * (compact ? 1.2 : 2.6),
                lum,
                k === 0 ? 0 : tint
              );
            }
          }
        }
        if (p < 0.18) {
          islandCircle(g, bx, by, compact ? 0.9 : 1.8, (1 - p / 0.18) * 0.95, 0);
        }
      }
    }
  }

  function islandDrawScene(name, g, t, time) {
    if (name === "sailboat") islandSceneSailboat(g, t, time);
    else if (name === "rocket") islandSceneRocket(g, t, time);
    else if (name === "fireworks") islandSceneFireworks(g, t, time);
    else islandSceneHorse(g, t, time);
  }

  function islandLoadWins(key) {
    try {
      return Number(localStorage.getItem("notch-wins-" + key)) || 0;
    } catch (_) {
      return 0;
    }
  }

  function islandCreateGame(key, rows, factory) {
    let status = "ready";
    let elapsed = 0;
    let wins = islandLoadWins(key);
    const cues = [];
    const game = factory({
      cue(name) {
        cues.push(name);
      },
      win() {
        if (status !== "playing") return;
        status = "won";
        elapsed = 0;
        const next = ++wins;
        try {
          localStorage.setItem("notch-wins-" + key, String(next));
        } catch (_) {}
        cues.push("success");
      },
      lose() {
        if (status !== "playing") return;
        status = "lost";
        elapsed = 0;
        cues.push("error");
      },
    });
    game.reset();
    return {
      palette: game.palette,
      cues,
      get status() {
        return status;
      },
      press(down) {
        if (down) {
          if (status === "ready" || ((status === "won" || status === "lost") && elapsed > 0.7)) {
            game.reset();
            status = "playing";
            elapsed = 0;
            cues.push("press");
          } else if (status === "playing") {
            if (game.down) game.down();
          }
        } else if (status === "playing") {
          if (game.up) game.up();
        }
      },
      frame(grid, time, dt) {
        elapsed += dt;
        game.step(dt, status);
        grid.lum.fill(0);
        game.draw(grid, time, status);
        if (status === "ready") {
          islandScale(grid, 0.5);
          islandText(grid, game.prompt, Math.round(0.44 * rows), 1, 0.65 + 0.35 * Math.sin(4 * time), 0);
        } else if (status === "won" || status === "lost") {
          const won = status === "won";
          islandScale(grid, won ? (game.winDim == null ? 0.3 : game.winDim) : 0.3);
          const size = Math.round(0.24 * rows);
          const alpha = islandClamp(elapsed / 0.25);
          islandText(
            grid,
            won ? game.won : game.lost,
            size,
            2,
            alpha,
            won ? 1 : game.lostInk == null ? 0 : game.lostInk
          );
          if (wins > 0) islandText(grid, "WINS " + wins, size + 15, 1, 0.55 * alpha, 0);
          if (elapsed > 0.7) {
            islandText(grid, "TAP TO RETRY", size + 24, 1, 0.45 + 0.4 * Math.sin(4 * time), 0);
          }
        }
      },
    };
  }

  function islandGameHorse(rows) {
    return islandCreateGame("horse", rows, (api) => {
      const ground = rows - 4;
      const obstacles = [];
      let horseT = 0;
      let dist = 0;
      let speed = 0;
      let jump = 0;
      let gravity = 0;
      let buffer = 0;
      let spawn = 0;
      let anim = 0;
      let lostT = 0;
      let hit = null;
      const wrapX = (x, mod, offset) => islandWrap(x - offset, mod) - 6;
      const jumpNow = () => {
        gravity = 100;
        jump = 0.01;
        api.cue("whoosh");
      };
      const farTrees = Array.from({ length: 12 }, (_, i) => ({
        x: 13 * i + 8 * islandHash(i, 5),
        pine: islandHash(i, 1) > 0.3,
      }));
      const nearPlants = Array.from({ length: 9 }, (_, i) => ({
        x: 17 * i + 9 * islandHash(i, 2),
        pine: islandHash(i, 7) > 0.35,
      }));

      return {
        palette: ISLAND_PALETTES.horse,
        prompt: "TAP TO JUMP",
        won: "SUNRISE",
        lost: "TRIPPED",
        lostInk: 8,
        winDim: 0.55,
        reset() {
          obstacles.length = 0;
          horseT = 0;
          dist = 0;
          speed = 0;
          jump = 0;
          gravity = 0;
          buffer = 0;
          spawn = 70;
          lostT = 0;
          hit = null;
        },
        down() {
          if (jump === 0 && gravity === 0) jumpNow();
          else buffer = 0.12;
        },
        step(dt, status) {
          const playing = status === "playing";
          const f = islandClamp(dist / 1900);
          const target = playing ? 40 + 28 * f : status === "ready" ? 20 : status === "won" ? 18 : 0;
          speed += (target - speed) * (1 - Math.exp(-dt / (status === "lost" ? 0.12 : 0.3)));
          horseT += speed * dt;
          anim += dt * (jump > 0 ? 0.25 : 0.8 + 0.012 * speed);
          if (status === "lost") lostT += dt;
          if (!playing) {
            if (status === "won") obstacles.length = 0;
            return;
          }
          dist += speed * dt;
          if (jump > 0 || gravity > 0) {
            gravity -= 215 * dt;
            jump += gravity * dt;
            if (jump <= 0) {
              jump = 0;
              gravity = 0;
              api.cue("land");
              if (buffer > 0) jumpNow();
            }
          }
          buffer = Math.max(0, buffer - dt);
          for (const o of obstacles) o.x -= speed * dt;
          islandKeep(obstacles, (o) => o.x + o.w > -2);
          spawn -= speed * dt;
          if (spawn <= 0) {
            const r = Math.random();
            const prog = dist / 1900;
            let o;
            if (r < 0.5) {
              o = { x: 114, w: 5, h: 3, art: ISLAND_GAME_OBSTACLE, c: 6 };
            } else if (r < 0.78) {
              o = { x: 114, w: 6, h: 8, art: ISLAND_GAME_FENCE, c: 6 };
            } else if (r < 0.9 || prog < 0.3) {
              o = { x: 114, w: 9, h: 2, art: ISLAND_GAME_BRANCH, c: 7 };
            } else {
              o = { x: 114, w: 14, h: 3, art: ["### ###  ###", "###########"], c: 6 };
            }
            obstacles.push(o);
            spawn = o.w + 0.85 * speed + 14 + 34 * Math.random();
          }
          for (const o of obstacles) {
            if (o.x < 28 && o.x + o.w > 21 && jump < Math.max(1, o.h - 2)) {
              hit = o;
              api.cue("thud");
              api.lose();
              return;
            }
          }
          if (dist >= 1900) api.win();
        },
        draw(g, t, status) {
          const prog = islandClamp(dist / 1900);
          const gtime = horseT;
          const tod = status === "won" ? "day" : prog < 0.38 ? "night" : prog < 0.74 ? "dawn" : "day";
          const light = tod === "day" ? 1.35 : tod === "night" ? 1 : 1.15;
          islandSky(g, t, tod, { stars: 30, maxY: 0.55 * rows, seed: 1 });
          islandCurve(
            g,
            (x) =>
              0.67 * rows -
              (0.6 * islandTri((x + 0.15 * gtime) / 38) +
                0.4 * islandTri((x + 0.15 * gtime) / 17 + 1.3)) *
                11,
            0.34 * light,
            6
          );
          islandCurve(
            g,
            (x) =>
              rows -
              9 +
              2.2 * Math.sin((x + 0.42 * gtime) * 0.07) +
              0.9 * Math.sin((x + 0.42 * gtime) * 0.19),
            0.4 * light,
            6
          );
          for (const tree of farTrees) {
            islandBitmap(
              g,
              tree.pine ? ISLAND_PINE_TALL : ISLAND_PINE_SMALL,
              wrapX(tree.x, 136, 0.42 * gtime),
              rows - 14,
              0.45,
              5
            );
          }
          for (let a = 0; a < 2; a += 1) {
            for (let r = 0; r < 112; r += 1) {
              const layer = a === 0;
              if (Math.floor(r + gtime * (layer ? 1 : 0.6)) % (layer ? 2 : 3) === 0) {
                islandDot(g, r, rows - 3 + a, layer ? 0.55 : 0.22, 0);
              }
            }
          }
          for (const plant of nearPlants) {
            islandBitmap(
              g,
              plant.pine ? ISLAND_PINE_TALL : ISLAND_PINE_SMALL,
              wrapX(plant.x, 136, 0.7 * gtime),
              plant.pine ? rows - 9 : rows - 7,
              0.8,
              5
            );
          }
          for (const o of obstacles) {
            const lum =
              o === hit ? 1 : o.c === 7 ? 0.7 + 0.3 * Math.sin(14 * t + o.x) : 0.95;
            islandBitmap(g, o.art, o.x, ground + 1 - o.h, lum, o === hit ? 8 : o.c);
          }
          if (status !== "lost" || lostT > 0.5 || Math.floor(12 * lostT) % 2 === 0) {
            islandHorseRider(g, 24, ground, anim, jump);
          }
          const k = 97;
          const j = 14 + 83 * prog;
          for (let x = 14; x <= k; x += 2) {
            islandDot(g, x, 4, x <= j ? 0.7 : 0.2, x <= j ? 1 : 0);
          }
          islandCircle(g, k + 4, 4, 2, 0.9, 1);
          islandCircle(g, j, 4, 1, 1, 0);
        },
      };
    });
  }

  function islandGameSailboat(rows) {
    return islandCreateGame("sailboat", rows, (api) => {
      const horizon = Math.round(0.58 * rows);
      const lanes = [horizon + 3, horizon + 13];
      const obstacles = [];
      const particles = [];
      let hit = null;
      let dist = 0;
      let travel = 0;
      let speed = 0;
      let lane = 0;
      let lanePos = 0;
      let spawn = 0;
      let lostT = 0;
      const waveY = (w, x, t) =>
        horizon +
        3 +
        5 * w +
        (Math.sin(x * (0.11 - 0.02 * w) + t * (1.4 + 0.5 * w) + 2 * w) * (1.1 + 0.55 * w) +
          0.5 * Math.sin(0.27 * x - 1.1 * t + w));

      return {
        palette: ISLAND_PALETTES.sailboat,
        prompt: "TAP TO STEER",
        won: "HARBOUR",
        lost: "WRECKED",
        lostInk: 8,
        winDim: 0.55,
        reset() {
          obstacles.length = 0;
          particles.length = 0;
          hit = null;
          dist = 0;
          travel = 0;
          speed = 0;
          lane = 0;
          lanePos = 0;
          spawn = 60;
          lostT = 0;
        },
        down() {
          lane = 1 - lane;
          api.cue("swap");
        },
        step(dt, status) {
          const playing = status === "playing";
          const prog = islandClamp(travel / 1500);
          const target = playing ? 36 + 24 * prog : status === "ready" ? 22 : status === "won" ? 6 : 0;
          speed +=
            (target - speed) *
            (1 - Math.exp(-dt / (status === "lost" ? 0.12 : status === "won" ? 0.8 : 0.3)));
          dist += speed * dt;
          lanePos += (lane - lanePos) * (1 - Math.exp(-dt / 0.09));
          if (status === "lost") lostT += dt;
          islandKeep(particles, (p) => (p.age += dt) < p.life);
          for (const p of particles) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 40 * dt;
          }
          if (status === "won") obstacles.length = 0;
          if (!playing) return;
          travel += speed * dt;
          for (const o of obstacles) o.x -= speed * dt;
          islandKeep(obstacles, (o) => o.x + o.w > -2);
          spawn -= speed * dt;
          if (spawn <= 0 && travel < 1378) {
            const laneIndex = Math.random() < 0.5 ? 0 : 1;
            const o =
              Math.random() < 0.35
                ? { x: 114, w: 11, h: 2, art: ISLAND_GAME_LOG, lane: laneIndex }
                : { x: 114, w: 6, h: 4, art: ISLAND_GAME_ROCK, lane: laneIndex };
            obstacles.push(o);
            spawn = o.w + 12 + 0.55 * speed + Math.random() * speed * 0.7;
          }
          for (const o of obstacles) {
            if (o.x < 36 && o.x + o.w > 24 && Math.abs(lanePos - o.lane) < 0.35) {
              hit = o;
              api.cue("thud");
              api.lose();
              for (let i = 0; i < 26; i += 1) {
                particles.push({
                  x: 32,
                  y: lanes[0] + (lanes[1] - lanes[0]) * lanePos + 2,
                  vx: (Math.random() - 0.3) * 22,
                  vy: -8 - 20 * Math.random(),
                  age: 0,
                  life: 0.5 + 0.5 * Math.random(),
                });
              }
              return;
            }
          }
          if (travel >= 1500) {
            api.cue("land");
            api.win();
          }
        },
        draw(g, t, status) {
          const prog = islandClamp(travel / 1500);
          const scroll = dist;
          const tod =
            status === "won" ? "night" : prog < 0.4 ? "day" : prog < 0.78 ? "dusk" : "night";
          const glint = 0.12 * (tod === "day" ? 1 : 0);
          islandSky(g, t, tod, { stars: 26, maxY: horizon - 4, seed: 3 });
          if (tod === "night") {
            for (let y = horizon + 1; y < rows - 2; y += 2) {
              const n = (y - horizon) / (rows - horizon);
              islandDot(
                g,
                0.86 * 112 + Math.sin(1.3 * y + 2 * t) * (1 + 3 * n),
                y,
                0.45 * (1 - n),
                3
              );
            }
          }
          for (let x = 0; x < 112; x += 1) {
            const crest = Math.round(
              3.4 * islandTri((x + 0.12 * scroll) / 23) +
                1.3 * islandTri((x + 0.12 * scroll) / 9 + 1)
            );
            for (let y = horizon - crest; y < horizon; y += 1) islandDot(g, x, y, 0.2, 7);
          }
          for (let x = 0; x < 112; x += 3) {
            islandDot(g, x, horizon, tod === "day" ? 0.3 : 0.18, 5);
          }
          const harborX = 46 + (1500 - travel);
          if (harborX < 118) {
            const dark = tod !== "day";
            const blink = Math.floor(3 * t) % 2 === 0;
            for (let col = 0; col < 12; col += 1) {
              const width = col < 4 ? 1 : col < 8 ? 2 : 3;
              for (let dx = -width; dx <= width; dx += 1) {
                islandDot(
                  g,
                  harborX + dx,
                  horizon - 12 + col,
                  0.9,
                  2 * (Math.floor(col / 3) % 2 === 0)
                );
              }
            }
            islandCircle(g, harborX, horizon - 13, 1.2, 1, dark && !blink ? 1 : 0);
            if (dark) {
              for (let k = 1; k <= 22; k += 1) {
                const ang = 0.35 * Math.sin(1.1 * t);
                islandDot(
                  g,
                  harborX - 1.4 * k,
                  horizon - 13 + k * ang - 0.12 * k,
                  0.3 * (1 - k / 24),
                  1
                );
                islandDot(
                  g,
                  harborX - 1.4 * k,
                  horizon - 12 + k * ang - 0.12 * k,
                  0.18 * (1 - k / 24),
                  1
                );
              }
            }
            for (let dx = -4; dx <= 4; dx += 1) islandDot(g, harborX + dx, horizon, 0.5, 7);
          }
          for (let w = 0; w < 3; w += 1) {
            islandCurve(
              g,
              (x) => waveY(w, x + scroll * (0.45 + 0.3 * w), t),
              0.28 + 0.2 * w + glint,
              5
            );
          }
          for (const o of obstacles) {
            const oy = lanes[o.lane] + 3 - o.h + Math.round(0.6 * Math.sin(2 * t + 0.2 * o.x));
            islandBitmap(g, o.art, o.x, oy, o === hit ? 1 : 0.95, o === hit ? 8 : 7);
            for (let k = 0; k < o.w; k += 1) {
              islandDot(g, o.x + k, oy + o.h, 0.3 + 0.3 * Math.sin(6 * t + k + o.x), 0);
            }
          }
          const boatY = lanes[0] + (lanes[1] - lanes[0]) * lanePos;
          const lost = status === "lost";
          const tilt = islandClamp(0.1 * Math.sin(1.7 * t) + (lane - lanePos) * 0.4, -0.4, 0.4);
          const sink = lost ? 5 * lostT : 0;
          const bob = lost ? 0 : Math.round(0.7 * Math.sin(2.4 * t));
          if (!lost || lostT > 0.5 || Math.floor(12 * lostT) % 2 === 0) {
            islandBoat(
              g,
              30,
              Math.round(boatY + bob + sink),
              lost ? 0.4 : tilt,
              false,
              lost ? islandClamp(1 - 0.6 * lostT, 0.25, 1) : 1,
              lost ? 8 : 0,
              lost ? 8 : 6
            );
          }
          if (!lost) {
            for (let k = 0; k < 6; k += 1) {
              islandDot(
                g,
                20.5 - 2.2 * k - ((5 * t) % 2),
                boatY + 3 + (k % 2),
                (0.4 - 0.05 * k) * islandClamp(speed / 30),
                0
              );
            }
          }
          for (const p of particles) {
            islandDot(g, p.x, p.y, 0.9 * (1 - p.age / p.life), p.age % 0.2 < 0.1 ? 0 : 5);
          }
          const c = 97;
          const i = 14 + 83 * prog;
          for (let x = 14; x <= c; x += 2) {
            islandDot(g, x, 4, x <= i ? 0.7 : 0.2, x <= i ? 1 : 0);
          }
          islandLine(g, c + 4, 3, c + 4, 7, 0.8, 0);
          islandCircle(g, c + 4, 2, 1, 1, 1);
          islandCircle(g, i, 4, 1, 1, 0);
        },
      };
    });
  }

  function islandGameRocket(rows) {
    return islandCreateGame("rocket", rows, (api) => {
      const cx = 56;
      const ground = rows - 4;
      const rocketH = ISLAND_GAME_ROCKET.length;
      const particles = [];
      const stars = Array.from({ length: 30 }, (_, i) => ({
        x: 112 * islandHash(i, 1),
        y: islandHash(i, 2) * (rows - 12),
      }));
      let y = 5;
      let vy = 0;
      let fuel = 1;
      let thrust = false;
      let crashed = false;
      let padTime = 0;
      let lastBurst = -1;
      let clock = 0;
      const padX = () => cx + 30 * Math.sin(1.3 * padTime);
      const spawn = (x, py, count, spread, speed, col, life = 0.45) => {
        for (let i = 0; i < count; i += 1) {
          particles.push({
            x,
            y: py,
            vx: (Math.random() - 0.5) * spread,
            vy: speed + Math.random() * speed * 0.4,
            life: life * (0.6 + 0.8 * Math.random()),
            age: 0,
            c: col,
          });
        }
      };

      return {
        palette: ISLAND_PALETTES.rocket,
        prompt: "HOLD TO FIRE",
        won: "LANDED",
        lost: "CRASHED",
        winDim: 0.6,
        reset() {
          y = 5;
          vy = 0;
          fuel = 1;
          thrust = false;
          crashed = false;
          padTime = 0;
          lastBurst = -1;
          particles.length = 0;
          clock = 0;
        },
        down() {
          thrust = true;
          if (fuel > 0) api.cue("whoosh");
        },
        up() {
          thrust = false;
        },
        step(dt, status) {
          clock += dt;
          if (status === "ready" || status === "playing") padTime += dt;
          if (status === "ready") {
            y = 5 + 0.8 * Math.sin(2 * clock);
            if (Math.random() < 0.4) spawn(cx, y + rocketH, 1, 1, 8, 5, 0.3);
          }
          if (status === "playing") {
            const firing = thrust && fuel > 0;
            vy += (16 - (firing ? 40 : 0)) * dt;
            y += vy * dt;
            if (firing) {
              fuel = Math.max(0, fuel - 0.38 * dt);
              spawn(cx, y + rocketH, 3, 3, 22, 5);
              if (Math.random() < 0.5) spawn(cx, y + rocketH, 1, 2, 26, 6, 0.3);
            }
            if (y < 2) {
              y = 2;
              vy = Math.max(0, vy);
            }
            if (y + rocketH >= ground) {
              if (Math.abs(padX() - cx) <= 9 && vy <= 13) {
                y = ground - rocketH;
                vy = 0;
                api.cue("land");
                api.win();
              } else {
                crashed = true;
                for (let i = 0; i < 70; i += 1) {
                  const ang = Math.random() * Math.PI * 2;
                  const sp = 6 + 28 * Math.random();
                  particles.push({
                    x: cx,
                    y: ground - 3,
                    vx: Math.cos(ang) * sp,
                    vy: Math.sin(ang) * sp - 6,
                    life: 0.6 + 0.9 * Math.random(),
                    age: 0,
                    c: i % 5 === 0 ? 6 : 5 * (i % 3 !== 0 ? 1 : 0),
                  });
                }
                api.cue("thud");
                api.lose();
              }
            }
          }
          if (status === "won" && clock - lastBurst > 0.12) {
            lastBurst = clock;
            spawn(
              cx + (Math.random() - 0.5) * 16,
              ground - 1,
              2,
              18,
              -26,
              6 * (Math.random() < 0.5 ? 1 : 0),
              0.9
            );
          }
          islandKeep(particles, (p) => (p.age += dt) < p.life);
          for (const p of particles) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (status === "won" || crashed) p.vy += 30 * dt;
          }
        },
        draw(g, t, status) {
          islandStars(g, t, 30, 0.8 * rows, 5, 0, 1);
          for (const s of stars) islandDot(g, s.x, s.y, 0.12, 0);
          islandCircle(g, 94.08, 9, 5, 0.34, 7);
          for (let i = 0; i < 40; i += 1) {
            const ang = (i / 40) * Math.PI * 2;
            islandDot(g, 94.08 + 9 * Math.cos(ang), 8 + 2.2 * Math.sin(ang), 0.28, 7);
          }
          islandCurve(g, (x) => ground + 1.5 + 0.7 * Math.sin(0.3 * x), 0.3, 7);
          for (let x = 0; x < 112; x += 3) islandDot(g, x, rows - 1, 0.18, 7);
          const px = padX();
          const blink = status === "won" ? Math.floor(6 * t) % 2 === 0 : Math.floor(3 * t) % 2 === 0;
          for (let x = Math.round(px - 12); x <= Math.round(px + 12); x += 1) {
            const on = Math.abs(x - px) <= 9;
            islandDot(g, x, ground, on ? 1 : 0.45, on ? 6 : 0);
            islandDot(g, x, ground + 1, 0.3, 7);
          }
          islandDot(g, px - 12, ground - 1, blink ? 1 : 0.3, 5);
          islandDot(g, px + 12, ground - 1, blink ? 1 : 0.3, 5);
          for (const p of particles) {
            const age = p.age / p.life;
            islandDot(g, p.x, p.y, (1 - age) * 0.95, age < 0.3 ? 6 : p.c);
          }
          if (!crashed) {
            const ry = Math.round(y);
            const safe = vy <= 13;
            islandBitmap(g, ISLAND_GAME_ROCKET, cx - 2, ry, 1, 0);
            islandDot(g, cx, ry + 3, 1, safe ? 8 : 5);
            islandDot(g, cx - 2, ry + 7, 1, 5);
            islandDot(g, cx + 2, ry + 7, 1, 5);
            islandDot(g, cx - 2, ry + 8, 1, 5);
            islandDot(g, cx + 2, ry + 8, 1, 5);
          }
          const gaugeBase = ground - 2;
          const scale36 = 30 / 36;
          for (let k = 0; k < 30; k += 1) {
            islandDot(g, 5, gaugeBase - k, 0.14, 0);
            islandDot(g, 6, gaugeBase - k, 0.14, 0);
            if (k < 30 * fuel) {
              islandDot(g, 5, gaugeBase - k, 0.9, 6);
              islandDot(g, 6, gaugeBase - k, 0.9, 6);
            }
          }
          const fill = 30 * islandClamp(vy / 36);
          for (let k = 0; k < 30; k += 1) {
            islandDot(g, 105, gaugeBase - k, 0.14, 0);
            islandDot(g, 106, gaugeBase - k, 0.14, 0);
            if (k < fill) {
              const red = k < 13 * scale36;
              islandDot(g, 105, gaugeBase - k, 0.9, red ? 8 : 5);
              islandDot(g, 106, gaugeBase - k, 0.9, red ? 8 : 5);
            }
          }
          islandLine(g, 103, gaugeBase - 13 * scale36, 108, gaugeBase - 13 * scale36, 0.9, 0);
        },
      };
    });
  }

  function islandGameFireworks(rows) {
    return islandCreateGame("fireworks", rows, (api) => {
      const rockets = [];
      const particles = [];
      const buildings = [];
      for (let x = 0; x < 112; ) {
        const w = 5 + Math.floor(7 * islandHash(x, 11));
        const h = Math.max(2, Math.round(rows * (0.08 + 0.14 * islandHash(x, 12))));
        buildings.push({ x, w, h });
        x += w;
      }
      const launchY = rows - 11;
      let score = 0;
      let misses = 0;
      let spawn = 0;
      let flash = 0;
      let winTimer = 0;
      let missFlash = 0;
      let burstIndex = 0;
      const burst = (x, y, count, color) => {
        for (let i = 0; i < count; i += 1) {
          const ang = (i / count) * Math.PI * 2 + 0.2 * Math.random();
          const sp = 13 + 15 * Math.random();
          const dim = i % 2 ? 1 : 0.62;
          particles.push({
            x,
            y,
            px: x,
            py: y,
            vx: Math.cos(ang) * sp * dim,
            vy: Math.sin(ang) * sp * dim,
            life: 1.2 + 0.7 * Math.random(),
            age: 0,
            c: Math.random() < 0.18 ? 0 : color,
          });
        }
        flash = 0.14;
      };
      const nextColor = () => 5 + (burstIndex++ % 4);

      return {
        palette: ISLAND_PALETTES.fireworks,
        prompt: "TAP ON THE LINE",
        won: "BOOM",
        lost: "FIZZLED",
        winDim: 0.5,
        reset() {
          rockets.length = 0;
          particles.length = 0;
          score = 0;
          misses = 0;
          spawn = 0.9;
          flash = 0;
          winTimer = 0;
          missFlash = 0;
        },
        down() {
          let target = null;
          for (const r of rockets) {
            if (!r.fizzled && Math.abs(r.y - 24) <= 6) {
              if (!target || Math.abs(r.y - 24) < Math.abs(target.y - 24)) target = r;
            }
          }
          if (!target) {
            misses += 1;
            missFlash = 0.25;
            api.cue("thud");
            if (misses >= 3) api.lose();
            return;
          }
          const perfect = Math.abs(target.y - 24) <= 2.2;
          burst(target.x, target.y, perfect ? 72 : 48, nextColor());
          rockets.splice(rockets.indexOf(target), 1);
          score += 1;
          api.cue(perfect ? "pop" : "tap");
          if (score >= 10) api.win();
        },
        step(dt, status) {
          const playing = status === "playing";
          spawn -= dt;
          if (spawn <= 0 && status !== "lost" && status !== "won") {
            rockets.push({
              x: 18 + 76 * Math.random(),
              y: launchY,
              speed: 26 + 18 * Math.random() + 8 * (score / 10),
              sway: Math.random() * Math.PI * 2,
              fizzled: false,
            });
            spawn = (0.85 + 0.7 * Math.random()) * (1 - (score / 10) * 0.3);
            if (Math.random() < 0.2) spawn = 0.3;
          }
          islandKeep(rockets, (r) => {
            r.y -= r.speed * dt;
            if (!playing) {
              if (r.y <= 24) {
                burst(r.x, r.y, 48, nextColor());
                return false;
              }
              return true;
            }
            if (r.y < 16) {
              for (let i = 0; i < 10; i += 1) {
                particles.push({
                  x: r.x,
                  y: r.y,
                  px: r.x,
                  py: r.y,
                  vx: (Math.random() - 0.5) * 12,
                  vy: 6 * Math.random(),
                  life: 0.5,
                  age: 0,
                  c: 9,
                });
              }
              misses += 1;
              api.cue("thud");
              if (misses >= 3) api.lose();
              return false;
            }
            return true;
          });
          if (status === "won") {
            winTimer -= dt;
            if (winTimer <= 0) {
              winTimer = 0.22;
              burst(14 + 84 * Math.random(), 8 + 22 * Math.random(), 40, nextColor());
            }
          }
          islandKeep(particles, (p) => (p.age += dt) < p.life);
          for (const p of particles) {
            p.px = p.x;
            p.py = p.y;
            p.vy += 15 * dt;
            const damp = Math.exp(-1.25 * dt);
            p.vx *= damp;
            p.vy *= damp;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          }
          if (flash > 0) flash -= dt;
          if (missFlash > 0) missFlash -= dt;
        },
        draw(g, t, status) {
          islandSky(g, t, "night", {
            stars: 20,
            maxY: 0.5 * rows,
            celestial: false,
            clouds: false,
            seed: 7,
          });
          for (const b of buildings) {
            for (let y = rows - b.h; y < rows; y += 1) {
              for (let x = b.x; x < Math.min(112, b.x + b.w); x += 1) islandDot(g, x, y, 0.11, 9);
            }
            for (let x = b.x; x < Math.min(112, b.x + b.w); x += 1) {
              islandDot(g, x, rows - b.h, 0.34, 9);
            }
            for (let y = rows - b.h + 2; y < rows - 1; y += 3) {
              for (let x = b.x + 1; x < b.x + b.w - 1; x += 2) {
                if (islandHash(x, y) < 0.3) islandDot(g, x, y, 0.55, 6);
              }
            }
          }
          const onLine = status === "playing" && rockets.some((r) => Math.abs(r.y - 24) <= 6);
          for (let x = 4; x < 108; x += 2) {
            islandDot(g, x, 24, missFlash > 0 ? 0.7 : 0.2, 5 * (missFlash > 0 ? 1 : 0));
          }
          for (const x of [2, 109]) {
            islandLine(g, x, 18, x, 30, onLine ? 1 : 0.3, 6 * (onLine ? 1 : 0));
            islandDot(g, x + (x < 10 ? 1 : -1), 18, onLine ? 1 : 0.3, 6 * (onLine ? 1 : 0));
            islandDot(g, x + (x < 10 ? 1 : -1), 30, onLine ? 1 : 0.3, 6 * (onLine ? 1 : 0));
          }
          for (const r of rockets) {
            for (let k = 0; k < 5; k += 1) {
              islandDot(
                g,
                r.x + 0.5 * Math.sin(r.sway + (r.y + 2 * k) * 0.35),
                r.y + 1.3 * k,
                0.9 - 0.18 * k,
                k < 2 ? 0 : 6
              );
            }
          }
          for (const p of particles) {
            const a = Math.pow(1 - p.age / p.life, 1.3) * (0.75 + 0.25 * Math.random());
            islandDot(g, p.x, p.y, a, p.c);
            islandDot(g, p.px, p.py, 0.45 * a, p.c);
          }
          if (flash > 0) {
            const last = particles.length ? particles[particles.length - 1] : null;
            islandCircle(
              g,
              last ? last.px : 0,
              last ? last.py : 0,
              (flash / 0.14) * 1.6 + 0.6,
              1,
              0
            );
          }
          for (let k = 0; k < 10; k += 1) {
            islandCircle(g, 6 + 4 * k, 4, 1, k < score ? 0.95 : 0.16, 6 * (k < score ? 1 : 0));
          }
          for (let k = 0; k < 3; k += 1) {
            islandCircle(
              g,
              104 - 5 * k,
              4,
              1.4,
              k < 3 - misses ? 0.95 : 0.14,
              5 * (k < 3 - misses ? 1 : 0)
            );
          }
        },
      };
    });
  }

  const ISLAND_GAME_FACTORIES = {
    horse: islandGameHorse,
    sailboat: islandGameSailboat,
    rocket: islandGameRocket,
    fireworks: islandGameFireworks,
  };

  function islandPaint(ctx, grid, palette, opts) {
    const cols = grid.cols;
    const rows = grid.rows;
    ctx.clearRect(0, 0, opts.cssW, opts.cssH);
    const buckets = [];
    for (let i = 0; i < palette.length * 8; i += 1) buckets.push([]);
    for (let i = 0; i < grid.lum.length; i += 1) {
      const lum = grid.lum[i];
      if (lum < 0.05) continue;
      const level = Math.min(7, Math.round(8 * lum - 0.5));
      if (level < 0) continue;
      const ci = grid.col[i];
      if (ci >= palette.length) continue;
      buckets[ci * 8 + level].push(i);
    }
    for (let ci = 0; ci < palette.length; ci += 1) {
      for (let level = 0; level < 8; level += 1) {
        const list = buckets[ci * 8 + level];
        if (!list.length) continue;
        ctx.globalAlpha = (level + 1) / 8;
        ctx.fillStyle = palette[ci];
        ctx.beginPath();
        for (let k = 0; k < list.length; k += 1) {
          const idx = list[k];
          const px = (opts.offsetX || 0) + ((idx % cols) + 0.5) * opts.pitchX;
          const py = (opts.offsetY || 0) + (Math.floor(idx / cols) + 0.5) * opts.pitchY;
          ctx.moveTo(px + opts.radius, py);
          ctx.arc(px, py, opts.radius, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function islandDraw(dt = 0) {
    if (!islandStage || !islandStrip || !islandFull) return;
    const scene = ISLAND_SCENES[islandSceneIndex];
    const palette = ISLAND_PALETTES[scene];
    const t = prefersReduced ? 0 : islandAnimTime;
    const sctx = islandStrip.getContext("2d");
    if (sctx) {
      const sw = islandStrip.width / islandDpr;
      const sh = islandStrip.height / islandDpr;
      sctx.setTransform(islandDpr, 0, 0, islandDpr, 0, 0);
      const stripGrid = islandGrid(42, 13);
      islandDrawScene(scene, stripGrid, t, islandTimeOfDay);
      islandPaint(sctx, stripGrid, palette, {
        cssW: sw,
        cssH: sh,
        pitchX: islandDp,
        pitchY: islandDp,
        radius: islandDp * 0.38,
        offsetX: (sw - 42 * islandDp) / 2,
        offsetY: (sh - 13 * islandDp) / 2,
      });
    }
    if (islandOpen || islandFullDirty || !islandFullPainted) {
      const fctx = islandFull.getContext("2d");
      if (fctx) {
        const w = islandFull.width / islandDpr;
        const h = islandFull.height / islandDpr;
        fctx.setTransform(islandDpr, 0, 0, islandDpr, 0, 0);
        const fullGrid = islandGrid(112, 51);
        const playing = islandPlaying && islandGame && islandOpen;
        if (playing) {
          islandGame.frame(fullGrid, t, dt);
          if (islandStage.dataset.game !== islandGame.status) {
            islandStage.dataset.game = islandGame.status;
          }
          for (const cue of islandGame.cues) islandPlayCue(cue);
          islandGame.cues.length = 0;
        } else {
          islandDrawScene(scene, fullGrid, t, islandTimeOfDay);
        }
        const fullPalette = playing ? islandGame.palette : palette;
        islandPaint(fctx, fullGrid, fullPalette, {
          cssW: w,
          cssH: h,
          pitchX: w / 112,
          pitchY: h / 51,
          radius: islandDp * 0.38,
          offsetX: 0,
          offsetY: 0,
        });
      }
      islandFullDirty = false;
      islandFullPainted = true;
    }
  }

  function islandLayout() {
    if (!islandStage || !islandStrip || !islandFull) return;
    const w = islandStage.clientWidth;
    const h = islandStage.clientHeight;
    if (w < 2 || h < 2) return;
    islandDpr = Math.min(window.devicePixelRatio || 1, 2);
    islandDp = w / 112;
    islandStage.style.setProperty("--dp", islandDp + "px");
    const sw = islandDp * 44.71;
    const sh = islandDp * 13.44;
    islandStrip.width = Math.max(1, Math.round(sw * islandDpr));
    islandStrip.height = Math.max(1, Math.round(sh * islandDpr));
    islandFull.width = Math.max(1, Math.round(w * islandDpr));
    islandFull.height = Math.max(1, Math.round(h * islandDpr));
    islandFullDirty = true;
    islandDraw();
  }

  function islandLoop(now) {
    islandRaf = 0;
    if (!island || prefersReduced) return;
    islandRaf = window.requestAnimationFrame(islandLoop);
    if (document.hidden) {
      islandLast = now;
      return;
    }
    if (!islandLast) islandLast = now;
    const dt = Math.min(0.1, (now - islandLast) / 1000);
    islandLast = now;
    islandAnimTime += dt;
    if (now - islandLastDraw >= 1000 / 12 - 2) {
      const frameDt = islandLastDraw ? Math.min(0.1, (now - islandLastDraw) / 1000) : 0;
      islandLastDraw = now;
      islandDraw(frameDt);
    }
  }

  function islandStart() {
    if (prefersReduced || islandRaf) return;
    islandLast = 0;
    islandRaf = window.requestAnimationFrame(islandLoop);
  }

  function islandUpdateClock() {
    if (!islandStage) return;
    const now = new Date();
    let timeText = "";
    let hour24 = now.getHours();
    if (islandTimeFmt && islandHourFmt) {
      timeText = islandTimeFmt.format(now).replace(/\u202f/g, " ").replace(/\s+/g, " ");
      hour24 = parseInt(islandHourFmt.format(now), 10) || 0;
    } else {
      const h = now.getHours();
      timeText = `${h % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
    }
    let timeOfDay = "night";
    if (hour24 >= 5 && hour24 < 8) timeOfDay = "dawn";
    else if (hour24 >= 8 && hour24 < 17) timeOfDay = "day";
    else if (hour24 >= 17 && hour24 < 20) timeOfDay = "dusk";
    let greeting = "Good night";
    if (timeOfDay === "dawn") greeting = "Good morning";
    else if (timeOfDay === "day") greeting = hour24 < 12 ? "Good morning" : "Good afternoon";
    else if (timeOfDay === "dusk") greeting = "Good evening";
    if (islandTimeOfDay !== timeOfDay) {
      islandTimeOfDay = timeOfDay;
      islandStage.setAttribute("data-time", timeOfDay);
      islandFullDirty = true;
    }
    if (islandGreeting) islandGreeting.textContent = greeting;
    if (islandTimeEl) {
      islandTimeEl.textContent = timeText;
      islandTimeEl.setAttribute("datetime", `${String(hour24).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    }
    if (islandHourHand) {
      islandHourHand.style.transform = `rotate(${(hour24 % 12) * 30 + now.getMinutes() * 0.5}deg)`;
    }
    if (islandMinuteHand) {
      islandMinuteHand.style.transform = `rotate(${now.getMinutes() * 6}deg)`;
    }
    islandDraw();
  }

  function islandRestartSceneTimer() {
    if (islandSceneTimer) window.clearInterval(islandSceneTimer);
    islandSceneTimer = 0;
    if (prefersReduced) return;
    islandSceneTimer = window.setInterval(() => {
      if (islandOpen || document.hidden) return;
      islandSetScene(islandSceneIndex + 1, false);
    }, 7000);
  }

  function islandPlayCue(name) {
    const map = {
      press: "press",
      whoosh: "flick",
      swap: "select",
      pop: "pop",
      tap: "tap",
      land: "release",
      thud: "thud",
      success: "toggleOn",
      error: "close",
    };
    const sound = map[name];
    if (sound) playSound(sound, 0.85);
  }

  function islandStartGame() {
    if (!islandStage || !islandOpen || islandPlaying) return;
    const scene = ISLAND_SCENES[islandSceneIndex];
    const factory = ISLAND_GAME_FACTORIES[scene];
    if (!factory) return;
    islandGame = factory(51);
    islandGameKey = scene;
    islandPlaying = true;
    islandStage.setAttribute("data-playing", "true");
    islandStage.dataset.game = islandGame.status;
    if (islandQuit) islandQuit.hidden = false;
    islandFullDirty = true;
    islandDraw();
    islandStart();
  }

  function islandQuitGame() {
    if (!islandStage || (!islandPlaying && !islandGame)) return;
    islandPlaying = false;
    islandGame = null;
    islandGameKey = "";
    islandStage.removeAttribute("data-playing");
    delete islandStage.dataset.game;
    if (islandQuit) islandQuit.hidden = true;
    islandFullDirty = true;
    islandDraw();
  }

  function islandSetScene(index, resetTimer) {
    if (!islandStage) return;
    if (islandPlaying) islandQuitGame();
    islandSceneIndex =
      ((index % ISLAND_SCENES.length) + ISLAND_SCENES.length) % ISLAND_SCENES.length;
    const scene = ISLAND_SCENES[islandSceneIndex];
    islandStage.setAttribute("data-scene", scene);
    if (islandPlay) islandPlay.setAttribute("aria-label", "Play the " + scene + " game");
    islandAnimTime = 0;
    islandFullDirty = true;
    islandDraw();
    if (resetTimer) islandRestartSceneTimer();
  }

  function setIsland(open, returnFocus) {
    if (!island || !islandStage || !islandPill) return;
    if (open === islandOpen) return;
    if (!open && islandPlaying) islandQuitGame();
    islandOpen = open;
    islandStage.setAttribute("data-open", open ? "true" : "false");
    island.setAttribute("data-open", open ? "true" : "false");
    island.setAttribute("data-cursor", open ? "Play, or tap away" : "Tap for games");
    islandPill.setAttribute("aria-expanded", open ? "true" : "false");
    islandPill.setAttribute("aria-label", open ? "Close dot display" : "Open dot display");
    if (islandOrb) {
      islandOrb.setAttribute("aria-label", open ? "Close dot display" : "Open dot display");
    }
    if (islandControls) {
      islandControls.setAttribute("aria-hidden", open ? "false" : "true");
      if (open) islandControls.removeAttribute("inert");
      else islandControls.setAttribute("inert", "");
    }
    if (open) {
      if (typeof setMenu === "function" && menuOpen) setMenu(false);
      playSound("open");
      islandFullDirty = true;
      islandDraw();
      if (returnFocus === "pill" || returnFocus === true) {
        window.setTimeout(() => {
          if (islandOpen && islandPill) islandPill.focus({ preventScroll: true });
        }, 40);
      }
    } else {
      playSound("close");
      if (returnFocus !== false) islandPill.focus({ preventScroll: true });
      islandRestartSceneTimer();
    }
    islandStart();
  }

  if (island && islandStage && islandPill) {
    islandPill.addEventListener("click", () => {
      if (islandPlaying) return;
      setIsland(!islandOpen, false);
    });
    if (islandOrb) {
      islandOrb.addEventListener("click", () => {
        setIsland(true, "pill");
      });
    }
    if (islandPrev) {
      islandPrev.addEventListener("click", (event) => {
        event.stopPropagation();
        playSound("tap", 0.7);
        islandSetScene(islandSceneIndex - 1, true);
      });
    }
    if (islandPlay) {
      islandPlay.addEventListener("click", (event) => {
        event.stopPropagation();
        if (!islandOpen || islandPlaying) return;
        playSound("tap", 0.7);
        islandStartGame();
      });
    }
    if (islandQuit) {
      islandQuit.addEventListener("click", (event) => {
        event.stopPropagation();
        playSound("tap", 0.7);
        islandQuitGame();
      });
    }
    const islandGamePress = (down) => {
      if (!islandPlaying || !islandGame) return;
      islandGame.press(down);
      islandDraw(0);
    };
    islandPill.addEventListener("pointerdown", (event) => {
      if (!islandPlaying) return;
      event.preventDefault();
      islandGamePress(true);
    });
    islandPill.addEventListener("pointerup", () => islandGamePress(false));
    islandPill.addEventListener("pointerleave", () => islandGamePress(false));
    islandPill.addEventListener("pointercancel", () => islandGamePress(false));
    document.addEventListener("pointerdown", (event) => {
      if (!islandOpen) return;
      if (event.target instanceof Node && !island.contains(event.target)) {
        setIsland(false, false);
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (islandPlaying) {
          event.preventDefault();
          islandQuitGame();
          return;
        }
        if (islandOpen) {
          event.preventDefault();
          setIsland(false);
        }
        return;
      }
      if (!islandPlaying) return;
      if (event.code !== "Space" && event.code !== "ArrowUp" && event.code !== "Enter") return;
      if (event.target instanceof HTMLElement && event.target.closest("[data-game-exit]")) return;
      event.preventDefault();
      if (event.repeat) return;
      islandGamePress(true);
    });
    document.addEventListener("keyup", (event) => {
      if (!islandPlaying) return;
      if (event.code !== "Space" && event.code !== "ArrowUp" && event.code !== "Enter") return;
      if (event.target instanceof HTMLElement && event.target.closest("[data-game-exit]")) return;
      event.preventDefault();
      islandGamePress(false);
    });
    window.addEventListener("resize", islandLayout);
    if ("ResizeObserver" in window) {
      const islandResizeObserver = new ResizeObserver(() => islandLayout());
      islandResizeObserver.observe(islandStage);
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        islandLast = 0;
        islandStart();
      }
    });
    islandUpdateClock();
    islandLayout();
    islandRestartSceneTimer();
    islandStart();
    islandClockTimer = window.setInterval(islandUpdateClock, 15000);
  }

  /* Lagos clock */

  const clockEls = Array.from(document.querySelectorAll("[data-lagos-time]"));
  if (clockEls.length) {
    let formatter;
    try {
      formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: "Africa/Lagos",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    } catch (_) {
      formatter = null;
    }

    const tickClock = () => {
      if (!formatter) return;
      const text = formatter.format(new Date()).replace(/\s+/g, "").toLowerCase();
      clockEls.forEach((el) => {
        el.textContent = text;
        const wrap = el.closest(".clock");
        if (wrap) wrap.classList.add("is-ready");
      });
    };

    const scheduleClock = () => {
      const delay = 60000 - (Date.now() % 60000) + 40;
      window.setTimeout(() => {
        tickClock();
        scheduleClock();
      }, delay);
    };

    tickClock();
    scheduleClock();
  }

  /* Scroll reveal */

  const revealEls = Array.from(document.querySelectorAll("[data-reveal]"));
  if (revealEls.length) {
    revealEls.forEach((el) => {
      if (el.getAttribute("data-reveal") === "children") {
        Array.from(el.children).forEach((child, index) => {
          child.style.setProperty("--reveal-i", String(index));
        });
      }
    });

    if (prefersReduced || !("IntersectionObserver" in window)) {
      revealEls.forEach((el) => el.classList.add("is-visible"));
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -6% 0px" }
      );

      revealEls.forEach((el) => observer.observe(el));

      // Safety nets: show anything already on screen, then everything after a while.
      window.setTimeout(() => {
        revealEls.forEach((el) => {
          if (el.getBoundingClientRect().top < window.innerHeight) {
            el.classList.add("is-visible");
          }
        });
      }, 900);
      window.setTimeout(() => {
        revealEls.forEach((el) => el.classList.add("is-visible"));
      }, 6000);
    }
  }

  /* Cover videos */

  const coverVideos = Array.from(document.querySelectorAll("[data-cover-video]"));
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  let coverMotion = !prefersReduced && !motionQuery.matches && !saveData;

  function playVideo(video) {
    if (!video || !coverMotion) return;
    video.muted = true;
    const attempt = video.play();
    if (attempt && typeof attempt.catch === "function") {
      attempt.catch(() => {});
    }
  }

  function pauseVideo(video) {
    if (!video) return;
    if (!video.paused) video.pause();
  }

  if (coverVideos.length) {
    coverVideos.forEach((video) => {
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
    });

    if (coverMotion && "IntersectionObserver" in window) {
      const coverObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) playVideo(entry.target);
            else pauseVideo(entry.target);
          });
        },
        { threshold: 0.2, rootMargin: "80px 0px" }
      );
      coverVideos.forEach((video) => coverObserver.observe(video));
    } else if (coverMotion) {
      coverVideos.forEach(playVideo);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        coverVideos.forEach(pauseVideo);
      } else {
        coverVideos.forEach((video) => {
          const rect = video.getBoundingClientRect();
          if (rect.bottom > 0 && rect.top < window.innerHeight) playVideo(video);
        });
      }
    });
  }

  if (motionQuery.addEventListener) {
    motionQuery.addEventListener("change", (event) => {
      coverMotion = !event.matches && !saveData;
      if (!coverMotion) coverVideos.forEach(pauseVideo);
    });
  }

    /* Hero standby monitor */

  const standby = document.querySelector("[data-hero-standby]");
  const standbyBtn = document.querySelector("[data-hero-next]");
  if (standby) {
    const inlineRoot = standby.closest(".hero-inline");
    const monitorEl = standby.closest("[data-hero-monitor]");
    const rotatorEl = standby.closest("[data-hero-rotator]");
    const screenEl = standby.parentElement;
    const pagesWrap = standby.querySelector("[data-hero-pages]");
    const facesWrap = standby.querySelector("[data-hero-faces]");
    const photoLayer = standby.querySelector("[data-hero-photos-layer]");
    const dotsEl = standby.querySelector("[data-hero-dots]");
    const timeEl = standby.querySelector("[data-hero-time]");
    const dateEl = standby.querySelector("[data-hero-date]");
    const hourHand = standby.querySelector("[data-hero-hour]");
    const minuteHand = standby.querySelector("[data-hero-minute]");
    const secondHand = standby.querySelector("[data-hero-second]");
    const widgetHour = standby.querySelector("[data-hero-widget-hour]");
    const widgetMinute = standby.querySelector("[data-hero-widget-minute]");
    const widgetSecond = standby.querySelector("[data-hero-widget-second]");
    const weekdayEl = standby.querySelector("[data-hero-weekday]");
    const dayEl = standby.querySelector("[data-hero-day]");
    const monthEl = standby.querySelector("[data-hero-month]");
    const calGridEl = standby.querySelector("[data-hero-cal-grid]");
    const batteryPctEl = standby.querySelector("[data-hero-battery-pct]");
    const batteryRingEl = standby.querySelector("[data-hero-battery-ring]");

    const pageEls = {};
    Array.from(standby.querySelectorAll("[data-hero-page]")).forEach((el) => {
      pageEls[el.getAttribute("data-hero-page")] = el;
    });
    const faceEls = Array.from(standby.querySelectorAll("[data-hero-face]"));
    const stackEls = Array.from(standby.querySelectorAll("[data-hero-stack]"));
    const stackDotEls = Array.from(standby.querySelectorAll("[data-hero-stack-dots]"));

    const MONTH_NAMES = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];
    const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    let localFormat = null;
    try {
      localFormat = new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      });
    } catch (_) {
      localFormat = null;
    }

    const readLocal = () => {
      const now = new Date();
      if (localFormat) {
        const parts = localFormat.formatToParts(now);
        const map = {};
        parts.forEach((part) => {
          map[part.type] = part.value;
        });
        const day = parseInt(map.day, 10) || now.getDate();
        const hour = (parseInt(map.hour, 10) || 0) % 24;
        const minute = parseInt(map.minute, 10) || 0;
        const second = parseInt(map.second, 10) || 0;
        const month = map.month || MONTH_NAMES[now.getMonth()];
        const weekday = map.weekday || DAY_NAMES[now.getDay()];
        return {
          day: day,
          h: hour,
          m: minute,
          s: second,
          month: month,
          monthIndex: Math.max(0, MONTH_NAMES.indexOf(month)),
          year: parseInt(map.year, 10) || now.getFullYear(),
          weekday: weekday,
          weekdayShort: weekday.slice(0, 3),
          ms: now.getMilliseconds(),
        };
      }
      return {
        day: now.getDate(),
        h: now.getHours(),
        m: now.getMinutes(),
        s: now.getSeconds(),
        month: MONTH_NAMES[now.getMonth()],
        monthIndex: now.getMonth(),
        year: now.getFullYear(),
        weekday: DAY_NAMES[now.getDay()],
        weekdayShort: DAY_NAMES[now.getDay()].slice(0, 3),
        ms: now.getMilliseconds(),
      };
    };

    /* Photos are opt-in: add real images as a JSON list in data-hero-photos. */
    let photoSources = [];
    try {
      const rawPhotos = JSON.parse(standby.getAttribute("data-hero-photos") || "[]");
      if (Array.isArray(rawPhotos)) {
        photoSources = rawPhotos
          .map((photo) => (typeof photo === "string" ? photo : photo && photo.src))
          .filter(Boolean);
      }
    } catch (_) {
      photoSources = [];
    }

    if (photoLayer && photoSources.length) {
      photoSources.forEach((src) => {
        const slide = document.createElement("span");
        slide.className = "hero-standby-photo";
        const img = document.createElement("img");
        img.src = src;
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        const shade = document.createElement("span");
        shade.className = "hero-standby-photo-shade";
        const stamp = document.createElement("span");
        stamp.className = "hero-standby-photo-stamp";
        const ptime = document.createElement("span");
        ptime.className = "hero-standby-photo-time";
        ptime.setAttribute("data-hero-photo-time", "");
        const pdate = document.createElement("span");
        pdate.className = "hero-standby-photo-date";
        pdate.setAttribute("data-hero-photo-date", "");
        stamp.append(ptime, pdate);
        slide.append(img, shade, stamp);
        photoLayer.appendChild(slide);
      });
    }

    const photoEls = photoLayer ? Array.from(photoLayer.children) : [];
    const hasPhotos = photoEls.length > 0;
    const pageOrder = hasPhotos ? ["widgets", "photos", "clock"] : ["widgets", "clock"];

    if (!hasPhotos && pageEls.photos) {
      pageEls.photos.style.display = "none";
    }
    if (pagesWrap) {
      pagesWrap.style.width = pageOrder.length * 100 + "%";
      pageOrder.forEach((name) => {
        const el = pageEls[name];
        if (!el) return;
        el.style.display = "block";
        el.style.width = 100 / pageOrder.length + "%";
      });
    }

    const dotEls = [];
    if (dotsEl) {
      dotsEl.textContent = "";
      pageOrder.forEach(() => {
        const dot = document.createElement("span");
        dotsEl.appendChild(dot);
        dotEls.push(dot);
      });
    }

    let currentPage = "clock";
    let pageIndex = Math.max(0, pageOrder.indexOf("clock"));
    let faceIndex = 0;
    let stackIndex = [0, 0];
    let photoOffset = 0;
    let photoIndex = 0;
    let photoAutoTimer = 0;
    let autoTimer = 0;
    let hovered = false;
    let battery = 64;
    let batteryTimer = 0;
    let monitorVisible = true;

    const setAxisTransform = (el, axis, pct, animate) => {
      if (!el) return;
      el.style.transition = animate ? "" : "none";
      el.style.transform = axis === "x"
        ? `translate3d(${pct}%, 0, 0)`
        : `translate3d(0, ${pct}%, 0)`;
    };

    const clearAuto = () => {
      if (autoTimer) {
        window.clearTimeout(autoTimer);
        autoTimer = 0;
      }
    };
    const clearPhotoAuto = () => {
      if (photoAutoTimer) {
        window.clearTimeout(photoAutoTimer);
        photoAutoTimer = 0;
      }
    };
    const autoPaused = () => document.hidden || !coverMotion;

    const updateAria = () => {
      if (!standbyBtn) return;
      const faceName = faceEls[faceIndex] ? faceEls[faceIndex].getAttribute("data-hero-face") : "tall";
      const faceLabel = currentPage === "clock" ? ", " + faceName + " face" : "";
      standbyBtn.setAttribute(
        "aria-label",
        "StandBy, " + currentPage + faceLabel + ". Charging, " + battery + "%. Arrow keys change the page and the face."
      );
    };

    const BATTERY_RING = 251.3274;
    const updateBattery = () => {
      if (batteryPctEl) batteryPctEl.textContent = battery + "%";
      if (batteryRingEl) batteryRingEl.style.strokeDashoffset = String(BATTERY_RING * (1 - battery / 100));
      updateAria();
    };
    const stopBattery = () => {
      if (batteryTimer) {
        window.clearInterval(batteryTimer);
        batteryTimer = 0;
      }
    };
    const startBattery = () => {
      stopBattery();
      if (document.hidden || !monitorVisible || battery >= 100) return;
      batteryTimer = window.setInterval(() => {
        if (document.hidden || !monitorVisible) return;
        battery = Math.min(100, battery + 1);
        updateBattery();
        if (battery >= 100) stopBattery();
      }, 15000);
    };

    const setPhoto = () => {
      if (!photoEls.length) return;
      const total = photoEls.length;
      const active = (((photoOffset + photoIndex) % total) + total) % total;
      photoEls.forEach((el, index) => el.classList.toggle("is-visible", index === active));
    };

    const schedulePhotoAuto = () => {
      clearPhotoAuto();
      if (!hasPhotos || photoEls.length < 2 || currentPage !== "photos" || document.hidden || !coverMotion) return;
      photoAutoTimer = window.setTimeout(() => {
        if (currentPage === "photos") {
          photoIndex += 1;
          setPhoto();
          schedulePhotoAuto();
        }
      }, 9000);
    };

    const scheduleAuto = () => {
      clearAuto();
      if (autoPaused()) return;
      if (currentPage === "clock") {
        autoTimer = window.setTimeout(() => {
          setPage(hasPhotos ? "photos" : "widgets", true);
        }, 12000);
      } else if (currentPage === "photos") {
        autoTimer = window.setTimeout(() => {
          photoIndex = 0;
          photoOffset = (photoOffset + 1) % photoEls.length;
          setPage("clock", true);
        }, 8000);
      } else {
        autoTimer = window.setTimeout(() => {
          setPage("clock", true);
        }, 12000);
      }
    };

    function setPage(name, animate) {
      if (!pageOrder.includes(name)) return;
      currentPage = name;
      pageIndex = pageOrder.indexOf(name);
      standby.setAttribute("data-page", name);
      setAxisTransform(pagesWrap, "x", -(pageIndex * 100) / pageOrder.length, animate);
      pageOrder.forEach((pageName, index) => {
        if (pageEls[pageName]) {
          pageEls[pageName].setAttribute("aria-hidden", pageName === name ? "false" : "true");
        }
        if (dotEls[index]) dotEls[index].classList.toggle("is-active", index === pageIndex);
      });
      if (name === "photos") setPhoto();
      updateAria();
      scheduleAuto();
      schedulePhotoAuto();
    }

    function setFace(index, animate) {
      const total = faceEls.length || 1;
      faceIndex = Math.max(0, Math.min(total - 1, index));
      setAxisTransform(facesWrap, "y", -(faceIndex * 100) / total, animate);
      const faceName = faceEls[faceIndex] ? faceEls[faceIndex].getAttribute("data-hero-face") : "tall";
      standby.setAttribute("data-face", faceName);
      faceEls.forEach((el, i) => el.classList.toggle("is-active", i === faceIndex));
      updateAria();
    }

    function setStack(col, index, animate) {
      const stack = stackEls[col];
      if (!stack) return;
      const total = stack.children.length || 1;
      stackIndex[col] = Math.max(0, Math.min(total - 1, index));
      setAxisTransform(stack, "y", -(stackIndex[col] * 100) / total, animate);
      const dots = stackDotEls[col];
      if (dots) {
        Array.from(dots.children).forEach((dot, i) => dot.classList.toggle("is-active", i === stackIndex[col]));
      }
    }

    let calKey = "";
    const updateCalendar = (t) => {
      if (!calGridEl) return;
      const key = t.year + "-" + t.monthIndex;
      if (key !== calKey) {
        calKey = key;
        const firstDow = new Date(Date.UTC(t.year, t.monthIndex, 1)).getUTCDay();
        const offset = (firstDow + 6) % 7;
        const daysInMonth = new Date(Date.UTC(t.year, t.monthIndex + 1, 0)).getUTCDate();
        let html = '<span class="is-head">M</span><span class="is-head">T</span><span class="is-head">W</span><span class="is-head">T</span><span class="is-head">F</span><span class="is-head">S</span><span class="is-head">S</span>';
        for (let i = 0; i < offset; i++) html += "<span></span>";
        for (let d = 1; d <= daysInMonth; d++) html += '<span data-cal-day="' + d + '">' + d + "</span>";
        calGridEl.innerHTML = html;
      }
      Array.from(calGridEl.querySelectorAll("[data-cal-day]")).forEach((cell) => {
        cell.classList.toggle("is-today", parseInt(cell.getAttribute("data-cal-day"), 10) === t.day);
      });
    };

    const updateClock = () => {
      const t = readLocal();
      const hour12 = t.h % 12 === 0 ? 12 : t.h % 12;
      const timeText = hour12 + ":" + String(t.m).padStart(2, "0");
      if (timeEl) timeEl.textContent = timeText;
      if (dateEl) dateEl.textContent = t.weekdayShort.toUpperCase() + " " + t.day;

      standby.querySelectorAll("[data-hero-photo-time]").forEach((el) => {
        el.textContent = timeText;
      });
      standby.querySelectorAll("[data-hero-photo-date]").forEach((el) => {
        el.textContent = t.weekday + ", " + t.month + " " + t.day;
      });

      const hourDeg = (t.h % 12) * 30 + t.m * 0.5;
      const minuteDeg = t.m * 6;
      const secondDeg = t.s * 6;
      [hourHand, widgetHour].forEach((el) => {
        if (el) el.setAttribute("transform", "rotate(" + hourDeg + ")");
      });
      [minuteHand, widgetMinute].forEach((el) => {
        if (el) el.setAttribute("transform", "rotate(" + minuteDeg + ")");
      });
      [secondHand, widgetSecond].forEach((el) => {
        if (!el) return;
        el.setAttribute("transform", "rotate(" + secondDeg + ")");
        el.style.animationDelay = -(t.s + t.ms / 1000) + "s";
      });

      if (weekdayEl) weekdayEl.textContent = t.weekday;
      if (dayEl) dayEl.textContent = String(t.day);
      if (monthEl) monthEl.textContent = t.month.toUpperCase();
      updateCalendar(t);
    };

    updateClock();
    const scheduleTick = () => {
      const delay = 1000 - (Date.now() % 1000) + 5;
      window.setTimeout(() => {
        updateClock();
        scheduleTick();
      }, delay);
    };
    scheduleTick();

    /* Interaction: spin and tilt the device, swipe pages, faces and widgets. */

    let drag = null;
    let spin = null;
    let lastSpinTap = null;

    const DEFAULT_YAW = 25.3;
    const DEFAULT_PITCH = 16.75;
    const SWAY_DEG = 14;
    const SWAY_CYCLE = (Math.PI * 2) / 9;
    const CLICK_SLOP = 6;

    let cameraYaw = DEFAULT_YAW;
    let cameraPitch = DEFAULT_PITCH;
    let spinVel = 0;
    let spinHeld = false;
    let springing = false;
    let swayH = 1;
    let swayClock = 0;
    let swayEnd = (Math.PI * 2) / SWAY_CYCLE;
    let cameraRaf = 0;
    let cameraLast = 0;
    let showingBack = false;

    const monitorMotion = () => !motionQuery.matches;
    const nextSwayEnd = () => {
      const period = (Math.PI * 2) / SWAY_CYCLE;
      swayEnd = Math.max(swayEnd, (Math.floor(swayClock / period + 1e-6) + 1) * period);
    };

    const applyCamera = () => {
      if (!rotatorEl) return;
      const totalYaw = cameraYaw;
      const rx = -(cameraPitch - DEFAULT_PITCH);
      const ry = -(totalYaw - DEFAULT_YAW);
      rotatorEl.style.transform =
        "perspective(600px) rotateX(" + rx.toFixed(3) + "deg) rotateY(" + ry.toFixed(3) + "deg)";
      const face = Math.cos((ry * Math.PI) / 180) * Math.cos((rx * Math.PI) / 180);
      const back = face <= 0.001;
      if (back !== showingBack) {
        showingBack = back;
        rotatorEl.classList.toggle("is-back", back);
      }
    };

    const cameraFrame = (now) => {
      cameraRaf = 0;
      if (document.hidden) {
        cameraLast = 0;
        return;
      }
      const dt = cameraLast ? Math.min(0.034, (now - cameraLast) / 1000) : 1 / 60;
      cameraLast = now;
      let active = false;

      if (springing) {
        active = true;
        if (!monitorMotion()) {
          cameraYaw = DEFAULT_YAW;
          cameraPitch = DEFAULT_PITCH;
          spinVel = 0;
          springing = false;
          swayH = 0;
          swayClock = 0;
          active = false;
        } else {
          const targetYaw = DEFAULT_YAW + 360 * Math.round((cameraYaw - DEFAULT_YAW) / 360);
          spinVel += (-81 * (cameraYaw - targetYaw) - 18 * spinVel) * dt;
          cameraYaw += spinVel * dt;
          cameraPitch += (DEFAULT_PITCH - cameraPitch) * (1 - Math.exp(-dt / 0.12));
          if (
            Math.abs(cameraYaw - targetYaw) < 0.05 &&
            Math.abs(spinVel) < 0.5 &&
            Math.abs(cameraPitch - DEFAULT_PITCH) < 0.05
          ) {
            cameraYaw = targetYaw;
            cameraPitch = DEFAULT_PITCH;
            spinVel = 0;
            springing = false;
          }
        }
      } else if (!spinHeld) {
        if (spinVel !== 0) {
          active = true;
          if (!monitorMotion()) {
            spinVel = 0;
          } else {
            cameraYaw += spinVel * dt;
            spinVel *= Math.exp(-dt / 0.5);
            if (Math.abs(spinVel) < 0.5) spinVel = 0;
          }
        } else if (monitorMotion() && monitorVisible && swayClock < swayEnd) {
          const targetH = hovered ? 0 : 1;
          swayH += (targetH - swayH) * (1 - Math.exp(-dt / 0.25));
          if (Math.abs(targetH - swayH) < 0.002) swayH = targetH;
          const step = dt * swayH;
          swayClock = Math.min(swayEnd, swayClock + step);
          cameraYaw += SWAY_DEG * SWAY_CYCLE * Math.cos(SWAY_CYCLE * swayClock) * step;
          active = swayClock < swayEnd || Math.abs(targetH - swayH) >= 0.002;
        }
      }

      applyCamera();
      if (active && !spinHeld) {
        cameraRaf = window.requestAnimationFrame(cameraFrame);
      } else {
        cameraLast = 0;
      }
    };

    const startCamera = () => {
      if (cameraRaf || !rotatorEl || document.hidden) return;
      cameraLast = 0;
      cameraRaf = window.requestAnimationFrame(cameraFrame);
    };

    const stopCamera = () => {
      if (cameraRaf) {
        window.cancelAnimationFrame(cameraRaf);
        cameraRaf = 0;
      }
      cameraLast = 0;
    };

    const makeSwipe = (axis, col) => {
      const rect = standby.getBoundingClientRect();
      if (axis === "x") {
        if (!pagesWrap || pageOrder.length < 2) return null;
        const cell = rect.width;
        return {
          el: pagesWrap,
          axis: axis,
          count: pageOrder.length,
          idx: pageIndex,
          cell: cell,
          base: -pageIndex * cell,
          total: pageOrder.length * cell,
          commit: (target) => setPage(pageOrder[target], true),
        };
      }
      if (currentPage === "clock") {
        if (!facesWrap || faceEls.length < 2) return null;
        const cell = rect.height;
        return {
          el: facesWrap,
          axis: axis,
          count: faceEls.length,
          idx: faceIndex,
          cell: cell,
          base: -faceIndex * cell,
          total: faceEls.length * cell,
          commit: (target) => setFace(target, true),
        };
      }
      if (currentPage === "widgets") {
        const stack = stackEls[col];
        if (!stack) return null;
        const viewport = stack.parentElement;
        const cell = viewport ? viewport.getBoundingClientRect().height : rect.height;
        if (!cell) return null;
        const count = stack.children.length || 1;
        const idx = stackIndex[col];
        return {
          el: stack,
          axis: axis,
          count: count,
          idx: idx,
          cell: cell,
          base: -idx * cell,
          total: count * cell,
          commit: (target) => setStack(col, target, true),
        };
      }
      if (currentPage === "photos") {
        return { el: null, axis: axis, photo: true, cell: rect.height };
      }
      return null;
    };

    const applyLiveDrag = (sw, delta) => {
      if (!sw || !sw.el) return;
      const raw = sw.base + delta;
      const minAbs = -(sw.count - 1) * sw.cell;
      const clamped = raw > 0 ? raw * 0.3 : raw < minAbs ? minAbs + (raw - minAbs) * 0.3 : raw;
      setAxisTransform(sw.el, sw.axis, (clamped / sw.total) * 100, false);
    };

    if (standbyBtn) {
      const cursorLabel = () => (inlineRoot && inlineRoot.classList.contains("is-open") ? "Spin it, or click away" : "Click or spin");
      let cursorTag = null;
      const ensureCursorTag = () => {
        if (cursorTag) return cursorTag;
        cursorTag = document.createElement("span");
        cursorTag.className = "hero-cursor-tag";
        cursorTag.setAttribute("aria-hidden", "true");
        cursorTag.textContent = cursorLabel();
        document.body.appendChild(cursorTag);
        return cursorTag;
      };
      const syncCursorLabel = () => {
        const label = cursorLabel();
        standbyBtn.setAttribute("data-cursor", label);
        if (cursorTag) cursorTag.textContent = label;
      };
      const showCursorTag = (event) => {
        if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
        const tag = ensureCursorTag();
        tag.textContent = cursorLabel();
        const x = Math.min(window.innerWidth - tag.offsetWidth - 6, event.clientX + 11);
        const y = Math.min(window.innerHeight - 30, event.clientY + 15);
        tag.style.transform = "translate3d(" + Math.max(4, x) + "px, " + Math.max(4, y) + "px, 0)";
        tag.classList.add("is-visible");
      };
      const hideCursorTag = () => {
        if (cursorTag) cursorTag.classList.remove("is-visible");
      };
      syncCursorLabel();
      if (inlineRoot && "MutationObserver" in window) {
        new MutationObserver(syncCursorLabel).observe(inlineRoot, { attributes: true, attributeFilter: ["class"] });
      }
      standbyBtn.addEventListener("pointerenter", showCursorTag);
      standbyBtn.addEventListener("pointermove", showCursorTag);
      standbyBtn.addEventListener("pointerleave", hideCursorTag);
      window.addEventListener("blur", hideCursorTag);

      standbyBtn.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const targetEl = event.target instanceof Element ? event.target : null;
        const onScreen = !!(targetEl && targetEl.closest(".hero-monitor-screen"));
        const rect = standby.getBoundingClientRect();
        const now = performance.now();

        if (onScreen) {
          lastSpinTap = null;
          drag = {
            id: event.pointerId,
            x0: event.clientX,
            y0: event.clientY,
            t: now,
            last: null,
            v: 0,
            axis: "",
            sw: null,
            target: event.target,
            col: event.clientX < rect.left + rect.width / 2 ? 0 : 1,
          };
          return;
        }

        if (!monitorEl) return;
        event.preventDefault();

        if (
          lastSpinTap &&
          now - lastSpinTap.t < 500 &&
          Math.hypot(event.clientX - lastSpinTap.x, event.clientY - lastSpinTap.y) < 14
        ) {
          lastSpinTap = null;
          stopCamera();
          spin = null;
          spinHeld = false;
          spinVel = 0;
          if (inlineRoot) inlineRoot.classList.remove("is-spinning");
          if (!monitorMotion()) {
            cameraYaw = DEFAULT_YAW;
            cameraPitch = DEFAULT_PITCH;
            springing = false;
            applyCamera();
          } else {
            springing = true;
            startCamera();
          }
          return;
        }
        lastSpinTap = { t: now, x: event.clientX, y: event.clientY };

        stopCamera();
        springing = false;
        spinVel = 0;
        spinHeld = true;
        const monitorWidth = monitorEl.getBoundingClientRect().width || 1;
        spin = {
          id: event.pointerId,
          x0: event.clientX,
          y0: event.clientY,
          yaw0: cameraYaw,
          pitch0: cameraPitch,
          t: now,
          lx: event.clientX,
          ly: event.clientY,
          downT: now,
          vy: 0,
          moved: 0,
          scale: 300 / monitorWidth,
        };
        if (inlineRoot) inlineRoot.classList.add("is-spinning");
      });

      const endDrag = (event) => {
        if (!drag || event.pointerId !== drag.id) return;
        const current = drag;
        drag = null;
        if (!current.axis) {
          const inline = standbyBtn.closest(".hero-inline");
          if (inline && Math.hypot(event.clientX - current.x0, event.clientY - current.y0) < CLICK_SLOP) {
            inline.classList.add("is-open");
          }
          return;
        }
        if (!current.sw) return;

        const delta = current.axis === "x"
          ? event.clientX - current.x0
          : event.clientY - current.y0;

        if (current.sw.photo) {
          if (photoEls.length > 1 && Math.abs(delta + 120 * current.v) > 0.15 * current.sw.cell) {
            photoIndex += delta < 0 ? 1 : -1;
            setPhoto();
            schedulePhotoAuto();
          }
          return;
        }

        const sw = current.sw;
        const projected = sw.base + delta + 180 * current.v;
        const target = Math.round(-projected / sw.cell);
        const clamped = Math.max(0, Math.min(sw.count - 1, Math.max(sw.idx - 1, Math.min(sw.idx + 1, target))));
        sw.commit(clamped);
      };

      const endSpin = (event) => {
        if (!spin || event.pointerId !== spin.id) return;
        const current = spin;
        spin = null;
        spinHeld = false;
        if (inlineRoot) inlineRoot.classList.remove("is-spinning");
        const now = performance.now();
        const moved = Math.hypot(event.clientX - current.x0, event.clientY - current.y0);
        if (moved < CLICK_SLOP) {
          const inline = standbyBtn.closest(".hero-inline");
          if (inline) inline.classList.add("is-open");
        }
        if (now - current.t > 80 || !monitorMotion()) {
          spinVel = 0;
        } else {
          spinVel = Math.max(-900, Math.min(900, current.vy));
        }
        startCamera();
      };

      window.addEventListener("pointerup", (event) => {
        if (drag && event.pointerId === drag.id) {
          endDrag(event);
          return;
        }
        if (spin && event.pointerId === spin.id) endSpin(event);
      });

      window.addEventListener("pointercancel", (event) => {
        if (drag && event.pointerId === drag.id) {
          drag = null;
        }
        if (spin && event.pointerId === spin.id) {
          spin = null;
          spinHeld = false;
          spinVel = 0;
          if (inlineRoot) inlineRoot.classList.remove("is-spinning");
          startCamera();
        }
      });

      standbyBtn.addEventListener("dblclick", (event) => {
        const targetEl = event.target instanceof Element ? event.target : null;
        if (targetEl && targetEl.closest(".hero-monitor-screen")) return;
        springing = true;
        spinVel = 0;
        spinHeld = false;
        if (!monitorMotion()) {
          cameraYaw = DEFAULT_YAW;
          cameraPitch = DEFAULT_PITCH;
          springing = false;
          applyCamera();
          return;
        }
        startCamera();
      });

      standbyBtn.addEventListener("keydown", (event) => {
        let handled = true;
        if (event.key === "ArrowLeft") {
          if (pageIndex > 0) setPage(pageOrder[pageIndex - 1], true);
        } else if (event.key === "ArrowRight") {
          if (pageIndex < pageOrder.length - 1) setPage(pageOrder[pageIndex + 1], true);
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          const dir = event.key === "ArrowUp" ? -1 : 1;
          if (currentPage === "clock") {
            const next = Math.max(0, Math.min(faceEls.length - 1, faceIndex + dir));
            if (next !== faceIndex) setFace(next, true);
          } else if (currentPage === "widgets") {
            const total = stackEls[0] && stackEls[0].children.length ? stackEls[0].children.length : 1;
            const next = Math.max(0, Math.min(total - 1, stackIndex[0] + dir));
            if (next !== stackIndex[0]) setStack(0, next, true);
          } else if (currentPage === "photos" && photoEls.length > 1) {
            photoIndex += dir;
            setPhoto();
            schedulePhotoAuto();
          }
        } else {
          handled = false;
        }
        if (handled) event.preventDefault();
      });

      window.addEventListener("pointermove", (event) => {
        if (spin && event.pointerId === spin.id) {
          const now = performance.now();
          const nx = spin.yaw0 - (event.clientX - spin.x0) * 0.45 * spin.scale;
          const dt = Math.max(1, now - spin.t);
          spin.vy += ((nx - cameraYaw) / dt * 1000 - spin.vy) * (1 - Math.exp(-dt / 50));
          cameraYaw = nx;
          cameraPitch = Math.max(2, Math.min(30, spin.pitch0 + (event.clientY - spin.y0) * 0.2 * spin.scale));
          spin.t = now;
          spin.lx = event.clientX;
          spin.ly = event.clientY;
          spin.moved = Math.hypot(event.clientX - spin.x0, event.clientY - spin.y0);
          if (spin.moved > CLICK_SLOP) lastSpinTap = null;
          applyCamera();
          return;
        }
        if (!drag || event.pointerId !== drag.id) return;
        const now = performance.now();
        if (!drag.axis) {
          const dx = event.clientX - drag.x0;
          const dy = event.clientY - drag.y0;
          if (Math.hypot(dx, dy) < CLICK_SLOP) return;
          drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
          drag.sw = makeSwipe(drag.axis, drag.col);
          if (!drag.sw) {
            drag.axis = "";
            return;
          }
          drag.last = drag.axis === "x" ? event.clientX : event.clientY;
          drag.t = now;
        }
        const cur = drag.axis === "x" ? event.clientX : event.clientY;
        const dt = Math.max(1, now - drag.t);
        const inst = (cur - drag.last) / dt;
        drag.v += (inst - drag.v) * (1 - Math.exp(-dt / 50));
        drag.t = now;
        drag.last = cur;
        const delta = drag.axis === "x" ? event.clientX - drag.x0 : event.clientY - drag.y0;
        applyLiveDrag(drag.sw, delta);
      });

      standbyBtn.addEventListener("pointerenter", () => {
        hovered = true;
        startCamera();
      });
      standbyBtn.addEventListener("pointerleave", () => {
        hovered = false;
        nextSwayEnd();
        scheduleAuto();
        startCamera();
      });
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearAuto();
        clearPhotoAuto();
        stopBattery();
        stopCamera();
      } else {
        nextSwayEnd();
        scheduleAuto();
        schedulePhotoAuto();
        startBattery();
        startCamera();
      }
    });

    if (motionQuery.addEventListener) {
      motionQuery.addEventListener("change", () => {
        clearAuto();
        clearPhotoAuto();
        if (coverMotion) {
          scheduleAuto();
          schedulePhotoAuto();
        }
        startCamera();
      });
    }

    updateBattery();
    startBattery();
    if ("IntersectionObserver" in window && inlineRoot) {
      const batteryObserver = new IntersectionObserver((entries) => {
        monitorVisible = entries.some((entry) => entry.isIntersecting);
        if (monitorVisible) {
          nextSwayEnd();
          startBattery();
          startCamera();
        } else {
          stopBattery();
        }
      });
      batteryObserver.observe(inlineRoot);
    }

    setStack(0, 0, false);
    setStack(1, 0, false);
    setFace(0, false);
    setPage("clock", false);
    applyCamera();
    startCamera();

    /* Seat the screen on the phone glass: map its box onto the projected corners. */
    const screenCorners = [
      [7.624, 15.373],
      [97.236, 26.994],
      [89.6, 76.655],
      [0.24, 60.727],
    ];
    const viewBoxWidth = 120;

    const seatMatrix = (w, h, corners) => {
      const [[r, n], [i, o], [s, l], [c, d]] = corners;
      const h1 = i - s;
      const u = c - s;
      const f = r - i + s - c;
      const m = o - l;
      const p = d - l;
      const x = n - o + l - d;
      let v = 0;
      let g = 0;
      if (Math.abs(f) > 1e-9 || Math.abs(x) > 1e-9) {
        const det = h1 * p - u * m || 1e-9;
        v = (f * p - u * x) / det;
        g = (h1 * x - f * m) / det;
      }
      const b = i - r + v * i;
      const y = c - r + g * c;
      const ww = o - n + v * o;
      const kk = d - n + g * d;
      return "matrix3d(" + [
        b / w, ww / w, 0, v / w,
        y / h, kk / h, 0, g / h,
        0, 0, 1, 0,
        r, n, 0, 1,
      ].join(",") + ")";
    };

    const placeScreen = () => {
      if (!screenEl || !monitorEl) return;
      const width = monitorEl.clientWidth;
      if (!width) return;
      const k = width / viewBoxWidth;
      const sw = width * 1.4057;
      const sh = sw / 2.115;
      screenEl.style.width = sw.toFixed(2) + "px";
      screenEl.style.height = sh.toFixed(2) + "px";
      screenEl.style.transform = seatMatrix(sw, sh, screenCorners.map(([x, y]) => [x * k, y * k]));
    };

    placeScreen();
    window.addEventListener("resize", placeScreen);
    if (window.ResizeObserver && monitorEl) {
      new ResizeObserver(placeScreen).observe(monitorEl);
    }
  }

/* Mobile menu */

  const menu = document.getElementById("mobile-menu");
  const menuToggles = Array.from(document.querySelectorAll("[data-menu-toggle]"));
  const topbar = document.querySelector(".mobile-topbar");
  const pageContent = Array.from(document.querySelectorAll("[data-page-content]"));
  let menuOpen = false;
  let lastTrigger = null;

  function setMenu(open) {
    if (!menu || !menuToggles.length) return;
    if (open === menuOpen) return;
    menuOpen = open;

    if (open) {
      if (islandOpen) setIsland(false, false);
      lastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : menuToggles[0];
      document.body.classList.add("menu-open");
      menu.removeAttribute("inert");
      menu.setAttribute("aria-hidden", "false");
      if (topbar) topbar.classList.add("is-open");
      pageContent.forEach((el) => el.setAttribute("inert", ""));
      menuToggles.forEach((btn) => {
        btn.setAttribute("aria-expanded", "true");
        btn.setAttribute("aria-label", "Close menu");
      });
      const first = menu.querySelector("a, button");
      if (first) window.setTimeout(() => first.focus({ preventScroll: true }), 60);
    } else {
      document.body.classList.remove("menu-open");
      menu.setAttribute("inert", "");
      menu.setAttribute("aria-hidden", "true");
      if (topbar) topbar.classList.remove("is-open");
      pageContent.forEach((el) => el.removeAttribute("inert"));
      menuToggles.forEach((btn) => {
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-label", "Open menu");
      });
      if (lastTrigger && document.contains(lastTrigger)) {
        lastTrigger.focus({ preventScroll: true });
      }
      lastTrigger = null;
    }
  }

  if (menu && menuToggles.length) {
    menuToggles.forEach((btn) => {
      btn.addEventListener("click", () => setMenu(!menuOpen));
    });

    menu.addEventListener("click", (event) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (link) setMenu(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menuOpen) {
        event.preventDefault();
        setMenu(false);
      }
    });

    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const onBreakpoint = (event) => {
      if (event.matches) setMenu(false);
    };
    if (typeof desktopQuery.addEventListener === "function") {
      desktopQuery.addEventListener("change", onBreakpoint);
    } else if (typeof desktopQuery.addListener === "function") {
      desktopQuery.addListener(onBreakpoint);
    }
  }

  /* Work filters */

  const filterButtons = Array.from(document.querySelectorAll("[data-filter]"));
  const workItems = Array.from(document.querySelectorAll("[data-work-item]"));

  if (filterButtons.length && workItems.length) {
    const countEls = Array.from(document.querySelectorAll("[data-work-count]"));

    filterButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const filter = button.getAttribute("data-filter") || "all";
        filterButtons.forEach((other) => {
          const active = other === button;
          other.classList.toggle("is-active", active);
          other.setAttribute("aria-pressed", String(active));
        });

        let shown = 0;
        workItems.forEach((item) => {
          const cats = (item.getAttribute("data-cats") || "").split(/\s+/);
          const show = filter === "all" || cats.includes(filter);
          item.hidden = !show;
          item.classList.remove("is-filtering-in");
          if (show) {
            shown += 1;
            item.classList.add("is-visible");
            // Restart the small entry animation without keeping stale state.
            void item.offsetWidth;
            item.classList.add("is-filtering-in");
          }
        });

        const message = "Showing " + shown + (shown === 1 ? " project" : " projects");
        countEls.forEach((el) => {
          el.textContent = message;
        });
      });
    });
  }

  /* Folder dialogs */

  const dialog = document.getElementById("folder-dialog");
  const dialogContent = dialog ? dialog.querySelector("[data-dialog-content]") : null;
  const folderButtons = Array.from(document.querySelectorAll("[data-folder]"));

  if (dialog && dialogContent && folderButtons.length && typeof dialog.showModal === "function") {
    let lastFolderTrigger = null;

    folderButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.getAttribute("data-folder");
        const template = key
          ? document.querySelector('template[data-folder-content="' + key + '"]')
          : null;
        if (!template) return;

        lastFolderTrigger = button;
        folderButtons.forEach((other) => other.setAttribute("aria-expanded", "false"));
        button.setAttribute("aria-expanded", "true");
        const dialogTitle = dialog.querySelector(".dialog-title");
        if (dialogTitle) {
          dialogTitle.textContent = template.getAttribute("data-title") || "Off the clock";
        }
        dialogContent.replaceChildren(template.content.cloneNode(true));
        dialog.showModal();
        root.classList.add("dialog-open");
        playSound("open");
      });
    });

    const closeDialog = () => {
      if (dialog.open) dialog.close();
    };

    dialog.addEventListener("close", () => {
      if (dialog.open === false) playSound("close");
      root.classList.remove("dialog-open");
      dialogContent.replaceChildren();
      folderButtons.forEach((button) => button.setAttribute("aria-expanded", "false"));
      if (lastFolderTrigger && document.contains(lastFolderTrigger)) {
        lastFolderTrigger.focus({ preventScroll: true });
      }
      lastFolderTrigger = null;
    });

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog();
    });

    dialog.querySelectorAll("[data-dialog-close]").forEach((button) => {
      button.addEventListener("click", closeDialog);
    });
  }

  /* Drag-scroll rails */

  Array.from(document.querySelectorAll(".rail")).forEach((rail) => {
    Array.from(rail.querySelectorAll("img")).forEach((img) => {
      img.draggable = false;
    });

    let pointerDown = false;
    let dragging = false;
    let suppressClick = false;
    let startX = 0;
    let startLeft = 0;
    let pointerId = null;

    rail.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      pointerDown = true;
      dragging = false;
      startX = event.clientX;
      startLeft = rail.scrollLeft;
      pointerId = event.pointerId;
    });

    rail.addEventListener("pointermove", (event) => {
      if (!pointerDown) return;
      const delta = event.clientX - startX;
      if (!dragging && Math.abs(delta) > 6) {
        dragging = true;
        rail.classList.add("is-dragging");
        if (pointerId !== null) {
          try {
            rail.setPointerCapture(pointerId);
          } catch (_) {}
        }
      }
      if (dragging) {
        event.preventDefault();
        rail.scrollLeft = startLeft - delta;
      }
    });

    const finishDrag = () => {
      if (!pointerDown) return;
      pointerDown = false;
      rail.classList.remove("is-dragging");
      if (dragging) {
        suppressClick = true;
        window.setTimeout(() => {
          suppressClick = false;
        }, 0);
      }
      dragging = false;
      pointerId = null;
    };

    rail.addEventListener("pointerup", finishDrag);
    rail.addEventListener("pointercancel", finishDrag);
    rail.addEventListener("lostpointercapture", finishDrag);

    rail.addEventListener(
      "click",
      (event) => {
        if (!suppressClick) return;
        event.preventDefault();
        event.stopPropagation();
      },
      true
    );

    rail.addEventListener("dragstart", (event) => event.preventDefault());
  });

  /* Article progress and table of contents */

  const tocLinks = Array.from(document.querySelectorAll('.toc a[href^="#"]'));
  const tocItems = tocLinks
    .map((link) => {
      const hash = link.getAttribute("href") || "";
      const id = decodeURIComponent(hash.slice(1));
      const section = id ? document.getElementById(id) : null;
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  const progressValue = document.querySelector("[data-progress-value]");
  const progressBar = document.querySelector("[data-progress-bar]");

  if (tocItems.length || progressValue || progressBar) {
    let ticking = false;

    const updateArticleUI = () => {
      const doc = root;
      const max = doc.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100))) : 100;

      if (progressValue) progressValue.textContent = pct + "%";
      if (progressBar) progressBar.style.height = pct + "%";

      if (tocItems.length) {
        let activeIndex = 0;
        tocItems.forEach((item, index) => {
          if (item.section.getBoundingClientRect().top <= 160) activeIndex = index;
        });
        if (max > 0 && window.scrollY >= max - 2) activeIndex = tocItems.length - 1;

        tocItems.forEach((item, index) => {
          const active = index === activeIndex;
          item.link.classList.toggle("is-active", active);
          if (active) {
            item.link.setAttribute("aria-current", "location");
          } else {
            item.link.removeAttribute("aria-current");
          }
        });
      }

      ticking = false;
    };

    const requestUpdate = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateArticleUI);
      }
    };

    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    updateArticleUI();
  }

  /* Footer sticker pile */

  const pileCanvas = document.querySelector(".footer-pile-canvas");
  if (pileCanvas) {
    const ctx = pileCanvas.getContext("2d");
    if (ctx) {
      const statusEl = document.querySelector("[data-footer-pile-status]");
      const typedInput = document.querySelector("[data-footer-pile-input]");
      const pageLayer = document.querySelector(".page-layer");
      const PILE_FONT = "800 12px Geist, ui-sans-serif, system-ui, sans-serif";
      const PILE_HEIGHT = 26;
      const PILE_RADIUS = 6;
      const PILE_GRAVITY = 1500;
      const PILE_MAX = 60;
      const PILE_WORDS = [
        "THANKS",
        "SAY HI",
        "HELLO",
        "E SE",
        "BAWO",
        "NDEWO",
        "SANU",
        "HOWDY",
        "HOLA",
        "BONJOUR",
        "SHALOM",
        "CIAO",
        "THANKS",
        "SAY HI",
        "E SE",
        "THANKS",
      ];
      const PILE_COLORS = [
        { bg: "#39b56f", fg: "#ffffff" },
        { bg: "#e35b58", fg: "#ffffff" },
        { bg: "#467fe3", fg: "#ffffff" },
        { bg: "#f1c232", fg: "#2f2400" },
        { bg: "#e2843c", fg: "#ffffff" },
        { bg: "#7b63e6", fg: "#ffffff" },
        { bg: "#e15a93", fg: "#ffffff" },
        { bg: "#22a497", fg: "#ffffff" },
      ];

      const bodies = [];
      const pending = [];
      let width = 0;
      let height = 0;
      let dpr = 1;
      let floorY = 0;
      let running = false;
      let rafId = 0;
      let lastFrame = 0;
      let calmTime = 0;
      let shakeTime = 0;
      let cascadeStarted = false;
      let revealed = false;
      let typedText = "";
      let typedTimer = 0;
      let previewPhase = 0;
      let previewColor = null;
      let drag = null;
      let tapCandidate = null;
      let pendingTouchFocus = false;
      let lastImpactAt = 0;
      let lastColor = null;

      const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

      const syncTypedInput = () => {
        if (typedInput && typedInput.value !== typedText) typedInput.value = typedText;
      };

      const shuffle = (list) => {
        for (let i = list.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = list[i];
          list[i] = list[j];
          list[j] = tmp;
        }
        return list;
      };

      const pickColor = () => {
        let color = PILE_COLORS[Math.floor(Math.random() * PILE_COLORS.length)];
        let guard = 0;
        while (color === lastColor && guard < 4) {
          color = PILE_COLORS[Math.floor(Math.random() * PILE_COLORS.length)];
          guard += 1;
        }
        lastColor = color;
        return color;
      };

      const measureWord = (text) => {
        ctx.font = PILE_FONT;
        return {
          w: Math.max(42, Math.ceil(ctx.measureText(text).width) + 24),
          h: PILE_HEIGHT,
        };
      };

      const makeSticker = (text, options) => {
        const opts = options || {};
        const color = opts.color || pickColor();
        const size = measureWord(text);
        return {
          kind: "sticker",
          text,
          color,
          fg: color.fg,
          x: opts.x || 0,
          y: opts.y || 0,
          vx: opts.vx || 0,
          vy: opts.vy || 0,
          angle: opts.angle || 0,
          va: opts.va || 0,
          w: size.w,
          h: size.h,
          r: size.h / 2,
          invMass: 1 / (1 + (size.w * size.h) / 2400),
          dragging: false,
        };
      };

      const makeDot = (options) => {
        const opts = options || {};
        const color = opts.color || pickColor();
        const r = opts.r || 3.2 + Math.random() * 2.6;
        return {
          kind: "dot",
          color: color.bg,
          fg: color.bg,
          x: opts.x || 0,
          y: opts.y || 0,
          vx: opts.vx || 0,
          vy: opts.vy || 0,
          angle: 0,
          va: 0,
          r,
          w: r * 2,
          h: r * 2,
          invMass: 1 / (0.35 + r * 0.11),
          dragging: false,
        };
      };

      const roundRectPath = (x, y, w, h, r) => {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
      };

      const drawSticker = (x, y, w, h, bg, fg, text) => {
        roundRectPath(x, y, w, h, PILE_RADIUS);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = fg;
        ctx.font = PILE_FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, 0, 0.5);
      };

      const drawBody = (body) => {
        if (body.kind === "dot") {
          ctx.beginPath();
          ctx.arc(body.x, body.y, body.r, 0, Math.PI * 2);
          ctx.fillStyle = body.color;
          ctx.fill();
          return;
        }
        const dark = root.getAttribute("data-theme") === "dark";
        ctx.save();
        ctx.translate(body.x, body.y);
        ctx.rotate(body.angle);
        if (body.dragging) ctx.scale(1.05, 1.05);
        ctx.shadowColor = dark ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.16)";
        ctx.shadowBlur = body.dragging ? 16 : 6;
        ctx.shadowOffsetY = body.dragging ? 8 : 2;
        drawSticker(-body.w / 2, -body.h / 2, body.w, body.h, body.color.bg, body.color.fg, body.text);
        ctx.restore();
      };

      const drawPreview = () => {
        if (!typedText) return;
        const color = previewColor || PILE_COLORS[2];
        const size = measureWord(typedText);
        const bob = prefersReduced ? 0 : Math.sin(previewPhase) * 4;
        const angle = prefersReduced ? 0 : Math.sin(previewPhase * 0.65) * 0.055;
        const dark = root.getAttribute("data-theme") === "dark";
        ctx.save();
        ctx.globalAlpha = 0.94;
        ctx.translate(width / 2, 44 + bob);
        ctx.rotate(angle);
        ctx.shadowColor = dark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.16)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 4;
        drawSticker(-size.w / 2, -size.h / 2, size.w, size.h, color.bg, color.fg, typedText);
        ctx.restore();
      };

      const draw = () => {
        if (!width || !height) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        if (shakeTime > 0 && !prefersReduced) {
          const amp = shakeTime / 0.32;
          const now = performance.now() / 1000;
          ctx.translate(Math.sin(now * 88) * 5 * amp, Math.cos(now * 70) * 3.5 * amp);
        }
        for (let i = 0; i < bodies.length; i += 1) drawBody(bodies[i]);
        ctx.restore();
        if (typedText) drawPreview();
      };

      const capsulePoints = (body) => {
        if (body.kind === "dot") return [{ x: body.x, y: body.y, r: body.r }];
        const offset = Math.max(0, body.w / 2 - body.h / 2);
        const cos = Math.cos(body.angle);
        const sin = Math.sin(body.angle);
        return [
          { x: body.x - cos * offset, y: body.y - sin * offset, r: body.r },
          { x: body.x + cos * offset, y: body.y + sin * offset, r: body.r },
        ];
      };

      const impactSound = (body, impact) => {
        const now = performance.now();
        if (now - lastImpactAt < 60) return;
        lastImpactAt = now;
        const strength = clamp(impact / 900, 0.25, 0.9);
        playSound(body.kind === "dot" ? "tick" : "stick", strength);
      };

      const resolvePair = (a, b) => {
        if (a.dragging && b.dragging) return;
        const invA = a.dragging ? 0 : a.invMass;
        const invB = b.dragging ? 0 : b.invMass;
        if (invA + invB === 0) return;
        const ptsA = capsulePoints(a);
        const ptsB = capsulePoints(b);
        let best = null;
        for (let i = 0; i < ptsA.length; i += 1) {
          for (let j = 0; j < ptsB.length; j += 1) {
            const dx = ptsB[j].x - ptsA[i].x;
            const dy = ptsB[j].y - ptsA[i].y;
            const minDist = ptsA[i].r + ptsB[j].r;
            const distSq = dx * dx + dy * dy;
            if (distSq >= minDist * minDist) continue;
            const dist = Math.sqrt(distSq) || 0.001;
            const pen = minDist - dist;
            if (!best || pen > best.pen) {
              best = { nx: dx / dist, ny: dy / dist, pen };
            }
          }
        }
        if (!best) return;
        const invSum = invA + invB;
        const corr = (best.pen * 0.82) / invSum;
        if (!a.dragging) {
          a.x -= best.nx * corr * invA;
          a.y -= best.ny * corr * invA;
        }
        if (!b.dragging) {
          b.x += best.nx * corr * invB;
          b.y += best.ny * corr * invB;
        }
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * best.nx + rvy * best.ny;
        if (vn > 0) return;
        const jn = (-(1 + 0.08) * vn) / invSum;
        const tx = -best.ny;
        const ty = best.nx;
        const vt = rvx * tx + rvy * ty;
        const jt = clamp(-vt / invSum, -jn * 0.5, jn * 0.5);
        const ix = best.nx * jn + tx * jt;
        const iy = best.ny * jn + ty * jt;
        if (!a.dragging) {
          a.vx -= ix * invA;
          a.vy -= iy * invA;
        }
        if (!b.dragging) {
          b.vx += ix * invB;
          b.vy += iy * invB;
        }
      };

      const resolveFloor = (body, dt) => {
        if (body.kind === "dot") {
          if (body.y + body.r <= floorY) return;
          const impact = body.vy;
          body.y = floorY - body.r;
          if (body.vy > 0) body.vy = body.vy > 45 ? -body.vy * 0.16 : 0;
          body.vx *= 0.9;
          if (impact > 190) impactSound(body, impact);
          return;
        }
        const halfW = body.w / 2;
        const halfH = body.h / 2;
        const cos = Math.cos(body.angle);
        const sin = Math.sin(body.angle);
        let maxY = -Infinity;
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sy = -1; sy <= 1; sy += 2) {
            const cy = body.y + sx * halfW * sin + sy * halfH * cos;
            if (cy > maxY) maxY = cy;
          }
        }
        if (maxY <= floorY) return;
        const impact = body.vy;
        body.y -= maxY - floorY;
        if (body.vy > 0) body.vy = body.vy > 50 ? -body.vy * 0.15 : 0;
        body.vx *= 0.86;
        const flat = Math.round(body.angle / (Math.PI * 2)) * Math.PI * 2;
        const diff = body.angle - flat;
        body.va += (-diff * 28 - body.va * 7.5) * dt;
        if (Math.abs(diff) < 0.02 && Math.abs(body.va) < 0.3) {
          body.angle = flat;
          body.va = 0;
        }
        body.va = clamp(body.va, -6, 6);
        if (impact > 190) impactSound(body, impact);
      };

      const resolveWalls = (body) => {
        const ext =
          body.kind === "dot"
            ? body.r
            : Math.abs(Math.cos(body.angle)) * (body.w / 2) + Math.abs(Math.sin(body.angle)) * (body.h / 2);
        const minX = 6 + ext;
        const maxX = width - 6 - ext;
        if (maxX < minX) {
          body.x = width / 2;
          return;
        }
        if (body.x < minX) {
          body.x = minX;
          if (body.vx < 0) body.vx = -body.vx * 0.25;
        } else if (body.x > maxX) {
          body.x = maxX;
          if (body.vx > 0) body.vx = -body.vx * 0.25;
        }
      };

      const stepPhysics = (dt) => {
        for (let i = 0; i < bodies.length; i += 1) {
          const body = bodies[i];
          if (body.dragging) continue;
          body.vy += PILE_GRAVITY * dt;
          body.x += body.vx * dt;
          body.y += body.vy * dt;
          body.angle += body.va * dt;
          body.va *= 0.994;
          body.vx *= 0.9995;
        }
        for (let iteration = 0; iteration < 2; iteration += 1) {
          for (let i = 0; i < bodies.length; i += 1) {
            for (let j = i + 1; j < bodies.length; j += 1) {
              resolvePair(bodies[i], bodies[j]);
            }
          }
        }
        for (let i = 0; i < bodies.length; i += 1) {
          const body = bodies[i];
          if (body.dragging) continue;
          resolveFloor(body, dt);
          resolveWalls(body);
        }
      };

      const frame = (now) => {
        rafId = 0;
        if (!running) return;
        let dt = (now - lastFrame) / 1000;
        lastFrame = now;
        if (!(dt > 0)) dt = 0.016;
        dt = Math.min(dt, 0.034);

        if (pending.length) {
          for (let i = pending.length - 1; i >= 0; i -= 1) {
            pending[i].delay -= dt * 1000;
            if (pending[i].delay <= 0) {
              const spawn = pending[i].spawn;
              pending.splice(i, 1);
              spawn();
            }
          }
        }
        if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
        if (typedText) previewPhase += dt * 3.4;

        const steps = 2;
        const step = dt / steps;
        for (let i = 0; i < steps; i += 1) stepPhysics(step);

        let moving = pending.length > 0 || Boolean(typedText) || shakeTime > 0;
        if (!moving) {
          for (let i = 0; i < bodies.length; i += 1) {
            const body = bodies[i];
            if (
              body.dragging ||
              Math.abs(body.vx) > 2 ||
              Math.abs(body.vy) > 2 ||
              Math.abs(body.va) > 0.04 ||
              body.y < -body.h
            ) {
              moving = true;
              break;
            }
          }
        }
        if (moving) {
          calmTime = 0;
        } else {
          calmTime += dt;
          if (calmTime > 0.6) {
            for (let i = 0; i < bodies.length; i += 1) {
              const body = bodies[i];
              if (!body.dragging) {
                body.vx = 0;
                body.vy = 0;
                body.va = 0;
              }
            }
            running = false;
          }
        }
        draw();
        if (running) rafId = requestAnimationFrame(frame);
      };

      function wake() {
        if (prefersReduced) {
          draw();
          return;
        }
        if (running) return;
        running = true;
        calmTime = 0;
        lastFrame = performance.now();
        rafId = requestAnimationFrame(frame);
      }

      const layoutReduced = () => {
        if (!width || !height) return;
        bodies.length = 0;
        pending.length = 0;
        const words = shuffle(PILE_WORDS.slice());
        const items = words.map((word) => makeSticker(word, { x: 0, y: 0 }));
        for (let i = 0; i < 9; i += 1) items.push(makeDot({ x: 0, y: 0 }));
        shuffle(items);
        const margin = 12;
        let cursorX = margin + 4;
        let rowTop = floorY - 12;
        let rowHeight = 0;
        items.forEach((body) => {
          const itemW = body.kind === "dot" ? body.r * 2 + 6 : body.w;
          const itemH = body.kind === "dot" ? body.r * 2 + 6 : body.h;
          if (cursorX + itemW > width - margin && cursorX > margin + 4) {
            cursorX = margin + 4 + Math.random() * 10;
            rowTop -= rowHeight + 2;
            rowHeight = 0;
          }
          if (body.kind === "dot") {
            body.x = cursorX + body.r + 3;
            body.y = rowTop - rowHeight - body.r - 3;
          } else {
            body.x = cursorX + body.w / 2;
            body.y = rowTop - rowHeight - body.h / 2;
            body.angle = (Math.random() - 0.5) * 0.18;
          }
          cursorX += itemW + 4;
          rowHeight = Math.max(rowHeight, itemH);
        });
        bodies.push(...items);
        bodies.forEach((body) => {
          body.x = clamp(body.x, 8, width - 8);
          body.y = Math.max(body.y, (body.h || body.r * 2) / 2 + 6);
        });
        draw();
      };

      const spawnItem = (item) => {
        if (item.kind === "dot") {
          const x = clamp(width * (0.14 + Math.random() * 0.72), 18, width - 18);
          bodies.push(
            makeDot({
              x,
              y: -18 - Math.random() * 24,
              vx: (Math.random() - 0.5) * 90,
              vy: 20 + Math.random() * 30,
            })
          );
          return;
        }
        const spread = Math.min(width * 0.68, 720);
        const body = makeSticker(item.word, {
          x: width / 2 + (Math.random() - 0.5) * spread,
          y: -34 - Math.random() * 30,
          vx: (Math.random() - 0.5) * 90,
          vy: 20 + Math.random() * 35,
          angle: (Math.random() - 0.5) * 1.4,
          va: (Math.random() - 0.5) * 2.4,
        });
        body.x = clamp(body.x, body.w / 2 + 8, Math.max(body.w / 2 + 8, width - body.w / 2 - 8));
        bodies.push(body);
      };

      const spawnCascade = () => {
        const words = shuffle(PILE_WORDS.slice());
        const items = words.map((word) => ({ kind: "word", word }));
        for (let i = 0; i < 11; i += 1) items.push({ kind: "dot" });
        shuffle(items);
        items.forEach((item, index) => {
          pending.push({
            delay: index * 72 + Math.random() * 48,
            spawn: () => spawnItem(item),
          });
        });
        wake();
      };

      const startCascade = () => {
        if (cascadeStarted) return;
        cascadeStarted = true;
        if (prefersReduced) {
          layoutReduced();
          return;
        }
        spawnCascade();
      };

      const checkReveal = () => {
        if (revealed) return;
        if (!pageLayer) {
          revealed = true;
          startCascade();
          return;
        }
        const rect = pageLayer.getBoundingClientRect();
        const atBottom =
          window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 8;
        if (rect.bottom <= window.innerHeight + 8 || atBottom) {
          revealed = true;
          startCascade();
        }
      };

      const canvasPoint = (event) => {
        const rect = pileCanvas.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
      };

      const hitTest = (px, py) => {
        for (let i = bodies.length - 1; i >= 0; i -= 1) {
          const body = bodies[i];
          if (body.kind === "dot") {
            const dx = px - body.x;
            const dy = py - body.y;
            const reach = body.r + 4;
            if (dx * dx + dy * dy <= reach * reach) return body;
            continue;
          }
          const dx = px - body.x;
          const dy = py - body.y;
          const cos = Math.cos(-body.angle);
          const sin = Math.sin(-body.angle);
          const lx = dx * cos - dy * sin;
          const ly = dx * sin + dy * cos;
          if (Math.abs(lx) <= body.w / 2 && Math.abs(ly) <= body.h / 2) return body;
        }
        return null;
      };

      const dropTyped = () => {
        const word = typedText.trim().replace(/\s+/g, " ");
        typedText = "";
        syncTypedInput();
        const color = previewColor || pickColor();
        previewColor = null;
        if (typedTimer) {
          window.clearTimeout(typedTimer);
          typedTimer = 0;
        }
        if (!word) return;
        while (bodies.length >= PILE_MAX) {
          const index = bodies.findIndex((item) => !item.dragging);
          if (index < 0) break;
          bodies.splice(index, 1);
        }
        if (prefersReduced) {
          const body = makeSticker(word, {
            x: clamp(width / 2 + (Math.random() - 0.5) * 80, 60, Math.max(60, width - 60)),
            y: Math.max(50, floorY - 80 - Math.random() * 60),
            angle: (Math.random() - 0.5) * 0.24,
            color,
          });
          body.x = clamp(body.x, body.w / 2 + 8, Math.max(body.w / 2 + 8, width - body.w / 2 - 8));
          body.y = clamp(body.y, body.h / 2 + 10, Math.max(body.h / 2 + 10, floorY - body.h / 2 - 8));
          bodies.push(body);
          draw();
        } else {
          const body = makeSticker(word, {
            x: width / 2 + (Math.random() - 0.5) * Math.min(70, width * 0.2),
            y: 42,
            vx: (Math.random() - 0.5) * 110,
            vy: 60 + Math.random() * 50,
            angle: (Math.random() - 0.5) * 0.5,
            va: (Math.random() - 0.5) * 1.8,
            color,
          });
          body.x = clamp(body.x, body.w / 2 + 8, Math.max(body.w / 2 + 8, width - body.w / 2 - 8));
          bodies.push(body);
          wake();
        }
        if (statusEl) statusEl.textContent = "Added " + word + " to the pile.";
        playSound("pop", 0.8);
      };

      const resetTypedTimer = () => {
        if (typedTimer) window.clearTimeout(typedTimer);
        typedTimer = window.setTimeout(() => {
          typedTimer = 0;
          if (typedText) dropTyped();
        }, 900);
      };

      const sanitizeTyped = (raw) => {
        const source = String(raw || "").toUpperCase();
        let out = "";
        for (let i = 0; i < source.length; i += 1) {
          const ch = source[i];
          if (!/^[a-zA-Z0-9 '&-]$/.test(ch)) continue;
          if (ch === " " && (!out || out.endsWith(" "))) continue;
          if (out.length >= 16) break;
          out += ch;
        }
        return out;
      };

      const clearTyped = () => {
        typedText = "";
        previewColor = null;
        if (typedTimer) {
          window.clearTimeout(typedTimer);
          typedTimer = 0;
        }
        syncTypedInput();
        wake();
      };

      const acceptTyped = (raw) => {
        const next = sanitizeTyped(raw);
        if (typedInput && typedInput.value !== next) typedInput.value = next;
        if (next === typedText) {
          if (next) resetTypedTimer();
          return next;
        }
        if (!next) {
          typedText = "";
          previewColor = null;
          if (typedTimer) {
            window.clearTimeout(typedTimer);
            typedTimer = 0;
          }
          wake();
          return next;
        }
        if (!typedText) previewColor = pickColor();
        typedText = next;
        resetTypedTimer();
        wake();
        return next;
      };

      const focusTypingInput = () => {
        if (!typedInput) {
          try {
            pileCanvas.focus({ preventScroll: true });
          } catch (_) {
            pileCanvas.focus();
          }
          return;
        }
        try {
          typedInput.focus({ preventScroll: true });
        } catch (_) {
          typedInput.focus();
        }
      };

      const shakePile = () => {
        if (prefersReduced) {
          if (statusEl) statusEl.textContent = "Shake is off because reduced motion is on.";
          return;
        }
        let moved = 0;
        bodies.forEach((body) => {
          if (body.dragging) return;
          body.vy = Math.max(-900, body.vy - (320 + Math.random() * 260));
          body.vx += (Math.random() - 0.5) * 320;
          body.va += (Math.random() - 0.5) * 5;
          moved += 1;
        });
        shakeTime = 0.32;
        playSound("shake", 0.9);
        if (statusEl) statusEl.textContent = "Shook the pile.";
        if (moved) wake();
        else draw();
      };

      const isTouchPointer = (type) => type === "touch" || type === "pen";

      const requestTouchFocus = () => {
        pendingTouchFocus = true;
        focusTypingInput();
      };

      pileCanvas.addEventListener("pointerdown", (event) => {
        if (event.button !== undefined && event.button !== 0) return;
        pendingTouchFocus = false;
        const point = canvasPoint(event);
        const hit = hitTest(point.x, point.y);
        const pointerType = event.pointerType || "mouse";
        const touchLike = isTouchPointer(pointerType);
        if (!touchLike) {
          try {
            pileCanvas.focus({ preventScroll: true });
          } catch (_) {
            pileCanvas.focus();
          }
        }
        if (!hit) {
          if (touchLike) {
            event.preventDefault();
            tapCandidate = {
              id: event.pointerId,
              x: point.x,
              y: point.y,
            };
            try {
              pileCanvas.setPointerCapture(event.pointerId);
            } catch (_) {}
          } else {
            playSound("tap", 0.55);
          }
          return;
        }
        event.preventDefault();
        const index = bodies.indexOf(hit);
        if (index >= 0) {
          bodies.splice(index, 1);
          bodies.push(hit);
        }
        hit.dragging = true;
        hit.vx = 0;
        hit.vy = 0;
        hit.va = 0;
        drag = {
          body: hit,
          id: event.pointerId,
          pointerType,
          startX: point.x,
          startY: point.y,
          moved: false,
          offsetX: hit.x - point.x,
          offsetY: hit.y - point.y,
          samples: [{ x: hit.x, y: hit.y, t: performance.now() }],
        };
        try {
          pileCanvas.setPointerCapture(event.pointerId);
        } catch (_) {}
        pileCanvas.classList.add("is-dragging");
        playSound("pop", 0.55);
        wake();
      });

      pileCanvas.addEventListener("pointermove", (event) => {
        const point = canvasPoint(event);
        if (tapCandidate && event.pointerId === tapCandidate.id) {
          if (Math.hypot(point.x - tapCandidate.x, point.y - tapCandidate.y) > 8) {
            const pointerId = tapCandidate.id;
            tapCandidate = null;
            try {
              pileCanvas.releasePointerCapture(pointerId);
            } catch (_) {}
          }
          return;
        }
        if (!drag || event.pointerId !== drag.id) return;
        event.preventDefault();
        if (!drag.moved && Math.hypot(point.x - drag.startX, point.y - drag.startY) > 6) {
          drag.moved = true;
        }
        const body = drag.body;
        body.x = clamp(point.x + drag.offsetX, 12, Math.max(12, width - 12));
        body.y = clamp(point.y + drag.offsetY, 12, Math.max(12, floorY - 6));
        drag.samples.push({ x: body.x, y: body.y, t: performance.now() });
        while (drag.samples.length > 6) drag.samples.shift();
        wake();
      });

      const finishDrag = (event) => {
        if (!drag) return;
        if (event && event.pointerId !== undefined && event.pointerId !== drag.id) return;
        const body = drag.body;
        const samples = drag.samples;
        const pointerId = drag.id;
        const pointerType = drag.pointerType;
        const quickTap =
          Boolean(event) &&
          event.type !== "pointercancel" &&
          isTouchPointer(pointerType) &&
          !drag.moved &&
          performance.now() - samples[0].t < 450;
        body.dragging = false;
        let vx = 0;
        let vy = 0;
        if (event && event.type !== "pointercancel" && !quickTap) {
          const now = performance.now();
          const fresh = samples.filter((sample) => now - sample.t < 140);
          if (fresh.length >= 2) {
            const first = fresh[0];
            const last = fresh[fresh.length - 1];
            const elapsed = (last.t - first.t) / 1000;
            if (elapsed > 0.008) {
              vx = clamp((last.x - first.x) / elapsed, -1500, 1500);
              vy = clamp((last.y - first.y) / elapsed, -1500, 1500);
            }
          }
        }
        body.vx = vx;
        body.vy = vy;
        body.va = clamp(vx * 0.006, -3, 3);
        body.x = clamp(body.x, 10, Math.max(10, width - 10));
        body.y = clamp(body.y, 10, Math.max(10, floorY - 6));
        drag = null;
        pileCanvas.classList.remove("is-dragging");
        try {
          pileCanvas.releasePointerCapture(pointerId);
        } catch (_) {}
        if (quickTap) {
          requestTouchFocus();
          wake();
          return;
        }
        if (Math.hypot(vx, vy) > 160) playSound("flick", 0.75);
        wake();
      };

      pileCanvas.addEventListener("pointerup", (event) => {
        if (tapCandidate && event.pointerId === tapCandidate.id) {
          const pointerId = tapCandidate.id;
          tapCandidate = null;
          try {
            pileCanvas.releasePointerCapture(pointerId);
          } catch (_) {}
          requestTouchFocus();
          playSound("tap", 0.55);
          return;
        }
        finishDrag(event);
      });

      pileCanvas.addEventListener("pointercancel", (event) => {
        pendingTouchFocus = false;
        if (tapCandidate && event.pointerId === tapCandidate.id) {
          tapCandidate = null;
          return;
        }
        finishDrag(event);
      });

      pileCanvas.addEventListener("lostpointercapture", (event) => {
        if (tapCandidate && event.pointerId === tapCandidate.id) {
          tapCandidate = null;
          return;
        }
        if (drag && drag.id === event.pointerId) finishDrag(null);
      });

      pileCanvas.addEventListener(
        "touchend",
        () => {
          if (!pendingTouchFocus) return;
          pendingTouchFocus = false;
          focusTypingInput();
        },
        { passive: true }
      );

      pileCanvas.addEventListener("touchcancel", () => {
        pendingTouchFocus = false;
      });

      if (typedInput) {
        typedInput.addEventListener("input", () => {
          const next = acceptTyped(typedInput.value);
          if (typedInput.value !== next) typedInput.value = next;
        });

        typedInput.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (typedText.trim()) dropTyped();
            else shakePile();
            return;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            if (typedText) clearTyped();
          }
        });

        typedInput.addEventListener("blur", () => {
          pendingTouchFocus = false;
          if (typedText && !typedTimer) dropTyped();
        });
      }

      pileCanvas.addEventListener("keydown", (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Enter") {
          event.preventDefault();
          if (typedText.trim()) dropTyped();
          else shakePile();
          return;
        }
        if (event.key === "Escape") {
          if (!typedText) return;
          event.preventDefault();
          clearTyped();
          return;
        }
        if (event.key === "Backspace") {
          if (!typedText) return;
          event.preventDefault();
          typedText = typedText.slice(0, -1).replace(/\s+$/, "");
          syncTypedInput();
          if (typedText) resetTypedTimer();
          else if (typedTimer) {
            window.clearTimeout(typedTimer);
            typedTimer = 0;
          }
          wake();
          return;
        }
        if (event.key.length !== 1) return;
        if (event.key === " " && (!typedText || typedText.endsWith(" "))) {
          event.preventDefault();
          return;
        }
        if (!/^[a-zA-Z0-9 '&-]$/.test(event.key)) return;
        event.preventDefault();
        if (typedText.length >= 16) return;
        if (!typedText) previewColor = pickColor();
        typedText += event.key.toUpperCase();
        syncTypedInput();
        resetTypedTimer();
        wake();
      });

      const resize = () => {
        const rect = pileCanvas.getBoundingClientRect();
        const nextWidth = Math.max(1, Math.round(rect.width));
        const nextHeight = Math.max(1, Math.round(rect.height));
        const nextDpr = Math.min(2, window.devicePixelRatio || 1);
        if (nextWidth === width && nextHeight === height && nextDpr === dpr) return false;
        const oldWidth = width;
        const oldHeight = height;
        width = nextWidth;
        height = nextHeight;
        dpr = nextDpr;
        floorY = Math.max(1, height - 6);
        pileCanvas.width = Math.round(width * dpr);
        pileCanvas.height = Math.round(height * dpr);
        if (oldWidth > 0 && oldHeight > 0) {
          const sx = width / oldWidth;
          const sy = height / oldHeight;
          bodies.forEach((body) => {
            body.x = clamp(body.x * sx, 12, Math.max(12, width - 12));
            body.y = clamp(body.y * sy, 12, Math.max(12, floorY - 10));
          });
        }
        if (prefersReduced) {
          layoutReduced();
        } else if (cascadeStarted) {
          if (bodies.length || pending.length) wake();
          else draw();
        } else {
          draw();
        }
        return true;
      };

      resize();
      if (prefersReduced) layoutReduced();
      checkReveal();
      window.addEventListener("scroll", checkReveal, { passive: true });
      window.addEventListener(
        "resize",
        () => {
          resize();
          checkReveal();
        },
        { passive: true }
      );
      if ("ResizeObserver" in window) {
        const observer = new ResizeObserver(() => {
          resize();
        });
        observer.observe(pileCanvas);
      }
      if ("MutationObserver" in window) {
        const themeObserver = new MutationObserver(() => {
          if (!running) draw();
        });
        themeObserver.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
      }
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready
          .then(() => {
            if (prefersReduced) layoutReduced();
            else if (!running) draw();
          })
          .catch(() => {});
      }
    }
  }
})();
