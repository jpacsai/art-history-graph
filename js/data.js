async function loadVersion() {
  const pill = document.getElementById("versionPill");
  try {
    const res = await fetch(`./version.json?ts=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && data.version) {
      appVersion = String(data.version);
      if (pill) pill.textContent = `v${appVersion}`;

      const link = document.getElementById("mainStylesheet");
      if (link) {
        link.href = `./styles.css?v=${encodeURIComponent(appVersion)}`;
      }
      return appVersion;
    }
  } catch (_) {
    // marad az alapértelmezett jelzés
  }
  if (pill) pill.textContent = `v${appVersion}`;
  return appVersion;
}

async function loadGraphData(version) {
  try {
    const res = await fetch(`./artists.json?v=${encodeURIComponent(version)}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json.nodes) || !Array.isArray(json.edges)) {
      throw new Error("Érvénytelen JSON-séma (hiányzó nodes vagy edges tömb)");
    }
    loadError = null;
    return json;
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Ismeretlen betöltési hiba";
    return { nodes: [], edges: [] };
  }
}
