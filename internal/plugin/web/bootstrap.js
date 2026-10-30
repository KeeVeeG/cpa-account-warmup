"use strict";

(() => {
  const BASE = "/v0/resource/plugins/cpa-account-warmup";
  const LAUNCH =
    /^\/v0\/resource\/plugins\/cpa-account-warmup\/launch\/([1-9][0-9]{0,4})\/([a-f0-9]{64})$/;
  const OPEN_FROM_PLUGINS =
    "Reopen Account Warmup from Plugins in EasyCLIProxyAPI.";
  const message = document.querySelector("#message");

  function launch(path) {
    const match = LAUNCH.exec(path);
    if (!match || Number(match[1]) > 65535) return false;
    // The page comes back here through the core origin if the plugin restarts.
    window.location.replace(
      `http://127.0.0.1:${match[1]}/#bootstrap=${match[2]}&core=${encodeURIComponent(window.location.origin)}`,
    );
    return true;
  }

  // EasyCLIProxyAPI writes its management key for pages on the core origin.
  function managementKey() {
    try {
      const key = JSON.parse(localStorage.getItem("cli-proxy-auth"))?.state
        ?.managementKey;
      return typeof key === "string" ? key.trim() : "";
    } catch {
      return "";
    }
  }

  // Returns null when the key is rejected and "" while the plugin is not listed yet.
  async function currentLaunchPath(key) {
    const response = await fetch("/v8/management/plugins", {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: { Accept: "application/json", Authorization: `Bearer ${key}` },
    });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) return "";
    const data = await response.json();
    const plugin = Array.isArray(data?.plugins)
      ? data.plugins.find(
          (entry) =>
            entry?.id === "cpa-account-warmup" &&
            entry.effective_enabled === true,
        )
      : null;
    const menu = Array.isArray(plugin?.menus)
      ? plugin.menus.find(
          (entry) => typeof entry?.path === "string" && LAUNCH.test(entry.path),
        )
      : null;
    return menu?.path || "";
  }

  async function reconnect() {
    const key = managementKey();
    if (!key) {
      message.textContent = OPEN_FROM_PLUGINS;
      return;
    }
    const stoppedPort = new URLSearchParams(window.location.hash.slice(1)).get(
      "port",
    );
    const started = Date.now();
    for (let attempt = 0; ; attempt += 1) {
      let path = "";
      try {
        path = await currentLaunchPath(key);
      } catch {
        // The core is restarting.
      }
      if (path === null) {
        message.textContent = OPEN_FROM_PLUGINS;
        return;
      }
      // Avoid bouncing back to an instance that just stopped answering.
      const stopped =
        path &&
        LAUNCH.exec(path)[1] === stoppedPort &&
        Date.now() - started < 15_000;
      if (path && !stopped && launch(path)) return;
      if (attempt === 3)
        message.textContent = "Waiting for Account Warmup to start…";
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(500 * 2 ** attempt, 5_000)),
      );
    }
  }

  if (window.location.search) {
    message.textContent = OPEN_FROM_PLUGINS;
  } else if (window.location.pathname === BASE + "/reconnect") {
    message.textContent = "Reconnecting to Account Warmup…";
    void reconnect();
  } else if (window.location.hash || !launch(window.location.pathname)) {
    message.textContent = OPEN_FROM_PLUGINS;
  }
})();
