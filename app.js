let appVersion = "dev";

const ERAS = [
  { label: "Trecento / Korai reneszánsz", start: 1260, end: 1420, color: "#efeae0" },
  { label: "Reneszánsz / Manierizmus", start: 1420, end: 1600, color: "#e8ede7" },
  { label: "Barokk / Rokokó", start: 1600, end: 1780, color: "#ede7e2" },
  { label: "Romantika / Realizmus", start: 1780, end: 1865, color: "#e5ebf0" },
  { label: "Impresszionizmus / Posztimpresszionizmus", start: 1865, end: 1905, color: "#f1e8e4" },
  { label: "Modern / Expresszionizmus / Szürrealizmus", start: 1905, end: 1970, color: "#e7e5f0" },
  { label: "Kortárs", start: 1970, end: 2026, color: "#e9ece9" }
];

const EDGE_LABELS = {
  master: "Mester–tanítvány",
  friend: "Barátság / alkotótárs",
  family: "Családi / párkapcsolati"
};

const TIMELINE_START = 1260;
const TIMELINE_END = 2026;
const BASE_LEFT_PAD = 90;
const BASE_RIGHT_X = 3400;
const BASE_RIGHT_PAD = 180;
const ZOOM_MIN = 0.65;
const ZOOM_MAX = 3.5;
const STICKY_HEADER_HEIGHT = 58;

let graphData = { nodes: [], edges: [] };
let positionedNodes = [];
let selectedId = null;
let locatedId = null;
let locatedTimer = null;
let searchQuery = "";
let searchMatches = [];
let activeSearchIndex = -1;
let currentView = "canvas";
let sortBy = "year";
let sortDir = "asc";
let zoomScale = 1;
let loadError = null;
let totalWidth = BASE_RIGHT_X + BASE_RIGHT_PAD;
let totalHeight = 420;
let scrollClampTimer = null;

const svg = d3.select("#graphSvg");
const headerSvg = d3.select("#headerSvg");
const eraBandsLayer = d3.select("#eraBandsLayer");
const gridLayer = d3.select("#gridLayer");
const edgesLayer = d3.select("#edgesLayer");
const nodesLayer = d3.select("#nodesLayer");
const stickyEras = d3.select("#stickyEras");
const stickyYears = d3.select("#stickyYears");

const xBase = d3.scaleLinear().domain([TIMELINE_START, TIMELINE_END]).range([BASE_LEFT_PAD, BASE_RIGHT_X]);

async function loadVersion() {
  const pill = document.getElementById("versionPill");
  try {
    const res = await fetch(`./version.json?ts=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && data.version) {
      appVersion = String(data.version);
      pill.textContent = `v${appVersion}`;

      const link = document.getElementById("mainStylesheet");
      if (link) {
        link.href = `./styles.css?v=${encodeURIComponent(appVersion)}`;
      }
      return appVersion;
    }
  } catch (_) {
    // marad az alapértelmezett jelzés
  }
  pill.textContent = `v${appVersion}`;
  return appVersion;
}

async function loadGraphData(version) {
  const statusEl = document.getElementById("sourceStatus");
  try {
    const res = await fetch(`./artists.json?v=${encodeURIComponent(version)}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json.nodes) || !Array.isArray(json.edges)) {
      throw new Error("Érvénytelen JSON-séma (hiányzó nodes vagy edges tömb)");
    }
    loadError = null;
    statusEl.textContent = "Forrás: artists.json";
    statusEl.className = "source-pill ok";
    return json;
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Ismeretlen betöltési hiba";
    statusEl.textContent = "Forrás: hiba (artists.json nem érhető el)";
    statusEl.className = "source-pill warn";
    return { nodes: [], edges: [] };
  }
}

function estimateLabelWidth(node) {
  const text = `${node.name} (${node.born})`;
  return Math.max(140, text.length * 7.2 + 42);
}

