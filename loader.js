(async () => {
  if (globalThis.__phdLoader) return;
  globalThis.__phdLoader = true;
  const ext = globalThis.browser || globalThis.chrome;
  const runtime = ext.runtime;

  // Keep SV 2.0 + Fullscreen stylesheets at the very end of <head> so they override client.css & battle.css
  const svHref = runtime.getURL("ui/sv-2.0.css");
  const fsHref = runtime.getURL("ui/sv-fullscreen.css");

  function ensureStylesLast() {
    const parent = document.head || document.documentElement;
    if (!parent) return;
    let fontLink = document.getElementById("phd-sv-font");
    if (!fontLink) {
      fontLink = document.createElement("link");
      fontLink.id = "phd-sv-font";
      fontLink.rel = "stylesheet";
      fontLink.href = "https://fonts.googleapis.com/css2?family=Asap+Condensed:wght@500&display=swap";
      parent.appendChild(fontLink);
    }
    let svLink = document.getElementById("phd-sv-css");
    if (!svLink) {
      svLink = document.createElement("link");
      svLink.id = "phd-sv-css";
      svLink.rel = "stylesheet";
      svLink.href = svHref;
    }
    let fsLink = document.getElementById("phd-sv-fs-css");
    if (!fsLink) {
      fsLink = document.createElement("link");
      fsLink.id = "phd-sv-fs-css";
      fsLink.rel = "stylesheet";
      fsLink.href = fsHref;
    }
    if (parent.lastElementChild !== fsLink || svLink.nextElementSibling !== fsLink) {
      parent.appendChild(svLink);
      parent.appendChild(fsLink);
    }
  }

  ensureStylesLast();
  let styleObs = null;
  function attachStyleOrderGuard() {
    const target = document.head || document.documentElement;
    if (!target || styleObs) return;
    let guard = false;
    styleObs = new MutationObserver(() => {
      if (guard) return;
      guard = true;
      try { ensureStylesLast(); } finally { guard = false; }
    });
    styleObs.observe(target, { childList: true });
    window.addEventListener("DOMContentLoaded", ensureStylesLast);
    window.addEventListener("load", ensureStylesLast);
  }
  attachStyleOrderGuard();

  // ImageDecoder is not available on older browsers
  function apngDuration(buffer) {
    const view = new DataView(buffer);
    let offset = 8, totalMs = 0;
    while (offset + 8 <= view.byteLength) {
      const length = view.getUint32(offset);
      const type = String.fromCharCode(view.getUint8(offset + 4), view.getUint8(offset + 5), view.getUint8(offset + 6), view.getUint8(offset + 7));
      if (type === "fcTL") {
        const delayNumerator = view.getUint16(offset + 8 + 20);
        const delayDenominator = view.getUint16(offset + 8 + 22) || 100;
        totalMs += (delayNumerator / delayDenominator) * 1000;
      } else if (type === "IEND") break;
      offset += 12 + length;
    }
    return Math.round(totalMs) || 2000;
  }

  function applyAaBlur(value) {
    const n = Number(value);
    const blur = value === undefined || value === null || value === "" || !Number.isFinite(n)
      ? 0
      : Math.round(Math.max(0, Math.min(2.5, n)) * 20) / 20;
    document.documentElement.style.setProperty("--phd-aa-filter", blur > 0 ? `blur(${blur.toFixed(2)}px)` : "none");
  }

  const [list, placements, layout, moves, settings, teraTexture, bakeSource] = await Promise.all([
    fetch(runtime.getURL("sprites.txt")).then((response) => response.text()),
    fetch(runtime.getURL("render_metadata.json")).then((response) => response.json()),
    fetch(runtime.getURL("doubles.json")).then((response) => response.json()).then((data) => ({ doubles: data.doubles || null })).catch(() => null),
    fetch(runtime.getURL("move.json")).then((response) => response.json()).catch(() => null),
    ext.storage.local.get(null).catch(() => ({})),
    fetch(runtime.getURL("fx/terra-transform/terra_texture.png")).then((response) => response.blob()).then((blob) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    })).catch(() => null),
    fetch(runtime.getURL("tera-bake.js")).then((response) => response.text()).catch(() => null),
  ]);

  ensureStylesLast();
  applyAaBlur(settings && settings.aaBlur);

  const { tags: baselineTags, dropped, added } = phdApplyOverwrites(placements, settings || {});
  if (dropped.length || Object.keys(added).length) Promise.resolve(runtime.sendMessage({ type: "phd-sync", dropped, added })).catch(() => {});

  const send = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(detail) }));

  ext.storage.onChanged.addListener((changes) => {
    if (changes.aaBlur) applyAaBlur(changes.aaBlur.newValue);
    if (!changes.showApngData && !changes.apngFields && !changes.teraEffect && !changes.teraCache && !changes.teraCacheSize && !changes.teraCacheClear && !changes.fullscreenBattle && !changes.chatDrawerDefault && !changes.aaBlur) return;
    send("phd-settings", {
      showApngData: changes.showApngData && changes.showApngData.newValue,
      apngFields: changes.apngFields && changes.apngFields.newValue,
      teraEffect: changes.teraEffect && changes.teraEffect.newValue,
      teraCache: changes.teraCache && changes.teraCache.newValue,
      teraCacheSize: changes.teraCacheSize && changes.teraCacheSize.newValue,
      teraCacheClear: changes.teraCacheClear && changes.teraCacheClear.newValue,
      fullscreenBattle: changes.fullscreenBattle && changes.fullscreenBattle.newValue,
      chatDrawerDefault: changes.chatDrawerDefault && changes.chatDrawerDefault.newValue,
      aaBlur: changes.aaBlur && changes.aaBlur.newValue
    });
  });

  document.addEventListener("phd-open-settings", () => Promise.resolve(runtime.sendMessage({ type: "phd-open-settings" })).catch(() => {}));

  document.addEventListener("phd-set-setting", (event) => {
    let detail;
    try { detail = JSON.parse(String(event.detail)); } catch (error) { return; }
    if (!detail || typeof detail !== "object") return;
    const patch = {};
    if (typeof detail.aaBlur === "number" && Number.isFinite(detail.aaBlur)) {
      patch.aaBlur = Math.max(0, Math.min(2.5, Math.round(detail.aaBlur * 20) / 20));
    }
    if (Object.keys(patch).length) ext.storage.local.set(patch).catch(() => {});
  });

  document.addEventListener("phd-cache-index", async (event) => {
    let detail;
    try { detail = JSON.parse(String(event.detail)); } catch (error) { return; }
    if (!detail || typeof detail.section !== "string" || !Array.isArray(detail.entries)) return;
    try {
      const stored = await ext.storage.local.get("cacheIndex");
      await ext.storage.local.set({ cacheIndex: { ...(stored.cacheIndex || {}), [detail.section]: detail.entries } });
    } catch (error) {}
  });

  document.addEventListener("phd-stale", async (event) => {
    let request;
    try { request = JSON.parse(String(event.detail)); } catch (error) { return; }
    const { name, dir, tag } = request;
    let entry = null;
    try {
      entry = await runtime.sendMessage({ type: "phd-stale", name, dir, tag, base: baselineTags[name] || "" });
    } catch (error) { entry = null; }
    if (entry) placements[name] = entry;
    send("phd-patch", { name, entry: entry || null });
  });

  const durations = {};
  document.addEventListener("phd-duration-request", async (event) => {
    const url = String(event.detail);
    if (!(url in durations)) {
      try {
        durations[url] = apngDuration(await (await fetch(url)).arrayBuffer());
      } catch (error) { durations[url] = 2000; }
    }
    send("phd-duration", { url, ms: durations[url] });
  });

  const configs = {
    "page.js": { size: 192, localSource: phdLocalFrom(settings), list, placements, doubles: layout && layout.doubles, hpBars: null, lunge: moves && moves.lunge || [] },
    "tera.js": { teraTexture, bakeSource, teraEffect: !settings || settings.teraEffect !== false, teraCache: !settings || settings.teraCache !== false, teraCacheSize: settings && settings.teraCacheSize, teraCacheClear: settings && settings.teraCacheClear },
    "ui/sv-fullscreen.js": {
      fullscreenBattle: !settings || settings.fullscreenBattle !== false,
      chatDrawerDefault: !!(settings && settings.chatDrawerDefault),
      aaBlur: settings && typeof settings.aaBlur === "number" ? settings.aaBlur : 0
    },
    "debug.js": { showApngData: settings && settings.showApngData, apngFields: settings && settings.apngFields }
  };

  for (const file of ["config.js", "page.js", "tera-bake.js", "tera.js", "ui/sv-fullscreen.js", "debug.js"]) {
    const script = document.createElement("script");
    script.src = runtime.getURL(file);
    script.async = false;
    if (configs[file]) script.dataset.cfg = JSON.stringify(configs[file]);
    (document.head || document.documentElement).appendChild(script);
    script.onload = () => script.remove();
  }
})();
