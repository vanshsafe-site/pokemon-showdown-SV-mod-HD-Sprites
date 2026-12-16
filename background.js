const ext = globalThis.browser || globalThis.chrome;

const localReady = ext.storage.local
  .get(["localSourceOn", "localSourceUrl"])
  .then((stored) => {
    phdSetLocal(phdLocalFrom(stored));
    return syncLocalDnrRule();
  }, () => {});

ext.storage.onChanged.addListener((changes) => {
  if (!changes.localSourceOn && !changes.localSourceUrl) return;
  localReady
    .then(() => ext.storage.local.get(["localSourceOn", "localSourceUrl"]))
    .then((stored) => {
      phdSetLocal(phdLocalFrom(stored));
      return syncLocalDnrRule();
    })
    .catch(() => {});
});

async function syncLocalDnrRule() {
  if (!ext.declarativeNetRequest || !ext.declarativeNetRequest.updateDynamicRules) return;
  const LOCAL_RULE_ID = 1;
  const removeRuleIds = [LOCAL_RULE_ID];
  const addRules = [];
  if (PHD_LOCAL) {
    addRules.push({
      id: LOCAL_RULE_ID,
      priority: 2,
      action: {
        type: "redirect",
        redirect: {
          regexSubstitution: `${PHD_LOCAL}/gen\\1/\\2`
        }
      },
      condition: {
        regexFilter: "^https://raw\\.githubusercontent\\.com/JxstMichie/PokemonHD_Gen(\\d)/main/(.*)$",
        resourceTypes: ["image", "xmlhttprequest", "other"]
      }
    });
  }
  try {
    await ext.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  } catch (e) {
    console.warn("[phd] updateDynamicRules", e);
  }
}

const PATCH_RETRY_MS = 2000;
const patchTasks = new Map();
let patchSaving = Promise.resolve();

const isStaleMessage = (message) =>
  message && message.type === "phd-stale" &&
  /^[a-z0-9-]+$/.test(message.name) && /^[1-9]\/\d{4}_[a-z0-9-]+$/.test(message.dir) &&
  /^[0-9a-f]{8}$/.test(message.tag) && /^[0-9a-f]{0,8}$/.test(message.base);

function storeOverwrite(name, base, entry) {
  patchSaving = patchSaving.catch(() => {}).then(async () => {
    const stored = await ext.storage.local.get(PHD_OVERWRITE);
    const overwrite = stored[PHD_OVERWRITE] || {};
    overwrite[name] = { ...entry, base };
    await ext.storage.local.set({ [PHD_OVERWRITE]: overwrite });
  });
  return patchSaving;
}

function syncOverwrites(message) {
  patchSaving = patchSaving.catch(() => {}).then(async () => {
    const stored = await ext.storage.local.get(PHD_OVERWRITE);
    const overwrite = stored[PHD_OVERWRITE] || {};
    for (const name of message.dropped) delete overwrite[name];
    for (const name of Object.keys(message.added)) if (!(name in overwrite)) overwrite[name] = message.added[name];
    await ext.storage.local.set({ [PHD_OVERWRITE]: overwrite });
  });
  return patchSaving;
}

const isSyncMessage = (message) =>
  message && message.type === "phd-sync" && Array.isArray(message.dropped) &&
  message.added && typeof message.added === "object";

function fetchAndStorePatch(message) {
  const key = `${message.name}:${message.tag}`;
  if (!patchTasks.has(key)) {
    const task = localReady.then(() => phdFetchPlacement(message.dir, message.tag))
      .then(async (entry) => {
        if (entry) await storeOverwrite(message.name, message.base, entry).catch(() => {});
        return entry;
      })
      .catch(() => null);
    patchTasks.set(key, task);
    task.then((entry) => { if (!entry) setTimeout(() => patchTasks.delete(key), PATCH_RETRY_MS); });
  }
  return patchTasks.get(key);
}

const openSettings = () => ext.tabs.create({ url: ext.runtime.getURL("ui/settings.html") });

ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (isStaleMessage(message)) {
    fetchAndStorePatch(message).then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (isSyncMessage(message)) {
    syncOverwrites(message).then(() => sendResponse(true), () => sendResponse(false));
    return true;
  }
  if (message && message.type === "phd-open-settings") {
    openSettings();
  }
  return false;
});

const BASE_HOSTS = ["pokemonshowdown.com", "psim.us"];
const CUSTOM_SCRIPT_ID = "phd-custom-domains";
let registered = null;
let applying = Promise.resolve();

function apply() {
  applying = applying.then(applyDomains, applyDomains);
  return applying;
}

const coveredByManifest = (domain) => BASE_HOSTS.some((host) => domain === host || domain.endsWith(`.${host}`));

async function applyDomains() {
  const { domains = [] } = await ext.storage.local.get("domains");
  const granted = [];
  for (const domain of domains) {
    if (await ext.permissions.contains({ origins: [`*://${domain}/*`] })) granted.push(domain);
  }
  const injected = granted.filter((domain) => !coveredByManifest(domain));
  const matches = injected.map((domain) => `*://${domain}/*`);

  if (ext.scripting && ext.scripting.registerContentScripts) {
    try {
      await ext.scripting.unregisterContentScripts({ ids: [CUSTOM_SCRIPT_ID] });
    } catch (e) {}
    if (matches.length) {
      try {
        await ext.scripting.registerContentScripts([{
          id: CUSTOM_SCRIPT_ID,
          matches,
          js: ["config.js", "loader.js"],
          runAt: "document_start"
        }]);
      } catch (e) {
        console.warn("[phd] registerContentScripts", e);
      }
    }
  } else if (ext.contentScripts && ext.contentScripts.register) {
    if (registered) await registered.unregister();
    registered = matches.length
      ? await ext.contentScripts.register({
          matches,
          js: [{ file: "config.js" }, { file: "loader.js" }],
          runAt: "document_start"
        })
      : null;
  }
}

apply();
ext.storage.onChanged.addListener((changes) => changes.domains && apply());
if (ext.permissions) {
  ext.permissions.onAdded.addListener(apply);
  ext.permissions.onRemoved.addListener(apply);
}

const actionApi = ext.action || ext.browserAction;
if (actionApi && actionApi.onClicked) actionApi.onClicked.addListener(openSettings);
