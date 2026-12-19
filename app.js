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

let graphData = { nodes: [], edges: [] };
let positionedNodes = [];
let selectedId = null;
let searchQuery = "";
let currentTransform = d3.zoomIdentity;
let loadError = null;
let totalWidth = 3580;
let totalHeight = 900;

const svg = d3.select("#graphSvg");
const eraBandsLayer = d3.select("#eraBandsLayer");
const gridLayer = d3.select("#gridLayer");
const edgesLayer = d3.select("#edgesLayer");
const nodesLayer = d3.select("#nodesLayer");
const stickyHeaderLayer = d3.select("#stickyHeaderLayer");
const stickyBg = d3.select("#stickyBg");
const stickyEras = d3.select("#stickyEras");
const stickyYears = d3.select("#stickyYears");

const xBase = d3.scaleLinear().domain([TIMELINE_START, TIMELINE_END]).range([90, 3400]);

const zoomBehavior = d3.zoom()
  .scaleExtent([0.65, 3.5])
  .translateExtent([[0, 0], [3580, 900]])
  .on("zoom", (event) => {
    currentTransform = clampTransform(event.transform);
    applyTransform();
  });

function clampTransform(transform) {
  const k = Math.max(0.65, Math.min(3.5, transform.k));
  const wrap = document.querySelector(".canvas-wrap");
  const viewWidth = wrap ? wrap.clientWidth : totalWidth;
  const scaledWidth = totalWidth * k;

  let tx = transform.x;
  if (scaledWidth <= viewWidth) {
    tx = 0;
  } else {
    const minTx = viewWidth - scaledWidth;
    tx = Math.max(minTx, Math.min(0, tx));
  }

  return d3.zoomIdentity.translate(tx, 0).scale(k);
}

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
  const topOffset = 104;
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

function focusNode(nodeId) {
  const target = positionedNodes.find((n) => n.id === nodeId);
  if (!target) return;

  selectedId = nodeId;
  updateSelection();

  const wrap = document.querySelector(".canvas-wrap");
  if (!wrap) return;

  const xScale = currentTransform.rescaleX(xBase);
  const targetX = xScale(target.born);
  const targetY = target.y;

  const maxScrollLeft = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
  const maxScrollTop = Math.max(0, wrap.scrollHeight - wrap.clientHeight);

  const desiredScrollLeft = Math.max(0, Math.min(maxScrollLeft, targetX - wrap.clientWidth * 0.45));
  const desiredScrollTop = Math.max(0, Math.min(maxScrollTop, targetY - wrap.clientHeight * 0.45));

  wrap.scrollTo({
    left: desiredScrollLeft,
    top: desiredScrollTop,
    behavior: "smooth"
  });
}

function renderGraph() {
  positionedNodes = layoutNodes(graphData.nodes);
  const byId = new Map(positionedNodes.map((n) => [n.id, n]));
  const maxLaneY = d3.max(positionedNodes, (n) => n.y) || 600;
  totalHeight = Math.max(maxLaneY + 140, 900);
  totalWidth = xBase.range()[1] + 180;

  zoomBehavior.translateExtent([[0, 0], [totalWidth, totalHeight]]);

  svg
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .attr("viewBox", `0 0 ${totalWidth} ${totalHeight}`);

  eraBandsLayer.selectAll("rect")
    .data(ERAS)
    .join("rect")
    .attr("x", (d) => xBase(d.start))
    .attr("y", 0)
    .attr("width", (d) => Math.max(0, xBase(d.end) - xBase(d.start)))
    .attr("height", totalHeight)
    .attr("fill", (d) => d.color)
    .attr("opacity", 0.55);

  const years = d3.range(1300, 2040, 50);
  gridLayer.selectAll("line")
    .data(years)
    .join("line")
    .attr("x1", (y) => xBase(y))
    .attr("x2", (y) => xBase(y))
    .attr("y1", 0)
    .attr("y2", totalHeight)
    .attr("stroke", "#d6d3cd")
    .attr("stroke-dasharray", "3 4");

  stickyBg.attr("width", totalWidth);

  stickyEras.selectAll("text")
    .data(ERAS)
    .join("text")
    .attr("class", "sticky-era-label")
    .attr("x", (d) => (xBase(d.start) + xBase(d.end)) / 2)
    .attr("y", 49)
    .attr("text-anchor", "middle")
    .text((d) => d.label);

  stickyYears.selectAll("text")
    .data(years)
    .join("text")
    .attr("class", "sticky-year-label")
    .attr("x", (y) => xBase(y))
    .attr("y", 24)
    .attr("text-anchor", "middle")
    .text((y) => y);

  const validEdges = graphData.edges.filter((e) => byId.has(e.source) && byId.has(e.target));
  edgesLayer.selectAll("path")
    .data(validEdges)
    .join("path")
    .attr("class", (d) => `edge edge-${d.type}`)
    .attr("d", (d) => {
      const s = byId.get(d.source);
      const t = byId.get(d.target);
      const midX = (s.x + t.x) / 2;
      return `M ${s.x} ${s.y} C ${midX} ${s.y}, ${midX} ${t.y}, ${t.x} ${t.y}`;
    });

  const nodeGroups = nodesLayer.selectAll("g.node")
    .data(positionedNodes, (d) => d.id)
    .join((enter) => {
      const g = enter.append("g").attr("class", "node");
      g.append("circle").attr("r", 8);
      g.append("text").attr("class", "node-name").attr("dx", 13).attr("dy", 4);
      return g;
    })
    .attr("transform", (d) => `translate(${d.x}, ${d.y})`)
    .classed("is-hungarian", (d) => Boolean(d.hungarian))
    .on("click", (event, d) => {
      event.stopPropagation();
      selectedId = selectedId === d.id ? null : d.id;
      updateSelection();
    });

  nodeGroups.select("text.node-name").text((d) => `${d.name} (${d.born})`);

  document.getElementById("metaCount").textContent =
    `${graphData.nodes.length} művész · ${validEdges.length} kapcsolat`;

  currentTransform = clampTransform(currentTransform);
  applyTransform();
  updateSelection();
}

