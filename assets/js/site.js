(() => {
  "use strict";

  const root = document.documentElement;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Theme */

  const themeButtons = Array.from(document.querySelectorAll("[data-theme-toggle]"));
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
      applyTheme(currentTheme() === "dark" ? "light" : "dark", true);
    });
  });
  syncThemeUI();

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
      });
    };

    tickClock();
    window.setInterval(tickClock, 10000);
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
      });
    });

    const closeDialog = () => {
      if (dialog.open) dialog.close();
    };

    dialog.addEventListener("close", () => {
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
})();
