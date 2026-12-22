function setView(view) {
  currentView = view === "list" ? "list" : "canvas";
  const workspace = document.querySelector(".workspace");
  const listView = document.getElementById("listView");
  const canvasBtn = document.getElementById("viewCanvasBtn");
  const listBtn = document.getElementById("viewListBtn");
  const resetZoomBtn = document.getElementById("resetZoomBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const exportSvgBtn = document.getElementById("exportSvgBtn");

  if (workspace) workspace.dataset.view = currentView;
  if (listView) listView.hidden = currentView !== "list";

  canvasBtn?.classList.toggle("is-active", currentView === "canvas");
  canvasBtn?.setAttribute("aria-pressed", String(currentView === "canvas"));
  listBtn?.classList.toggle("is-active", currentView === "list");
  listBtn?.setAttribute("aria-pressed", String(currentView === "list"));

  const isCanvas = currentView === "canvas";
  if (resetZoomBtn) resetZoomBtn.disabled = !isCanvas;
  if (zoomInBtn) zoomInBtn.disabled = !isCanvas;
  if (zoomOutBtn) zoomOutBtn.disabled = !isCanvas;
  if (exportSvgBtn) exportSvgBtn.disabled = !isCanvas;

  if (currentView === "list") {
    renderArtistList();
  } else {
    requestAnimationFrame(() => {
      applyTransform();
      syncHeaderHorizontalScroll();
      if (selectedId) focusNode(selectedId, { center: true });
      else snapToNearestNodeIfEmpty();
    });
  }
}

function getFilteredAndSortedArtists() {
  const q = searchQuery.trim().toLowerCase();
  const filtered = graphData.nodes.filter((d) => {
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      (d.movement || "").toLowerCase().includes(q) ||
      (d.note || "").toLowerCase().includes(q)
    );
  });

  const factor = sortDir === "asc" ? 1 : -1;
  return filtered.sort((a, b) => {
    if (sortBy === "name") {
      return a.name.localeCompare(b.name, "hu") * factor || (a.born - b.born) * factor;
    }
    return (a.born - b.born) * factor || a.name.localeCompare(b.name, "hu") * factor;
  });
}

function updateSortButtons() {
  const yearBtn = document.getElementById("sortYearBtn");
  const nameBtn = document.getElementById("sortNameBtn");
  const arrow = sortDir === "asc" ? "↑" : "↓";

  yearBtn?.classList.toggle("is-active", sortBy === "year");
  nameBtn?.classList.toggle("is-active", sortBy === "name");
  if (yearBtn) yearBtn.textContent = sortBy === "year" ? `Év ${arrow}` : "Év";
  if (nameBtn) nameBtn.textContent = sortBy === "name" ? `Név ${arrow}` : "Név";
}

function renderArtistList() {
  updateSortButtons();
  const container = document.getElementById("artistListContainer");
  const countEl = document.getElementById("listCount");

  if (loadError) {
    if (countEl) countEl.textContent = "Hiba";
    if (container) {
      container.innerHTML = `
        <div class="artist-row is-error">
          <div class="artist-row-content">
            <div class="artist-row-line1">
              <strong class="text-red-800">Nem sikerült betölteni az artists.json fájlt.</strong>
            </div>
            <div class="artist-row-line2">${escapeAttr(loadError)}</div>
          </div>
        </div>`;
    }
    return;
  }

  const artists = getFilteredAndSortedArtists();
  if (countEl) countEl.textContent = `${artists.length} művész`;

  if (!container) return;

  if (!artists.length) {
    container.innerHTML = `<div class="artist-row"><div class="artist-row-line1">Nincs találat a szűrésre.</div></div>`;
    return;
  }

  container.innerHTML = artists
    .map((artist) => {
      const years = `${artist.born}–${artist.died ?? ""}`;
      const metaParts = [years, artist.movement].filter(Boolean).join(" · ");
      const pronPart = !artist.hungarian && artist.pronunciation
        ? `Kiejtés: ${artist.pronunciation}`
        : "";
      const notePart = artist.note || "";
      const line2 = [notePart, pronPart].filter(Boolean).join(" · ");
      const wikiUrl = getWikipediaUrl(artist);
      const wikiArtUrl = getWikiArtUrl(artist);

      return `
        <div class="artist-row ${artist.id === selectedId ? "is-selected" : ""}">
          <div class="artist-row-content">
            <div class="artist-row-line1">
              <span class="artist-name">${escapeAttr(artist.name)}</span>
              ${artist.hungarian ? '<span class="badge-hu">Magyar</span>' : ""}
              ${metaParts ? `<span class="artist-meta">${escapeAttr(metaParts)}</span>` : ""}
            </div>
            <div class="artist-row-line2">${escapeAttr(line2 || "—")}</div>
            <div class="list-ext-links">
              <a
                href="${escapeAttr(wikiUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                class="ext-link-chip"
                title="${artist.wikipedia ? "Wikipédia-oldal megnyitása" : "Keresés a Wikipédián"}"
              >
                Wikipédia ↗
              </a>
              <a
                href="${escapeAttr(wikiArtUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                class="ext-link-chip"
                title="${artist.wikiart ? "WikiArt-oldal megnyitása" : "Keresés a WikiArton"}"
              >
                WikiArt ↗
              </a>
            </div>
          </div>
          <button type="button" class="locate-btn" data-locate-id="${escapeAttr(artist.id)}">
            Megjelenítés
          </button>
        </div>`;
    })
    .join("");
}