function layoutNodes(nodes) {
  const sorted = [...nodes].sort((a, b) => a.born - b.born || a.name.localeCompare(b.name, "hu"));
  const laneEnds = [];
  const laneHeight = 52;
  const topOffset = 44;
  const gap = 24;

  return sorted.map((node) => {
    const x = xBase(node.born);
    const width = estimateLabelWidth(node);
    const leftEdge = x - 14;
    const rightEdge = x + width;

    let lane = laneEnds.findIndex((endX) => endX + gap <= leftEdge);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(rightEdge);
    } else {
      laneEnds[lane] = Math.max(laneEnds[lane], rightEdge);
    }

    return {
      ...node,
      x,
      y: topOffset + lane * laneHeight,
      _labelWidth: width
    };
  });
}

function getEffectiveWidth() {
  const wrap = document.querySelector(".canvas-wrap");
  const viewWidth = wrap ? wrap.clientWidth : 0;
  const baseSpan = BASE_RIGHT_X + BASE_RIGHT_PAD;
  const minWidth = Math.max(baseSpan, viewWidth + 1);
  return Math.round(minWidth * zoomScale);
}

function getEffectiveHeight() {
  const wrap = document.querySelector(".canvas-wrap");
  const viewHeight = wrap ? wrap.clientHeight : 0;
  const maxLaneY = d3.max(positionedNodes, (n) => n.y) || 90;
  const contentHeight = maxLaneY + 96;
  return Math.max(contentHeight, Math.min((viewHeight || contentHeight) - STICKY_HEADER_HEIGHT, 360));
}

function getScaledX(effectiveWidth) {
  const leftPad = BASE_LEFT_PAD * zoomScale;
  const rightX = Math.max(leftPad + 200, effectiveWidth - BASE_RIGHT_PAD * zoomScale);
  return d3.scaleLinear()
    .domain([TIMELINE_START, TIMELINE_END])
    .range([leftPad, rightX]);
}

function applySvgDimensions() {
  svg
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .attr("viewBox", `0 0 ${totalWidth} ${totalHeight}`)
    .style("width", `${totalWidth}px`)
    .style("height", `${totalHeight}px`)
    .style("min-width", `${totalWidth}px`);

  headerSvg
    .attr("width", totalWidth)
    .attr("height", STICKY_HEADER_HEIGHT)
    .attr("viewBox", `0 0 ${totalWidth} ${STICKY_HEADER_HEIGHT}`)
    .style("width", `${totalWidth}px`)
    .style("min-width", `${totalWidth}px`);
}

function syncHeaderHorizontalScroll() {
  const wrap = document.querySelector(".canvas-wrap");
  if (!wrap) return;
  headerSvg.style("transform", `translateX(${-wrap.scrollLeft}px)`);
}

function hasAnyNodeInViewport(wrap, xScale) {
  if (!positionedNodes.length || !wrap) return true;
  const left = wrap.scrollLeft;
  const right = left + wrap.clientWidth;
  const top = wrap.scrollTop;
  const bottom = wrap.scrollTop + Math.max(0, wrap.clientHeight - STICKY_HEADER_HEIGHT);

  return positionedNodes.some((n) => {
    const nx = xScale(n.born);
    const nw = n._labelWidth || 160;
    const xVisible = nx + nw >= left && nx <= right;
    const yVisible = n.y + 18 >= top && n.y - 18 <= bottom;
    return xVisible && yVisible;
  });
}

function snapToNearestNodeIfEmpty() {
  const wrap = document.querySelector(".canvas-wrap");
  if (!wrap || !positionedNodes.length || currentView !== "canvas") return;

  const xScale = getScaledX(totalWidth);
  if (hasAnyNodeInViewport(wrap, xScale)) return;

  const centerX = wrap.scrollLeft + wrap.clientWidth * 0.5;
  let nearest = positionedNodes[0];
  let bestDist = Infinity;

  for (const n of positionedNodes) {
    const dist = Math.abs(xScale(n.born) - centerX);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = n;
    }
  }

  const maxScrollLeft = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
  const maxScrollTop = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
  const targetLeft = Math.max(0, Math.min(maxScrollLeft, xScale(nearest.born) - wrap.clientWidth * 0.35));
  const targetTop = Math.max(0, Math.min(maxScrollTop, nearest.y - wrap.clientHeight * 0.45));

  wrap.scrollTo({ left: targetLeft, top: targetTop, behavior: "smooth" });
}

function scheduleEmptyViewportCheck() {
  if (scrollClampTimer) clearTimeout(scrollClampTimer);
  scrollClampTimer = setTimeout(snapToNearestNodeIfEmpty, 260);
}

