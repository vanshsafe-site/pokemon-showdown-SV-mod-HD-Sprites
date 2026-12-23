(() => {
  if (window.__phdSvFullscreen) return;
  window.__phdSvFullscreen = true;

  let cfg = {};
  try {
    cfg = JSON.parse(document.currentScript.dataset.cfg || "{}");
  } catch (e) {}

  let fullscreenEnabled = cfg.fullscreenBattle !== false;
  let chatDefault = !!cfg.chatDrawerDefault;
  const CANVAS_W = 960;
  const CANVAS_H = 700;

  function clampAaBlur(value) {
    if (value === undefined || value === null || value === "") return 0;
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.round(Math.max(0, Math.min(2.5, n)) * 20) / 20;
  }
  let aaBlur = clampAaBlur(cfg.aaBlur);

  function syncAaBlurUI() {
    const val = aaBlur.toFixed(2) + "px";
    document.documentElement.style.setProperty("--phd-aa-filter", aaBlur > 0 ? `blur(${val})` : "none");
    document.querySelectorAll(".phd-aa-popover").forEach((pop) => {
      const slider = pop.querySelector('input[type="range"]');
      const label = pop.querySelector(".phd-aa-val");
      if (slider) slider.value = String(aaBlur);
      if (label) label.textContent = aaBlur > 0 ? val : "Off";
    });
  }
  syncAaBlurUI();

  const observedRooms = new WeakSet();
  const roomStates = new WeakMap();

  function getState(roomEl) {
    let st = roomStates.get(roomEl);
    if (!st) {
      st = { fsOverride: null, chatOpen: chatDefault };
      roomStates.set(roomEl, st);
    }
    return st;
  }

  function isFullscreenActive(roomEl) {
    const st = getState(roomEl);
    return st.fsOverride !== null ? st.fsOverride : fullscreenEnabled;
  }

  function getRoomInstance(roomEl) {
    const id = roomEl.id && roomEl.id.startsWith("room-") ? roomEl.id.slice(5) : roomEl.id;
    return (window.app && app.rooms && app.rooms[id]) || (window.PS && PS.rooms && PS.rooms[id]) || null;
  }

  function ensureCanvasWrapper(roomEl) {
    let canvas = roomEl.querySelector(":scope > .phd-sv-canvas");
    if (!canvas) {
      canvas = document.createElement("div");
      canvas.className = "phd-sv-canvas";
      const battleEl = roomEl.querySelector(":scope > .battle");
      const foeHintEl = roomEl.querySelector(":scope > .foehint");
      const controlsEl = roomEl.querySelector(":scope > .battle-controls");
      if (battleEl) {
        roomEl.insertBefore(canvas, battleEl);
        canvas.appendChild(battleEl);
      } else {
        roomEl.appendChild(canvas);
      }
      if (foeHintEl) canvas.appendChild(foeHintEl);
      if (controlsEl) canvas.appendChild(controlsEl);
    }
    return canvas;
  }

  function layoutRoom(roomEl) {
    if (!roomEl || !roomEl.isConnected) return;
    const battleEl = roomEl.querySelector(".battle");
    if (!battleEl) return;

    const canvas = ensureCanvasWrapper(roomEl);
    const fsActive = isFullscreenActive(roomEl);
    roomEl.classList.toggle("phd-fs-room", fsActive);

    const foeHintEl = roomEl.querySelector(".foehint");
    const controlsEl = roomEl.querySelector(".battle-controls");

    if (!fsActive) {
      roomEl.style.removeProperty("--phd-chat-dock-w");
      roomEl.style.removeProperty("--phd-chat-panel-w");
      canvas.style.removeProperty("left");
      canvas.style.removeProperty("top");
      canvas.style.removeProperty("transform");
      updateHudButtons(roomEl);
      return;
    }

    // Clear any inline layout styles Showdown's updateLayout() wrote for <640px
    battleEl.style.removeProperty("transform");
    if (foeHintEl) foeHintEl.style.removeProperty("transform");
    if (controlsEl) controlsEl.style.removeProperty("top");

    const st = getState(roomEl);
    roomEl.classList.toggle("phd-chat-open", !!st.chatOpen);

    const roomW = roomEl.clientWidth;
    const roomH = roomEl.clientHeight;
    if (!roomW || !roomH) return;

    const chatPanelW = Math.round(Math.min(380, Math.max(270, roomW * 0.25)));
    const dockChat = st.chatOpen && roomW >= 900;
    const chatDockW = dockChat ? chatPanelW : 0;

    roomEl.style.setProperty("--phd-chat-panel-w", (roomW < 900 ? Math.min(340, Math.round(roomW * 0.86)) : chatPanelW) + "px");
    roomEl.style.setProperty("--phd-chat-dock-w", chatDockW + "px");

    const availW = Math.max(240, roomW - chatDockW);
    const availH = Math.max(180, roomH);
    const wideHud = availW >= 1040 && (availW / availH) >= 1.5;
    roomEl.classList.toggle("phd-wide-hud", wideHud);

    if (wideHud) {
      if (controlsEl && controlsEl.parentNode === canvas) roomEl.appendChild(controlsEl);
      const hudW = Math.round(Math.min(340, Math.max(260, availW * 0.24)));
      roomEl.style.setProperty("--phd-hud-w", hudW + "px");
      const stageAvailW = Math.max(240, availW - hudW);
      const scale = Math.max(0.32, Math.min(stageAvailW / 960, availH / 540));
      const left = Math.round((stageAvailW - 960 * scale) / 2);
      const top = Math.round((availH - 540 * scale) / 2);
      canvas.style.left = left + "px";
      canvas.style.top = top + "px";
      canvas.style.transform = `scale(${scale})`;
    } else {
      if (controlsEl && controlsEl.parentNode !== canvas) canvas.appendChild(controlsEl);
      roomEl.style.removeProperty("--phd-hud-w");
      const scale = Math.max(0.32, Math.min(availW / CANVAS_W, availH / CANVAS_H));
      const left = Math.round((availW - CANVAS_W * scale) / 2);
      const top = Math.round((availH - CANVAS_H * scale) / 2);
      canvas.style.left = left + "px";
      canvas.style.top = top + "px";
      canvas.style.transform = `scale(${scale})`;
    }

    updateHudButtons(roomEl);
  }

  function toggleBrowserFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  document.addEventListener("fullscreenchange", () => {
    const active = !!document.fullscreenElement;
    document.body.classList.toggle("phd-true-fs", active);
    document.querySelectorAll(".ps-room").forEach((roomEl) => {
      if (roomEl.querySelector(".battle")) layoutRoom(roomEl);
    });
  });

  function ensureHudToolbar(roomEl) {
    if (roomEl.querySelector(":scope > .phd-hud-top")) return;
    const bar = document.createElement("div");
    bar.className = "phd-hud-top";
    bar.innerHTML = `
      <button type="button" class="phd-hud-btn" data-phd-act="chat" title="Toggle Battle Log & Chat (C)">
        <span>💬</span><span class="phd-hud-label">Chat</span>
      </button>
      <button type="button" class="phd-hud-btn" data-phd-act="theater" title="Toggle Fullscreen Scaling">
        <span>⊞</span><span class="phd-hud-label">Classic</span>
      </button>
      <button type="button" class="phd-hud-btn" data-phd-act="fullscreen" title="Toggle Browser Fullscreen (F)">
        <span>⛶</span><span class="phd-hud-label">Fullscreen</span>
      </button>
      <div class="phd-aa-wrap">
        <button type="button" class="phd-hud-btn" data-phd-act="aa" title="Antialiasing Gaussian Blur">
          <span>✦</span><span class="phd-hud-label">AA Blur</span>
        </button>
        <div class="phd-aa-popover" hidden>
          <div class="phd-aa-head">
            <span>AA Gaussian Blur</span>
            <span class="phd-aa-val">${aaBlur > 0 ? aaBlur.toFixed(2) + "px" : "Off"}</span>
          </div>
          <input type="range" min="0" max="2.5" step="0.05" value="${aaBlur}">
          <div class="phd-aa-note">Smooths low-res 3D Pokémon sprites and SV battlefields.</div>
        </div>
      </div>
      <button type="button" class="phd-hud-btn" data-phd-act="settings" title="SV 2.0 + HD Sprites Settings">
        <span>⚙</span>
      </button>
    `;

    let saveTimer = 0;
    const persistBlur = () => {
      clearTimeout(saveTimer);
      document.dispatchEvent(new CustomEvent("phd-set-setting", { detail: JSON.stringify({ aaBlur }) }));
    };
    const pop = bar.querySelector(".phd-aa-popover");
    const slider = pop.querySelector('input[type="range"]');
    slider.addEventListener("input", () => {
      aaBlur = clampAaBlur(slider.value);
      syncAaBlurUI();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(persistBlur, 150);
    });
    slider.addEventListener("change", persistBlur);

    bar.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-phd-act]");
      if (!btn) return;
      const act = btn.dataset.phdAct;
      const st = getState(roomEl);
      if (act === "chat") {
        st.chatOpen = !st.chatOpen;
        layoutRoom(roomEl);
        if (st.chatOpen) {
          const log = roomEl.querySelector(".battle-log");
          if (log) log.scrollTop = log.scrollHeight;
        }
      } else if (act === "theater") {
        st.fsOverride = !isFullscreenActive(roomEl);
        layoutRoom(roomEl);
        const inst = getRoomInstance(roomEl);
        if (inst && typeof inst.updateLayout === "function") inst.updateLayout();
      } else if (act === "fullscreen") {
        toggleBrowserFullscreen();
      } else if (act === "aa") {
        pop.hidden = !pop.hidden;
        btn.classList.toggle("is-active", !pop.hidden);
      } else if (act === "settings") {
        document.dispatchEvent(new CustomEvent("phd-open-settings"));
      }
    });

    document.addEventListener("click", (event) => {
      if (pop.hidden || bar.contains(event.target)) return;
      pop.hidden = true;
      const aaBtn = bar.querySelector('[data-phd-act="aa"]');
      if (aaBtn) aaBtn.classList.remove("is-active");
    });

    roomEl.appendChild(bar);
    updateHudButtons(roomEl);
  }

  function updateHudButtons(roomEl) {
    const bar = roomEl.querySelector(":scope > .phd-hud-top");
    if (!bar) return;
    const st = getState(roomEl);
    const fsActive = isFullscreenActive(roomEl);
    const trueFs = !!document.fullscreenElement;

    const chatBtn = bar.querySelector('[data-phd-act="chat"]');
    if (chatBtn) {
      chatBtn.classList.toggle("is-active", !!st.chatOpen);
      chatBtn.style.display = fsActive ? "" : "none";
    }
    const theaterBtn = bar.querySelector('[data-phd-act="theater"]');
    if (theaterBtn) {
      theaterBtn.classList.toggle("is-active", !fsActive);
      const label = theaterBtn.querySelector(".phd-hud-label");
      if (label) label.textContent = fsActive ? "Classic" : "Fullscreen";
    }
    const fsBtn = bar.querySelector('[data-phd-act="fullscreen"]');
    if (fsBtn) {
      fsBtn.classList.toggle("is-active", trueFs);
      const label = fsBtn.querySelector(".phd-hud-label");
      if (label) label.textContent = trueFs ? "Exit FS" : "Fullscreen";
    }
  }

  function normalizeSwitchHpBars(roomEl) {
    roomEl.querySelectorAll(".switchmenu button .hpbar > span").forEach((fill) => {
      const w = fill.style.width || "";
      if (w.endsWith("px")) {
        const px = parseFloat(w);
        if (Number.isFinite(px)) {
          const pct = Math.max(2, Math.min(100, Math.round((px / 92) * 100)));
          fill.style.width = pct + "%";
        }
      }
    });
  }

  function setupBattleRoom(roomEl) {
    if (observedRooms.has(roomEl)) return;
    if (!roomEl.querySelector(".battle")) return;
    observedRooms.add(roomEl);
    ensureCanvasWrapper(roomEl);
    ensureHudToolbar(roomEl);
    const controlsEl = roomEl.querySelector(".battle-controls");
    if (controlsEl) {
      new MutationObserver(() => normalizeSwitchHpBars(roomEl)).observe(controlsEl, { childList: true, subtree: true });
      normalizeSwitchHpBars(roomEl);
    }
    new ResizeObserver(() => layoutRoom(roomEl)).observe(roomEl);
    layoutRoom(roomEl);
  }

  function scanRooms() {
    document.querySelectorAll(".ps-room").forEach((roomEl) => {
      if (roomEl.querySelector(".battle")) setupBattleRoom(roomEl);
    });
  }

  function activeBattleRoom() {
    for (const r of document.querySelectorAll(".ps-room")) {
      if (r.querySelector(".battle") && r.offsetParent !== null) return r;
    }
    return null;
  }

  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.tagName === "SELECT" || activeEl.isContentEditable)) return;
    if (document.querySelector(".ps-overlay, .ps-popup")) return;

    const roomEl = activeBattleRoom();
    if (!roomEl || !isFullscreenActive(roomEl)) return;

    if (event.key === "f" || event.key === "F") {
      event.preventDefault();
      toggleBrowserFullscreen();
    } else if (event.key === "c" || event.key === "C") {
      event.preventDefault();
      const st = getState(roomEl);
      st.chatOpen = !st.chatOpen;
      layoutRoom(roomEl);
    }
  });

  function patchBattleRoom() {
    if (!window.BattleRoom || BattleRoom.prototype.__phdSvFsPatched) return false;
    BattleRoom.prototype.__phdSvFsPatched = true;
    const origLayout = BattleRoom.prototype.updateLayout;
    BattleRoom.prototype.updateLayout = function () {
      const r = origLayout.apply(this, arguments);
      try {
        const roomEl = this.$el && this.$el[0];
        if (roomEl) {
          setupBattleRoom(roomEl);
          layoutRoom(roomEl);
        }
      } catch (e) {}
      return r;
    };
    return true;
  }

  document.addEventListener("phd-settings", (event) => {
    let detail;
    try { detail = JSON.parse(event.detail); } catch (e) { return; }
    if (typeof detail.fullscreenBattle === "boolean") fullscreenEnabled = detail.fullscreenBattle;
    if (typeof detail.chatDrawerDefault === "boolean") chatDefault = detail.chatDrawerDefault;
    if (typeof detail.aaBlur === "number") {
      aaBlur = clampAaBlur(detail.aaBlur);
      syncAaBlurUI();
    }
    document.querySelectorAll(".ps-room").forEach((roomEl) => {
      if (!roomEl.querySelector(".battle")) return;
      const st = getState(roomEl);
      if (typeof detail.fullscreenBattle === "boolean") st.fsOverride = null;
      if (typeof detail.chatDrawerDefault === "boolean") st.chatOpen = detail.chatDrawerDefault;
      layoutRoom(roomEl);
    });
  });

  new MutationObserver(() => scanRooms()).observe(document.documentElement, { childList: true, subtree: true });
  scanRooms();
  if (!patchBattleRoom()) {
    const timer = setInterval(() => {
      scanRooms();
      if (patchBattleRoom()) clearInterval(timer);
    }, 50);
  }
})();