function renderDetailPanel() {
  const panel = document.getElementById("detailPanel");
  if (!panel) return;

  if (loadError) {
    panel.classList.remove("has-selection");
    panel.innerHTML = `
      <div class="panel-empty">
        <p class="font-medium text-red-800">Nem sikerült betölteni az artists.json fájlt.</p>
        <p class="text-sm text-stone-500 mt-1">${escapeAttr(loadError)}</p>
      </div>`;
    return;
  }

  const artist = graphData.nodes.find((n) => n.id === selectedId);
  panel.classList.toggle("has-selection", Boolean(artist));

  if (!artist) {
    panel.innerHTML = `
      <div class="panel-empty">
        <p class="font-medium">Válassz ki egy festőt a hálózaton.</p>
        <p class="text-sm text-stone-500 mt-1">
          A magyar művészek kiemelve jelennek meg; üres területre kattintva törölheted a kijelölést.
        </p>
      </div>`;
    return;
  }

  const rels = graphData.edges
    .filter((e) => e.source === artist.id || e.target === artist.id)
    .map((e) => {
      const otherId = e.source === artist.id ? e.target : e.source;
      const other = graphData.nodes.find((n) => n.id === otherId);
      const label = EDGE_LABELS[e.type] || e.type;
      const isMaster = e.type === "master";
      const dirText = isMaster
        ? (e.source === artist.id ? " → tanítványa" : " ← mestere")
        : "";
      if (!other) {
        return `<li><strong>${label}:</strong> ${escapeAttr(otherId)}${dirText ? `<span class="rel-dir">${dirText}</span>` : ""}</li>`;
      }
      return `
        <li>
          <span class="rel-type">${label}:</span>
          <button type="button" class="rel-link" data-artist-id="${escapeAttr(other.id)}">
            ${escapeAttr(other.name)} (${other.born})
          </button>${dirText ? `<span class="rel-dir">${dirText}</span>` : ""}
        </li>`;
    })
    .join("");

  const hasDirectWiki = isSafeExternalUrl(artist.wikipedia);
  const hasDirectWikiArt = isSafeExternalUrl(artist.wikiart);
  const wikiUrl = getWikipediaUrl(artist);
  const wikiLabel = hasDirectWiki ? "Wikipédia-oldal" : "Wikipédia-keresés";
  const wikiArtUrl = getWikiArtUrl(artist);
  const wikiArtLabel = hasDirectWikiArt ? "WikiArt-oldal" : "WikiArt-keresés";
  const pronHtml = !artist.hungarian && artist.pronunciation
    ? `<p class="pron">Kiejtés: ${escapeAttr(artist.pronunciation)}</p>`
    : "";
  const noteHtml = artist.note
    ? `<p class="note mt-3">${escapeAttr(artist.note)}</p>`
    : "";

  panel.innerHTML = `
    <div class="panel-card">
      <div class="panel-card-header">
        <div class="panel-title-group">
          <h2>${escapeAttr(artist.name)}</h2>
          ${artist.hungarian ? '<span class="badge-hu">Magyar</span>' : ""}
        </div>
        <div class="panel-header-actions">
          <button
            type="button"
            class="icon-action-btn center-artist-btn"
            data-center-id="${escapeAttr(artist.id)}"
            title="Középre a hálózaton"
            aria-label="Középre a hálózaton"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="12" cy="12" r="3"></circle>
              <circle cx="12" cy="12" r="7.5"></circle>
              <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22"></path>
            </svg>
          </button>
          <button
            type="button"
            class="icon-action-btn close-panel-btn"
            title="Bezárás"
            aria-label="Bezárás"
          >
            ×
          </button>
        </div>
      </div>
      <p class="meta">${artist.born}–${artist.died ?? ""} · ${escapeAttr(artist.movement || "")}</p>
      ${pronHtml}
      ${noteHtml}
      <h3 class="mt-4">Kapcsolatok</h3>
      <ul class="rel-list">${rels || "<li>Nincs rögzített kapcsolat.</li>"}</ul>
      <div class="external-links">
        <a
          href="${escapeAttr(wikiUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          class="ext-link-btn ${hasDirectWiki ? "is-direct" : "is-fallback"}"
        >
          ${escapeAttr(wikiLabel)} ↗
        </a>
        <a
          href="${escapeAttr(wikiArtUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          class="ext-link-btn ${hasDirectWikiArt ? "is-direct" : "is-fallback"}"
        >
          ${escapeAttr(wikiArtLabel)} ↗
        </a>
      </div>
    </div>`;
}