function setZoomScale(nextScale, anchorClientX = null) {
  const wrap = document.querySelector(".canvas-wrap");
  const clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, nextScale));
  if (Math.abs(clamped - zoomScale) < 0.001) return;

  const prevWidth = totalWidth;
  const prevScrollLeft = wrap ? wrap.scrollLeft : 0;
  const rect = wrap ? wrap.getBoundingClientRect() : null;
  const localX = anchorClientX !== null && rect
    ? Math.max(0, anchorClientX - rect.left)
    : (wrap ? wrap.clientWidth * 0.5 : 0);
  const ratio = prevWidth > 0 ? (prevScrollLeft + localX) / prevWidth : 0;

  zoomScale = clamped;
  applyTransform();

  if (wrap) {
    const maxScrollLeft = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
    wrap.scrollLeft = Math.max(0, Math.min(maxScrollLeft, ratio * totalWidth - localX));
    syncHeaderHorizontalScroll();
    scheduleEmptyViewportCheck();
  }
}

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

function triggerLocatePulse(nodeId) {
  locatedId = null;
  nodesLayer.selectAll("g.node").classed("is-located", false);
  if (locatedTimer) clearTimeout(locatedTimer);

  requestAnimationFrame(() => {
    locatedId = nodeId;
    nodesLayer.selectAll("g.node").classed("is-located", (d) => d.id === locatedId);
    locatedTimer = setTimeout(() => {
      locatedId = null;
      nodesLayer.selectAll("g.node").classed("is-located", false);
    }, 850);
  });
}

function clearSelection({ clearMatchingSearch = false } = {}) {
  const prevSelected = selectedId ? graphData.nodes.find((n) => n.id === selectedId) : null;
  selectedId = null;

  if (
    clearMatchingSearch &&
    prevSelected &&
    searchInput &&
    searchQuery.trim().toLowerCase() === prevSelected.name.toLowerCase()
  ) {
    searchInput.value = "";
    searchQuery = "";
    syncSearchClearButton();
    closeSearchDropdown();
  }

  updateSelection();
}

function focusNode(nodeId, options = {}) {
  const { center = false, keepVisibleOnly = false } = options;
  const target = positionedNodes.find((n) => n.id === nodeId);
  if (!target) return;

  selectedId = nodeId;
  updateSelection();

  const wrap = document.querySelector(".canvas-wrap");
  if (!wrap) return;

  const xScale = getScaledX(totalWidth);
  const targetX = xScale(target.born);
  const targetY = target.y;

  const panel = document.getElementById("detailPanel");
  const isMobileOverlay = window.innerWidth <= 960 && panel?.classList.contains("has-selection");
  const panelRect = isMobileOverlay ? panel.getBoundingClientRect() : null;
  const wrapRect = wrap.getBoundingClientRect();
  const bottomOcclusion = isMobileOverlay && panelRect
    ? Math.max(0, wrapRect.bottom - panelRect.top) + 28
    : 0;

  const usableHeight = Math.max(120, wrap.clientHeight - STICKY_HEADER_HEIGHT - bottomOcclusion);
  const maxScrollLeft = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
  const maxScrollTop = Math.max(0, wrap.scrollHeight - wrap.clientHeight);

  if (keepVisibleOnly && isMobileOverlay && panelRect) {
    const nodeScreenY = wrapRect.top + STICKY_HEADER_HEIGHT + (targetY - wrap.scrollTop);
    const safeBottomY = panelRect.top - 28;
    const safeTopY = wrapRect.top + STICKY_HEADER_HEIGHT + 24;

    let desiredTop = wrap.scrollTop;
    if (nodeScreenY > safeBottomY) {
      desiredTop = wrap.scrollTop + (nodeScreenY - safeBottomY);
    } else if (nodeScreenY < safeTopY) {
      desiredTop = wrap.scrollTop - (safeTopY - nodeScreenY);
    }

    desiredTop = Math.max(0, Math.min(maxScrollTop, desiredTop));
    if (Math.abs(desiredTop - wrap.scrollTop) > 2) {
      wrap.scrollTo({ left: wrap.scrollLeft, top: desiredTop, behavior: "smooth" });
    }
    return;
  }

  const xRatio = center ? 0.5 : 0.35;
  const yCenterOffset = STICKY_HEADER_HEIGHT + usableHeight * 0.5;

  const desiredScrollLeft = Math.max(0, Math.min(maxScrollLeft, targetX - wrap.clientWidth * xRatio));
  const desiredScrollTop = Math.max(0, Math.min(maxScrollTop, targetY - yCenterOffset));

  wrap.scrollTo({
    left: desiredScrollLeft,
    top: desiredScrollTop,
    behavior: "smooth"
  });

  if (center) {
    triggerLocatePulse(nodeId);
  }
}

