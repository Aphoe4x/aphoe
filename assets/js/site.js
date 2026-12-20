(() => {
  "use strict";

  const root = document.documentElement;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  const islandShell = island ? island.querySelector("[data-island-shell]") : null;
  const islandToggle = island ? island.querySelector("[data-island-toggle]") : null;
  const islandPanel = island ? island.querySelector("#island-menu") : null;
  const islandCanvas = island ? island.querySelector("[data-island-canvas]") : null;
  const islandGreeting = island ? island.querySelector("[data-island-greeting]") : null;
  const islandCloseButtons = island ? Array.from(island.querySelectorAll("[data-island-close]")) : [];

  const ISLAND_GLYPHS = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    ":": ["0", "0", "1", "0", "1", "0", "0"],
  };

  let islandOpen = false;
  let islandTimeDigits = "";
  let islandPeriod = "";
  let islandColonOn = true;

  function drawIslandClock() {
    if (!islandCanvas || !islandTimeDigits) return;
    const rect = islandCanvas.getBoundingClientRect();
    const cssW = rect.width || 100;
    const cssH = rect.height || 24;
    if (cssW < 2 || cssH < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (islandCanvas.width !== pxW || islandCanvas.height !== pxH) {
      islandCanvas.width = pxW;
      islandCanvas.height = pxH;
    }
    const ctx = islandCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const chars = islandTimeDigits.split("");
    const widths = chars.map((ch) => (ISLAND_GLYPHS[ch] ? ISLAND_GLYPHS[ch][0].length : 3));
    const gap = 1;
    const cols = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
    const pitch = Math.min((cssW - 8) / cols, (cssH - 4) / 7);
    if (!isFinite(pitch) || pitch <= 0) return;
    const dot = Math.max(1.1, pitch * 0.62);
    let x = (cssW - cols * pitch) / 2;
    const y = (cssH - 7 * pitch) / 2;

    chars.forEach((ch, index) => {
      const glyph = ISLAND_GLYPHS[ch];
      if (glyph) {
        ctx.fillStyle =
          ch === ":"
            ? islandColonOn
              ? "#3fc168"
              : "rgba(63, 193, 104, 0.28)"
            : "#f2f2f0";
        for (let r = 0; r < glyph.length; r += 1) {
          const row = glyph[r];
          for (let c = 0; c < row.length; c += 1) {
            if (row[c] === "1") {
              ctx.beginPath();
              ctx.arc(x + (c + 0.5) * pitch, y + (r + 0.5) * pitch, dot / 2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      x += (widths[index] + gap) * pitch;
    });
  }

  function updateIslandClock(timeText) {
    if (!islandCanvas) return;
    if (typeof timeText === "string") {
      const digits = timeText.replace(/[^0-9:]/g, "");
      if (digits) islandTimeDigits = digits;
      if (/pm/i.test(timeText)) islandPeriod = "pm";
      else if (/am/i.test(timeText)) islandPeriod = "am";
      if (islandGreeting && islandTimeDigits) {
        const hourPart = parseInt(islandTimeDigits.split(":")[0], 10) % 12;
        const hour = hourPart + (islandPeriod === "pm" ? 12 : 0);
        islandGreeting.textContent =
          hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
      }
    }
    drawIslandClock();
  }

  function setIsland(open, returnFocus) {
    if (!island || !islandShell || !islandToggle || !islandPanel) return;
    if (open === islandOpen) return;
    islandOpen = open;
    islandShell.setAttribute("data-open", open ? "true" : "false");
    islandToggle.setAttribute("aria-expanded", open ? "true" : "false");
    islandToggle.setAttribute("aria-label", open ? "Close quick menu" : "Open quick menu");
    if (open) {
      islandPanel.removeAttribute("inert");
      islandPanel.setAttribute("aria-hidden", "false");
      if (typeof setMenu === "function" && menuOpen) setMenu(false);
      playSound("open");
      window.setTimeout(() => {
        if (!islandOpen) return;
        const closeButton = island.querySelector("[data-island-close]");
        if (closeButton) closeButton.focus({ preventScroll: true });
      }, 80);
    } else {
      islandPanel.setAttribute("inert", "");
      islandPanel.setAttribute("aria-hidden", "true");
      playSound("close");
      if (returnFocus !== false) islandToggle.focus({ preventScroll: true });
    }
  }

  if (island && islandToggle) {
    islandToggle.addEventListener("click", () => setIsland(!islandOpen));
    islandCloseButtons.forEach((button) => {
      button.addEventListener("click", () => setIsland(false));
    });
    island.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setIsland(false, false));
    });
    document.addEventListener("pointerdown", (event) => {
      if (!islandOpen) return;
      if (event.target instanceof Node && !island.contains(event.target)) {
        setIsland(false, false);
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && islandOpen) {
        event.preventDefault();
        setIsland(false);
      }
    });
    if (!prefersReduced) {
      window.setInterval(() => {
        islandColonOn = !islandColonOn;
        drawIslandClock();
      }, 1000);
    }
    window.addEventListener("resize", drawIslandClock);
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
      updateIslandClock(text);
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
