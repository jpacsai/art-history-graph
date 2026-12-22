function setView(nextView) {
  currentView = nextView === "list" ? "list" : "canvas";

  const workspace = document.querySelector(".workspace");
  const listView = document.getElementById("listView");
  const canvasBtn = document.getElementById("viewCanvasBtn");
  const listBtn = document.getElementById("viewListBtn");

  if (workspace) {
    workspace.setAttribute("data-view", currentView);
  }

  if (listView) {
    listView.hidden = currentView !== "list";
  }

  if (canvasBtn) {
    const isCanvas = currentView === "canvas";
    canvasBtn.classList.toggle("is-active", isCanvas);
    canvasBtn.setAttribute("aria-pressed", String(isCanvas));
  }

  if (listBtn) {
    const isList = currentView === "list";
    listBtn.classList.toggle("is-active", isList);
    listBtn.setAttribute("aria-pressed", String(isList));
  }

  closeMoreMenu();
  closeSearchDropdown();

  if (currentView === "list") {
    renderArtistList();
  } else {
    renderDetailPanel();
    applyTransform();
    syncHeaderHorizontalScroll();
    scheduleEmptyViewportCheck();
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getRelationLabel(type) {
  switch (type) {
    case "master":
      return "Mester–tanítvány";
    case "friend":
      return "Barátság / alkotótárs";
    case "family":
      return "Családi / párkapcsolati";
    default:
      return "Kapcsolat";
  }
}

function buildExternalLinks(artist) {
  const links = [];
  const query = encodeURIComponent(artist.name || "");

  if (artist.wikipedia) {
    links.push({
      label: "Wikipédia-oldal ↗",
      href: artist.wikipedia,
      isFallback: false
    });
  } else if (query) {
    links.push({
      label: "Wikipédia-keresés ↗",
      href: `https://hu.wikipedia.org/wiki/Speci%C3%A1lis:Keres%C3%A9s?search=${query}`,
      isFallback: true
    });
  }

  if (artist.wikiart) {
    links.push({
      label: "WikiArt-oldal ↗",
      href: artist.wikiart,
      isFallback: false
    });
  } else if (query) {
    links.push({
      label: "WikiArt-keresés ↗",
      href: `https://www.wikiart.org/en/Search/${query}`,
      isFallback: true
    });
  }

  return links;
}

function renderDetailPanel() {
  const panel = document.getElementById("detailPanel");
  if (!panel) return;

  if (!selectedId) {
    panel.classList.remove("has-selection");
    panel.innerHTML = "";
    return;
  }

  const artist = graphData.nodes.find((n) => n.id === selectedId);
  if (!artist) {
    panel.classList.remove("has-selection");
    panel.innerHTML = "";
    return;
  }

  const byId = new Map(graphData.nodes.map((n) => [n.id, n]));
  const relations = [];

  graphData.edges.forEach((edge) => {
    if (edge.source === artist.id && byId.has(edge.target)) {
      const target = byId.get(edge.target);
      relations.push({
        type: edge.type,
        dir: edge.type === "master" ? "tanítványa" : "irányított",
        targetId: target.id,
        targetName: target.name
      });
    } else if (edge.target === artist.id && byId.has(edge.source)) {
      const source = byId.get(edge.source);
      relations.push({
        type: edge.type,
        dir: edge.type === "master" ? "mestere" : "kapcsolt",
        targetId: source.id,
        targetName: source.name
      });
    }
  });

  const lifeSpan = artist.died ? `${artist.born}–${artist.died}` : `${artist.born}–`;
  const metaParts = [lifeSpan];
  if (artist.movement) metaParts.push(artist.movement);

  const relHtml = relations.length
    ? `<ul class="rel-list">${relations.map((rel) => `
        <li>
          <span class="rel-type">${escapeHtml(getRelationLabel(rel.type))}:</span>
          <button type="button" class="rel-link" data-artist-id="${escapeHtml(rel.targetId)}">${escapeHtml(rel.targetName)}</button>
          <span class="rel-dir">(${escapeHtml(rel.dir)})</span>
        </li>
      `).join("")}</ul>`
    : `<ul class="rel-list"><li>Nincs rögzített kapcsolat.</li></ul>`;

  const extLinks = buildExternalLinks(artist);
  const extLinksHtml = extLinks.length
    ? `<div class="external-links">${extLinks.map((link) => `
        <a
          class="ext-link-btn${link.isFallback ? " is-fallback" : ""}"
          href="${escapeHtml(link.href)}"
          target="_blank"
          rel="noopener noreferrer"
        >${escapeHtml(link.label)}</a>
      `).join("")}</div>`
    : "";

  panel.innerHTML = `
    <article class="panel-card">
      <div class="panel-card-header">
        <div class="panel-title-group">
          <h2>${escapeHtml(artist.name)}</h2>
          ${artist.hungarian ? `<span class="badge-hu">Magyar</span>` : ""}
        </div>
        <div class="panel-header-actions">
          <button
            type="button"
            class="icon-action-btn center-artist-btn"
            data-center-id="${escapeHtml(artist.id)}"
            title="Középre igazítás"
            aria-label="Középre igazítás"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="12" cy="12" r="4"></circle>
              <line x1="12" y1="2" x2="12" y2="6"></line>
              <line x1="12" y1="18" x2="12" y2="22"></line>
              <line x1="2" y1="12" x2="6" y2="12"></line>
              <line x1="18" y1="12" x2="22" y2="12"></line>
            </svg>
          </button>
          <button
            type="button"
            class="icon-action-btn close-panel-btn"
            title="Bezárás"
            aria-label="Bezárás"
          >×</button>
        </div>
      </div>

      <div class="meta">${escapeHtml(metaParts.join(" · "))}</div>
      ${artist.pronunciation ? `<div class="pron">Kiejtés: ${escapeHtml(artist.pronunciation)}</div>` : ""}
      ${artist.note ? `<p class="note">${escapeHtml(artist.note)}</p>` : ""}

      <h3>Kapcsolatok</h3>
      ${relHtml}
      ${extLinksHtml}
    </article>
  `;

  panel.classList.add("has-selection");
}

function renderArtistList() {
  const container = document.getElementById("artistListContainer");
  const countEl = document.getElementById("listCount");
  const sortYearBtn = document.getElementById("sortYearBtn");
  const sortNameBtn = document.getElementById("sortNameBtn");
  if (!container) return;

  const q = searchQuery.trim().toLowerCase();
  const filtered = graphData.nodes.filter((node) => {
    if (!q) return true;
    return (
      (node.name || "").toLowerCase().includes(q) ||
      (node.movement || "").toLowerCase().includes(q) ||
      (node.note || "").toLowerCase().includes(q)
    );
  });

  const dir = sortDir === "desc" ? -1 : 1;
  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "name") {
      return (a.name || "").localeCompare(b.name || "", "hu") * dir || (a.born - b.born);
    }
    return (a.born - b.born) * dir || (a.name || "").localeCompare(b.name || "", "hu");
  });

  if (sortYearBtn) {
    const isYear = sortBy === "year";
    sortYearBtn.classList.toggle("is-active", isYear);
    sortYearBtn.textContent = isYear ? `Év ${sortDir === "desc" ? "↓" : "↑"}` : "Év ↑";
  }

  if (sortNameBtn) {
    const isName = sortBy === "name";
    sortNameBtn.classList.toggle("is-active", isName);
    sortNameBtn.textContent = isName ? `Név ${sortDir === "desc" ? "↓" : "↑"}` : "Név";
  }

  if (countEl) {
    countEl.textContent = `${sorted.length} művész`;
  }

  if (!sorted.length) {
    container.innerHTML = `<div class="search-dropdown-empty">Nincs találat a keresésre.</div>`;
    return;
  }

  container.innerHTML = sorted.map((artist) => {
    const lifeSpan = artist.died ? `${artist.born}–${artist.died}` : `${artist.born}–`;
    const metaParts = [lifeSpan];
    if (artist.movement) metaParts.push(artist.movement);

    const chips = [];
    if (artist.wikipedia) {
      chips.push(`<a class="ext-link-chip" href="${escapeHtml(artist.wikipedia)}" target="_blank" rel="noopener noreferrer">Wikipédia ↗</a>`);
    }
    if (artist.wikiart) {
      chips.push(`<a class="ext-link-chip" href="${escapeHtml(artist.wikiart)}" target="_blank" rel="noopener noreferrer">WikiArt ↗</a>`);
    }

    return `
      <div class="artist-row${artist.id === selectedId ? " is-selected" : ""}">
        <div class="artist-row-content">
          <div class="artist-row-line1">
            <span class="artist-name">${escapeHtml(artist.name)}</span>
            ${artist.hungarian ? `<span class="badge-hu">Magyar</span>` : ""}
            <span class="artist-meta">${escapeHtml(metaParts.join(" · "))}</span>
          </div>
          ${artist.note ? `<div class="artist-row-line2">${escapeHtml(artist.note)}</div>` : ""}
          ${chips.length ? `<div class="list-ext-links">${chips.join("")}</div>` : ""}
        </div>
        <button type="button" class="locate-btn" data-locate-id="${escapeHtml(artist.id)}">Hálózaton</button>
      </div>
    `;
  }).join("");
}
