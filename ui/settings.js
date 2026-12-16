const ext = globalThis.browser || globalThis.chrome;
const storage = ext && ext.storage ? ext.storage.local : {
  get: async () => JSON.parse(localStorage.getItem("phd") || "{}"),
  set: async (values) => localStorage.setItem("phd", JSON.stringify({ ...JSON.parse(localStorage.getItem("phd") || "{}"), ...values }))
};

(async function start() {
  const $ = (id) => document.getElementById(id);
  const saved = await storage.get([
    "fullscreenBattle", "chatDrawerDefault", "aaBlur", "teraEffect", "teraCache", "teraCacheSize",
    "showCacheMenu", "showApngData", "apngFields",
    "localSourceOn", "localSourceUrl", "domains"
  ]);

  $("fullscreenbattle").checked = saved.fullscreenBattle !== false;
  $("fullscreenbattle").onchange = () => storage.set({ fullscreenBattle: $("fullscreenbattle").checked });
  $("chatdrawer").checked = !!saved.chatDrawerDefault;
  $("chatdrawer").onchange = () => storage.set({ chatDrawerDefault: $("chatdrawer").checked });

  const clampAaBlur = (value) => {
    if (value === undefined || value === null || value === "") return 0;
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(Math.max(0, Math.min(2.5, n)) * 20) / 20 : 0;
  };
  const renderAaBlur = (val) => {
    $("aablur").value = String(val);
    $("aablurval").textContent = val > 0 ? val.toFixed(2) + "px" : "Off";
  };
  renderAaBlur(clampAaBlur(saved.aaBlur));
  $("aablur").oninput = () => renderAaBlur(clampAaBlur($("aablur").value));
  $("aablur").onchange = () => {
    const aaBlur = clampAaBlur($("aablur").value);
    renderAaBlur(aaBlur);
    storage.set({ aaBlur });
  };

  $("tera").checked = saved.teraEffect !== false;
  $("tera").onchange = () => storage.set({ teraEffect: $("tera").checked });

  const clampCache = (value) => Math.max(6, Math.min(30, Math.round(Number(value)) || 12));
  $("teracache").checked = saved.teraCache !== false;
  $("teracachesize").value = clampCache(saved.teraCacheSize);
  $("teracachesize").disabled = !$("teracache").checked;
  $("teracache").onchange = () => {
    $("teracachesize").disabled = !$("teracache").checked;
    storage.set({ teraCache: $("teracache").checked });
  };
  $("teracachesize").onchange = () => {
    const teraCacheSize = clampCache($("teracachesize").value);
    $("teracachesize").value = teraCacheSize;
    storage.set({ teraCacheSize });
  };

  $("localon").checked = !!saved.localSourceOn;
  $("localurl").value = saved.localSourceUrl || "http://localhost:8765";
  const LOCAL_HOSTS = ["localhost", "127.0.0.1"];
  const localOrigin = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" && LOCAL_HOSTS.includes(url.hostname) ? `http://${url.hostname}/*` : null;
    } catch (error) {
      return null;
    }
  };
  const canAsk = ext && ext.permissions;
  const saveLocal = async () => {
    const url = $("localurl").value.trim();
    let on = $("localon").checked;
    const origin = localOrigin(url);
    if (on && (!origin || (canAsk && !(await ext.permissions.request({ origins: [origin] }))))) {
      on = false;
      $("localon").checked = false;
    }
    await storage.set({ localSourceOn: on, localSourceUrl: url });
    if (!on && canAsk) {
      const previous = localOrigin(saved.localSourceUrl || "");
      if (previous) ext.permissions.remove({ origins: [previous] }).catch(() => {});
    }
    saved.localSourceUrl = url;
  };
  $("localon").onchange = saveLocal;
  $("localurl").onchange = saveLocal;

  const CACHE_SECTIONS = [{ id: "tera", title: "Terra cache" }];
  const formatSize = (bytes) => {
    const mb = bytes / 1048576;
    return (mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10) + "MB";
  };
  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const renderCaches = async () => {
    const shown = $("cachemenu").checked;
    $("cachebox").hidden = !shown;
    if (!shown) return;
    const index = (await storage.get("cacheIndex")).cacheIndex || {};
    $("caches").innerHTML = CACHE_SECTIONS.map((section) => {
      const entries = Array.isArray(index[section.id]) ? index[section.id] : [];
      const total = entries.reduce((sum, entry) => sum + (entry.bytes || 0), 0);
      const rows = entries.map((entry) => `<li>${escapeHtml(entry.name)} ${formatSize(entry.bytes || 0)}</li>`).join("") || "<li>Empty</li>";
      return `<div class="cachesection"><h3>${section.title} (${entries.length}, ${formatSize(total)}) <button data-clear="${section.id}"${entries.length ? "" : " disabled"}>Clear</button></h3><ul>${rows}</ul></div>`;
    }).join("");
  };
  $("caches").onclick = async (event) => {
    const section = event.target.dataset && event.target.dataset.clear;
    if (!section) return;
    const index = (await storage.get("cacheIndex")).cacheIndex || {};
    await storage.set({ cacheIndex: { ...index, [section]: [] }, teraCacheClear: Date.now() });
    renderCaches();
  };
  $("cachemenu").checked = !!saved.showCacheMenu;
  $("cachemenu").onchange = () => {
    storage.set({ showCacheMenu: $("cachemenu").checked });
    renderCaches();
  };
  renderCaches();
  if (ext && ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((changes) => changes.cacheIndex && renderCaches());
  }

  $("apngdata").checked = !!saved.showApngData;
  $("apngdata").onchange = () => storage.set({ showApngData: $("apngdata").checked });
  const fieldBoxes = [...document.querySelectorAll("#apngfields input")];
  const chosen = Array.isArray(saved.apngFields) ? saved.apngFields : fieldBoxes.map((box) => box.value);
  fieldBoxes.forEach((box) => {
    box.checked = chosen.includes(box.value);
    box.onchange = () => storage.set({ apngFields: fieldBoxes.filter((item) => item.checked).map((item) => item.value) });
  });

  const canManage = ext && ext.permissions;
  $("domainbox").hidden = !canManage;
  const renderDomains = (domains) => {
    $("domains").innerHTML = domains.map((domain) => `<li>${escapeHtml(domain)} <button data-domain="${escapeHtml(domain)}">Remove</button></li>`).join("");
  };
  if (canManage) {
    renderDomains(saved.domains || []);
    $("add").onclick = async () => {
      let host;
      try { host = new URL($("domain").value.includes("://") ? $("domain").value : "http://" + $("domain").value).hostname; } catch (error) { return; }
      if (!host || !(await ext.permissions.request({ origins: [`*://${host}/*`] }))) return;
      const domains = [...new Set([...((await storage.get("domains")).domains || []), host])];
      await storage.set({ domains });
      renderDomains(domains);
      $("domain").value = "";
    };
    $("domains").onclick = async (event) => {
      const host = event.target.dataset.domain;
      if (!host) return;
      const domains = ((await storage.get("domains")).domains || []).filter((domain) => domain !== host);
      await storage.set({ domains });
      await ext.permissions.remove({ origins: [`*://${host}/*`] });
      renderDomains(domains);
    };
  }
})();