function renderGraph() {
  positionedNodes = layoutNodes(graphData.nodes);
  const byId = new Map(positionedNodes.map((n) => [n.id, n]));
  totalHeight = getEffectiveHeight();
  totalWidth = getEffectiveWidth();

  applySvgDimensions();

  const validEdges = graphData.edges.filter((e) => byId.has(e.source) && byId.has(e.target));

  nodesLayer.selectAll("g.node")
    .data(positionedNodes, (d) => d.id)
    .join((enter) => {
      const g = enter.append("g").attr("class", "node");
      g.append("circle").attr("r", 8);
      g.append("text").attr("class", "node-name").attr("dx", 13).attr("dy", 4);
      return g;
    })
    .classed("is-hungarian", (d) => Boolean(d.hungarian))
    .on("click", (event, d) => {
      event.stopPropagation();
      if (selectedId === d.id) {
        clearSelection({ clearMatchingSearch: true });
      } else {
        selectedId = d.id;
        updateSelection();
        requestAnimationFrame(() => focusNode(d.id, { center: false, keepVisibleOnly: true }));
      }
    })
    .select("text.node-name")
    .text((d) => `${d.name} (${d.born})`);

  document.getElementById("metaCount").textContent =
    `${graphData.nodes.length} művész · ${validEdges.length} kapcsolat`;

  applyTransform();
  updateSelection();
}

function applyTransform() {
  totalHeight = getEffectiveHeight();
  totalWidth = getEffectiveWidth();
  const xScale = getScaledX(totalWidth);
  const byId = new Map(positionedNodes.map((n) => [n.id, n]));

  applySvgDimensions();

  eraBandsLayer.selectAll("rect")
    .data(ERAS)
    .join("rect")
    .attr("x", (d) => xScale(d.start))
    .attr("y", 0)
    .attr("width", (d) => Math.max(0, xScale(d.end) - xScale(d.start)))
    .attr("height", totalHeight)
    .attr("fill", (d) => d.color)
    .attr("opacity", 0.55);

  const years = d3.range(1300, 2040, 50);
  gridLayer.selectAll("line")
    .data(years)
    .join("line")
    .attr("x1", (y) => xScale(y))
    .attr("x2", (y) => xScale(y))
    .attr("y1", 0)
    .attr("y2", totalHeight)
    .attr("stroke", "#d6d3cd")
    .attr("stroke-dasharray", "3 4");

  stickyEras.selectAll("text")
    .data(ERAS)
    .join("text")
    .attr("class", "sticky-era-label")
    .attr("x", (d) => (xScale(d.start) + xScale(d.end)) / 2)
    .attr("y", 45)
    .attr("text-anchor", "middle")
    .text((d) => d.label);

  stickyYears.selectAll("text")
    .data(years)
    .join("text")
    .attr("class", "sticky-year-label")
    .attr("x", (y) => xScale(y))
    .attr("y", 22)
    .attr("text-anchor", "middle")
    .text((y) => y);

  const validEdges = graphData.edges.filter((e) => byId.has(e.source) && byId.has(e.target));
  edgesLayer.selectAll("path")
    .data(validEdges)
    .join("path")
    .attr("class", (d) => `edge edge-${d.type}`)
    .attr("marker-end", (d) => (d.type === "master" ? "url(#arrow-master)" : null))
    .attr("d", (d) => {
      const s = byId.get(d.source);
      const t = byId.get(d.target);
      if (!s || !t) return "";
      const sx = xScale(s.born);
      const ex = xScale(t.born);
      const midX = (sx + ex) / 2;
      return `M ${sx} ${s.y} C ${midX} ${s.y}, ${midX} ${t.y}, ${ex} ${t.y}`;
    });

  nodesLayer.selectAll("g.node")
    .attr("transform", (d) => `translate(${xScale(d.born)}, ${d.y})`);

  syncHeaderHorizontalScroll();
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

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isSafeExternalUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch (_) {
    return false;
  }
}