function applyTransform() {
  const xScale = currentTransform.rescaleX(xBase);
  const byId = new Map(positionedNodes.map((n) => [n.id, n]));

  eraBandsLayer.selectAll("rect")
    .attr("x", (d) => xScale(d.start))
    .attr("width", (d) => Math.max(0, xScale(d.end) - xScale(d.start)));

  gridLayer.selectAll("line")
    .attr("x1", (y) => xScale(y))
    .attr("x2", (y) => xScale(y));

  edgesLayer.selectAll("path")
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

  const wrap = document.querySelector(".canvas-wrap");
  if (wrap) {
    const maxScrollLeft = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
    const maxScrollTop = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
    if (wrap.scrollLeft < 0) wrap.scrollLeft = 0;
    if (wrap.scrollLeft > maxScrollLeft) wrap.scrollLeft = maxScrollLeft;
    if (wrap.scrollTop < 0) wrap.scrollTop = 0;
    if (wrap.scrollTop > maxScrollTop) wrap.scrollTop = maxScrollTop;
  }

  const scrollTop = wrap ? wrap.scrollTop : 0;
  stickyHeaderLayer.attr("transform", `translate(0, ${scrollTop})`);

  stickyEras.selectAll("text")
    .attr("x", (d) => (xScale(d.start) + xScale(d.end)) / 2);
  stickyYears.selectAll("text")
    .attr("x", (y) => xScale(y));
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
}

function escapeAttr(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function renderDetailPanel() {
  const panel = document.getElementById("detailPanel");

  if (loadError) {
    panel.innerHTML = `
      <div class="panel-empty">
        <p class="font-medium text-red-800">Nem sikerült betölteni az artists.json fájlt.</p>
        <p class="text-sm text-stone-500 mt-1">${escapeAttr(loadError)}</p>
      </div>`;
    return;
  }

  const artist = graphData.nodes.find((n) => n.id === selectedId);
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
      if (!other) {
        return `<li><strong>${label}:</strong> ${escapeAttr(otherId)}</li>`;
      }
      return `
        <li>
          <span class="rel-type">${label}:</span>
          <button type="button" class="rel-link" data-artist-id="${escapeAttr(other.id)}">
            ${escapeAttr(other.name)} (${other.born})
          </button>
        </li>`;
    })
    .join("");

  panel.innerHTML = `
    <div class="panel-card">
      <div class="flex items-center justify-between gap-2">
        <h2>${escapeAttr(artist.name)}</h2>
        ${artist.hungarian ? '<span class="badge-hu">Magyar</span>' : ""}
      </div>
      <p class="meta">${artist.born}–${artist.died ?? ""} · ${escapeAttr(artist.movement || "")}</p>
      ${!artist.hungarian && artist.pronunciation ? `<p class="pron">Kiejtés: ${escapeAttr(artist.pronunciation)}</p>` : ""}
      ${artist.note ? `<p class="note mt-3">${escapeAttr(artist.note)}</p>` : ""}
      <h3 class="mt-4">Kapcsolatok</h3>
      <ul class="rel-list">${rels || "<li>Nincs rögzített kapcsolat.</li>"}</ul>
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

document.getElementById("detailPanel").addEventListener("click", (event) => {
  const btn = event.target.closest(".rel-link[data-artist-id]");
  if (!btn) return;
  const targetId = btn.getAttribute("data-artist-id");
  if (targetId) focusNode(targetId);
});

svg.call(zoomBehavior);
svg.on("click", () => {
  selectedId = null;
  updateSelection();
});

document.querySelector(".canvas-wrap").addEventListener("scroll", applyTransform, { passive: true });

document.getElementById("searchInput").addEventListener("input", (e) => {
  searchQuery = e.target.value;
  updateSelection();
});

document.getElementById("resetZoomBtn").addEventListener("click", () => {
  svg.transition().duration(250).call(zoomBehavior.transform, d3.zoomIdentity);
});

document.getElementById("exportJsonBtn").addEventListener("click", () => {
  downloadFile("artists.json", JSON.stringify(graphData, null, 2), "application/json");
});

document.getElementById("exportSvgBtn").addEventListener("click", () => {
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(svg.node());
  downloadFile("art_history_graph.svg", source, "image/svg+xml;charset=utf-8");
});

document.getElementById("printBtn").addEventListener("click", () => window.print());

loadVersion()
  .then((version) => loadGraphData(version))
  .then((data) => {
    graphData = data;
    renderGraph();
  });