function getWikipediaUrl(artist) {
  if (isSafeExternalUrl(artist.wikipedia)) return artist.wikipedia.trim();
  const lang = artist.hungarian ? "hu" : "en";
  return `https://${lang}.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(artist.name)}`;
}

function getWikiArtUrl(artist) {
  if (isSafeExternalUrl(artist.wikiart)) return artist.wikiart.trim();
  return `https://www.wikiart.org/en/Search/${encodeURIComponent(artist.name)}`;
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

function updateSelection() {
  const q = searchQuery.trim().toLowerCase();
  const connected = new Set();

  if (selectedId) {
    connected.add(selectedId);
    graphData.edges.forEach((e) => {
      if (e.source === selectedId) connected.add(e.target);
      if (e.target === selectedId) connected.add(e.source);
    });
  }

  nodesLayer.selectAll("g.node")
    .classed("is-selected", (d) => d.id === selectedId)
    .classed("is-located", (d) => d.id === locatedId)
    .classed("is-dimmed", (d) => {
      const matchesSearch = !q ||
        d.name.toLowerCase().includes(q) ||
        (d.movement || "").toLowerCase().includes(q);
      const matchesSelection = !selectedId || connected.has(d.id);
      return !(matchesSearch && matchesSelection);
    });

  edgesLayer.selectAll("path")
    .classed("is-highlighted", (d) => selectedId && (d.source === selectedId || d.target === selectedId))
    .classed("is-dimmed", (d) => selectedId && d.source !== selectedId && d.target !== selectedId);

  renderDetailPanel();
  if (currentView === "list") {
    renderArtistList();
  }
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

  panel.innerHTML = `
    <div class="panel-card">
      <div class="flex items-center justify-between gap-2">
        <h2>${escapeAttr(artist.name)}</h2>
        <div class="panel-header-actions">
          ${artist.hungarian ? '<span class="badge-hu">Magyar</span>' : ""}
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
      ${!artist.hungarian && artist.pronunciation ? `<p class="pron">Kiejtés: ${escapeAttr(artist.pronunciation)}</p>` : ""}
      ${artist.note ? `<p class="note mt-3">${escapeAttr(artist.note)}</p>` : ""}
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

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const moreMenuBtn = document.getElementById("moreMenuBtn");
const moreMenuPopover = document.getElementById("moreMenuPopover");

function closeMoreMenu() {
  if (!moreMenuPopover || !moreMenuBtn) return;
  moreMenuPopover.hidden = true;
  moreMenuBtn.setAttribute("aria-expanded", "false");
}

moreMenuBtn?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (!moreMenuPopover) return;
  const willOpen = moreMenuPopover.hidden;
  moreMenuPopover.hidden = !willOpen;
  moreMenuBtn.setAttribute("aria-expanded", String(willOpen));
});

document.addEventListener("click", (event) => {
  if (searchDropdown && !searchDropdown.hidden && !event.target.closest(".search-wrap")) {
    closeSearchDropdown();
  }
  if (!moreMenuPopover || moreMenuPopover.hidden) return;
  if (event.target.closest(".more-actions")) return;
  closeMoreMenu();
});

document.getElementById("viewCanvasBtn")?.addEventListener("click", () => setView("canvas"));
document.getElementById("viewListBtn")?.addEventListener("click", () => setView("list"));

document.getElementById("zoomOutBtn")?.addEventListener("click", () => setZoomScale(zoomScale / 1.2));
document.getElementById("zoomInBtn")?.addEventListener("click", () => setZoomScale(zoomScale * 1.2));

function handleSortClick(field) {
  if (sortBy === field) {
    sortDir = sortDir === "asc" ? "desc" : "asc";
  } else {
    sortBy = field;
    sortDir = "asc";
  }
  renderArtistList();
}

document.getElementById("sortYearBtn")?.addEventListener("click", () => handleSortClick("year"));
document.getElementById("sortNameBtn")?.addEventListener("click", () => handleSortClick("name"));

document.getElementById("artistListContainer")?.addEventListener("click", (event) => {
  const btn = event.target.closest(".locate-btn[data-locate-id]");
  if (!btn) return;
  const targetId = btn.getAttribute("data-locate-id");
  if (!targetId) return;

  selectedId = targetId;
  setView("canvas");
  requestAnimationFrame(() => {
    focusNode(targetId, { center: true });
  });
});

document.getElementById("detailPanel")?.addEventListener("click", (event) => {
  if (event.target.closest(".close-panel-btn")) {
    clearSelection({ clearMatchingSearch: true });
    return;
  }
  const centerBtn = event.target.closest(".center-artist-btn[data-center-id]");
  if (centerBtn) {
    const targetId = centerBtn.getAttribute("data-center-id");
    if (targetId) focusNode(targetId, { center: true });
    return;
  }
  const btn = event.target.closest(".rel-link[data-artist-id]");
  if (!btn) return;
  const targetId = btn.getAttribute("data-artist-id");
  if (targetId) focusNode(targetId, { center: true });
});

svg.on("click", () => {
  clearSelection({ clearMatchingSearch: true });
});

const canvasWrap = document.querySelector(".canvas-wrap");
canvasWrap?.addEventListener("scroll", () => {
  syncHeaderHorizontalScroll();
  scheduleEmptyViewportCheck();
}, { passive: true });

canvasWrap?.addEventListener("wheel", (event) => {
  if (!(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  const factor = event.deltaY < 0 ? 1.15 : 0.87;
  setZoomScale(zoomScale * factor, event.clientX);
}, { passive: false });

let pinchStartDist = 0;
let pinchStartScale = 1;
let pinchAnchorX = null;

function touchDistance(t1, t2) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

canvasWrap?.addEventListener("touchstart", (event) => {
  if (event.touches.length === 2 && currentView === "canvas") {
    pinchStartDist = touchDistance(event.touches[0], event.touches[1]);
    pinchStartScale = zoomScale;
    pinchAnchorX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
  }
}, { passive: true });

canvasWrap?.addEventListener("touchmove", (event) => {
  if (event.touches.length === 2 && pinchStartDist > 0 && currentView === "canvas") {
    event.preventDefault();
    const dist = touchDistance(event.touches[0], event.touches[1]);
    const anchorX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
    setZoomScale(pinchStartScale * (dist / pinchStartDist), anchorX || pinchAnchorX);
  }
}, { passive: false });

canvasWrap?.addEventListener("touchend", (event) => {
  if (event.touches.length < 2) {
    pinchStartDist = 0;
    pinchAnchorX = null;
  }
}, { passive: true });

window.addEventListener("resize", () => {
  if (graphData.nodes.length && currentView === "canvas") {
    applyTransform();
    scheduleEmptyViewportCheck();
  }
}, { passive: true });

const searchInput = document.getElementById("searchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const searchDropdown = document.getElementById("searchDropdown");

function syncSearchClearButton() {
  if (!clearSearchBtn || !searchInput) return;
  clearSearchBtn.classList.toggle("is-empty", searchInput.value.length === 0);
}

function closeSearchDropdown() {
  if (!searchDropdown || !searchInput) return;
  searchDropdown.hidden = true;
  searchDropdown.style.display = "none";
  activeSearchIndex = -1;
  searchInput.setAttribute("aria-expanded", "false");
}

function getSearchMatches() {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return [];

  return graphData.nodes
    .filter((d) =>
      d.name.toLowerCase().includes(q) ||
      (d.movement || "").toLowerCase().includes(q) ||
      (d.note || "").toLowerCase().includes(q)
    )
    .sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts || a.born - b.born || a.name.localeCompare(b.name, "hu");
    })
    .slice(0, 8);
}

function renderSearchDropdown() {
  if (!searchDropdown || !searchInput) return;

  const q = searchQuery.trim();
  if (!q) {
    searchMatches = [];
    closeSearchDropdown();
    return;
  }

  searchMatches = getSearchMatches();
  if (activeSearchIndex < 0 || activeSearchIndex >= searchMatches.length) {
    activeSearchIndex = searchMatches.length ? 0 : -1;
  }

  if (!searchMatches.length) {
    searchDropdown.innerHTML = `<li class="search-dropdown-empty">Nincs találat erre: „${escapeAttr(q)}”</li>`;
  } else {
    searchDropdown.innerHTML = searchMatches
      .map((artist, idx) => {
        const years = `${artist.born}–${artist.died ?? ""}`;
        const meta = [years, artist.movement].filter(Boolean).join(" · ");
        return `
          <li role="option" aria-selected="${idx === activeSearchIndex}">
            <button
              type="button"
              class="search-dropdown-item ${idx === activeSearchIndex ? "is-active" : ""}"
              data-search-id="${escapeAttr(artist.id)}"
            >
              <span class="search-dropdown-main">
                <span class="search-dropdown-name">${escapeAttr(artist.name)}</span>
                ${meta ? `<span class="search-dropdown-meta">${escapeAttr(meta)}</span>` : ""}
              </span>
              ${artist.hungarian ? '<span class="badge-hu">Magyar</span>' : ""}
            </button>
          </li>`;
      })
      .join("");
  }

  searchDropdown.hidden = false;
  searchDropdown.style.display = "block";
  searchInput.setAttribute("aria-expanded", "true");
}

function selectArtistFromSearch(artistId) {
  const artist = graphData.nodes.find((n) => n.id === artistId);
  if (!artist) return;

  selectedId = artist.id;
  searchInput.value = artist.name;
  searchQuery = artist.name;
  syncSearchClearButton();
  closeSearchDropdown();
  updateSelection();

  if (currentView === "canvas") {
    requestAnimationFrame(() => focusNode(artist.id, { center: true }));
  }
}

searchInput?.addEventListener("input", (e) => {
  searchQuery = e.target.value;
  activeSearchIndex = 0;
  syncSearchClearButton();
  updateSelection();
  renderSearchDropdown();
});

searchInput?.addEventListener("focus", () => {
  if (searchQuery.trim()) {
    renderSearchDropdown();
  }
});

searchInput?.addEventListener("keydown", (event) => {
  if (searchDropdown?.hidden) {
    if (event.key === "Escape") {
      searchInput.value = "";
      searchQuery = "";
      syncSearchClearButton();
      updateSelection();
    }
    return;
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (!searchMatches.length) return;
    activeSearchIndex = (activeSearchIndex + 1) % searchMatches.length;
    renderSearchDropdown();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    if (!searchMatches.length) return;
    activeSearchIndex = (activeSearchIndex - 1 + searchMatches.length) % searchMatches.length;
    renderSearchDropdown();
  } else if (event.key === "Enter") {
    if (activeSearchIndex >= 0 && searchMatches[activeSearchIndex]) {
      event.preventDefault();
      selectArtistFromSearch(searchMatches[activeSearchIndex].id);
    }
  } else if (event.key === "Escape") {
    closeSearchDropdown();
  }
});

searchDropdown?.addEventListener("click", (event) => {
  const btn = event.target.closest(".search-dropdown-item[data-search-id]");
  if (!btn) return;
  const targetId = btn.getAttribute("data-search-id");
  if (targetId) selectArtistFromSearch(targetId);
});

clearSearchBtn?.addEventListener("click", () => {
  if (!searchInput) return;
  searchInput.value = "";
  searchQuery = "";
  syncSearchClearButton();
  closeSearchDropdown();
  updateSelection();
  searchInput.focus();
});

syncSearchClearButton();

document.getElementById("resetZoomBtn")?.addEventListener("click", () => {
  zoomScale = 1;
  applyTransform();
  canvasWrap?.scrollTo({ left: 0, top: 0, behavior: "smooth" });
});

document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
  closeMoreMenu();
  downloadFile("artists.json", JSON.stringify(graphData, null, 2), "application/json");
});

document.getElementById("exportSvgBtn")?.addEventListener("click", () => {
  closeMoreMenu();
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(svg.node());
  downloadFile("art_history_graph.svg", source, "image/svg+xml;charset=utf-8");
});

document.getElementById("printBtn")?.addEventListener("click", () => {
  closeMoreMenu();
  window.print();
});

loadVersion()
  .then((version) => loadGraphData(version))
  .then((data) => {
    graphData = data;
    renderGraph();
    if (currentView === "list") {
      renderArtistList();
    }
  });
