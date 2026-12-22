const LABEL_GAP = 13;
const HIT_AREA_HEIGHT = 26;
const HEADER_HEIGHT = 58;
const ROW_HEIGHT = 46;
const MIN_VERTICAL_GAP = 34;
const TOP_OFFSET = 96;

const ERA_BANDS = [
  { label: "Középkor / Kora reneszánsz", start: 1250, end: 1490, color: "rgba(180, 155, 120, 0.10)" },
  { label: "Reneszánsz / Manierizmus", start: 1490, end: 1600, color: "rgba(140, 110, 75, 0.10)" },
  { label: "Barokk / Rokokó", start: 1600, end: 1780, color: "rgba(120, 135, 165, 0.10)" },
  { label: "Klasszicizmus / Romantika", start: 1780, end: 1855, color: "rgba(110, 145, 130, 0.10)" },
  { label: "Realizmus / Impresszionizmus", start: 1855, end: 1905, color: "rgba(75, 125, 175, 0.10)" },
  { label: "Modern / Kortárs", start: 1905, end: 2050, color: "rgba(165, 95, 85, 0.10)" }
];

let fallbackBaseHeight = 1400;
let activeTimelineScale = null;

function isD3Selection(value) {
  return Boolean(value && typeof value.select === "function" && typeof value.empty === "function");
}

function getBaseWidth() {
  return typeof baseWidth === "number" && baseWidth > 0 ? baseWidth : 3400;
}

function getBaseHeight() {
  if (typeof fallbackBaseHeight === "number" && fallbackBaseHeight > 0) {
    if (typeof baseHeight === "number" && baseHeight > 0) {
      return Math.max(baseHeight, fallbackBaseHeight);
    }
    return fallbackBaseHeight;
  }
  return typeof baseHeight === "number" && baseHeight > 0 ? baseHeight : 1400;
}

function setBaseHeight(nextHeight) {
  const value = Math.max(900, Math.ceil(nextHeight));
  fallbackBaseHeight = value;
  try {
    baseHeight = value;
  } catch (_) {}
}

function getZoomScale() {
  return typeof zoomScale === "number" && zoomScale > 0 ? zoomScale : 1;
}

function getGraphData() {
  return typeof graphData === "object" && graphData ? graphData : { nodes: [], edges: [] };
}

function getSelectedId() {
  return typeof selectedId === "undefined" ? null : selectedId;
}

function getLocatedId() {
  return typeof locatedId === "undefined" ? null : locatedId;
}

function getSvg() {
  if (typeof svg !== "undefined" && isD3Selection(svg)) {
    return svg;
  }
  return d3.select("#graphSvg");
}

function getHeaderSvg() {
  if (typeof headerSvg !== "undefined" && isD3Selection(headerSvg)) {
    return headerSvg;
  }
  return d3.select("#headerSvg");
}

function syncTimelineScale(nodes = []) {
  const width = getBaseWidth();
  const years = nodes.map((n) => Number(n.born)).filter((y) => Number.isFinite(y));
  const minYear = years.length ? Math.min(...years) : 1400;
  const maxYear = years.length ? Math.max(...years) : 2020;

  if (!activeTimelineScale) {
    activeTimelineScale = d3.scaleLinear();
  }
  activeTimelineScale.domain([minYear - 25, maxYear + 35]).range([140, width - 260]);

  if (typeof xScale === "function" && typeof xScale.domain === "function" && typeof xScale.range === "function") {
    xScale.domain(activeTimelineScale.domain()).range(activeTimelineScale.range());
  }

  return activeTimelineScale;
}

function getXScale(nodes = []) {
  if (activeTimelineScale) {
    return activeTimelineScale;
  }
  return syncTimelineScale(nodes);
}

function getNodeRadius() {
  if (typeof NODE_RADIUS === "number" && NODE_RADIUS > 0) return NODE_RADIUS;
  if (typeof globalThis.NODE_RADIUS === "number" && globalThis.NODE_RADIUS > 0) return globalThis.NODE_RADIUS;
  return 6;
}

function resolveLayer(currentSvg, globalLayer, className) {
  let layer;
  if (isD3Selection(globalLayer) && !globalLayer.empty()) {
    layer = globalLayer;
  } else if (globalLayer && globalLayer.nodeType === 1) {
    layer = d3.select(globalLayer);
  } else {
    const existing = currentSvg.select(`g.${className}`);
    layer = existing.empty() ? currentSvg.append("g").attr("class", className) : existing;
  }
  return layer;
}

function ensureGraphLayers() {
  const currentSvg = getSvg();
  const currentHeader = getHeaderSvg();
  if (!isD3Selection(currentSvg) || currentSvg.empty()) {
    return { svg: null, headerSvg: currentHeader, erasLayer: null, edgesLayer: null, nodesLayer: null };
  }

  const eras = resolveLayer(currentSvg, typeof erasLayer !== "undefined" ? erasLayer : null, "eras-layer");
  const edges = resolveLayer(currentSvg, typeof edgesLayer !== "undefined" ? edgesLayer : null, "edges-layer");
  const nodes = resolveLayer(currentSvg, typeof nodesLayer !== "undefined" ? nodesLayer : null, "nodes-layer");

  // Rétegsorrend biztosítása: eras -> edges -> nodes (a nodes legyen legfelül a kattintáshoz)
  eras.raise();
  edges.raise();
  nodes.raise();

  return {
    svg: currentSvg,
    headerSvg: currentHeader,
    erasLayer: eras,
    edgesLayer: edges,
    nodesLayer: nodes
  };
}

function stopMousePan() {
  const wrap = document.querySelector(".canvas-wrap");
  wrap?.classList.remove("is-grabbing");
  try {
    isMousePanning = false;
  } catch (_) {}
  try {
    if (hasMousePanned) {
      suppressNextCanvasClick = true;
      requestAnimationFrame(() => {
        try {
          hasMousePanned = false;
        } catch (_) {}
      });
    }
  } catch (_) {}
}

function updateZoomButtons() {
  const scale = getZoomScale();
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  if (zoomOutBtn) zoomOutBtn.disabled = scale <= 0.4;
  if (zoomInBtn) zoomInBtn.disabled = scale >= 3;
}

function updateMetaCount(nodeCount, edgeCount) {
  const metaEl = document.getElementById("metaCount");
  if (metaEl) {
    metaEl.textContent = `${nodeCount} művész · ${edgeCount} kapcsolat`;
  }
}

function updateHighlightState() {
  const { nodesLayer: nodes, edgesLayer: edges } = ensureGraphLayers();
  if (!nodes || !edges) return;

  const data = getGraphData();
  const selId = getSelectedId();
  const locId = getLocatedId();
  const activeId = selId || locId;
  const connectedIds = new Set();

  if (activeId) {
    connectedIds.add(activeId);
    (data.edges || []).forEach((edge) => {
      if (edge.source === activeId) connectedIds.add(edge.target);
      if (edge.target === activeId) connectedIds.add(edge.source);
    });
  }

  nodes.selectAll("g.node")
    .classed("is-selected", (d) => d.id === selId)
    .classed("is-located", (d) => d.id === locId)
    .classed("is-dimmed", (d) => Boolean(activeId) && !connectedIds.has(d.id));

  edges.selectAll("path.edge")
    .classed("is-highlighted", (d) => Boolean(activeId) && (d.source.id === activeId || d.target.id === activeId))
    .classed("is-dimmed", (d) => Boolean(activeId) && d.source.id !== activeId && d.target.id !== activeId);

  edges.selectAll("polygon.edge-arrow")
    .classed("is-highlighted", (d) => Boolean(activeId) && (d.source.id === activeId || d.target.id === activeId))
    .classed("is-dimmed", (d) => Boolean(activeId) && d.source.id !== activeId && d.target.id !== activeId);
}

function estimateLabelWidth(node) {
  const label = `${node.name || ""} (${node.born || ""})`;
  return Math.max(130, label.length * 7.2 + 32);
}

function buildNodeHitBox(d, textNode) {
  const radius = getNodeRadius();
  const textWidth =
    textNode && typeof textNode.getComputedTextLength === "function"
      ? textNode.getComputedTextLength()
      : Math.max(90, (d._labelWidth || 150) - 24);

  const x = -(radius + 4);
  const width = Math.max(radius * 2 + 18, LABEL_GAP + textWidth + 10);
  return {
    x,
    y: -HIT_AREA_HEIGHT / 2,
    width,
    height: HIT_AREA_HEIGHT
  };
}

function syncNodeHitAreas() {
  const { nodesLayer: nodes } = ensureGraphLayers();
  if (!nodes) return;

  nodes.selectAll("g.node").each(function (d) {
    const g = d3.select(this);
    const textNode = g.select("text.node-name").node();
    const box = buildNodeHitBox(d, textNode);

    g.select("rect.node-hit-area")
      .attr("x", box.x)
      .attr("y", box.y)
      .attr("width", box.width)
      .attr("height", box.height);
  });
}

function computeLayout(nodes = []) {
  const scaleX = syncTimelineScale(nodes);
  const [domainStart] = scaleX.domain();
  const minYear = domainStart + 25;

  const sorted = [...nodes].sort((a, b) => {
    const byYear = (Number(a.born) || 0) - (Number(b.born) || 0);
    if (byYear !== 0) return byYear;
    return String(a.name || "").localeCompare(String(b.name || ""), "hu");
  });

  const laneEndX = [];
  const positioned = [];

  sorted.forEach((node) => {
    const born = Number(node.born) || minYear;
    const x = scaleX(born);
    const labelWidth = estimateLabelWidth(node);
    const startX = x - getNodeRadius() - 8;
    const endX = x + LABEL_GAP + labelWidth + 24;

    let laneIndex = laneEndX.findIndex((prevEnd) => prevEnd <= startX);
    if (laneIndex === -1) {
      laneIndex = laneEndX.length;
      laneEndX.push(endX);
    } else {
      laneEndX[laneIndex] = endX;
    }

    const y = TOP_OFFSET + laneIndex * Math.max(ROW_HEIGHT, MIN_VERTICAL_GAP);

    positioned.push({
      ...node,
      x,
      y,
      _lane: laneIndex,
      _labelWidth: labelWidth
    });
  });

  const maxY = positioned.reduce((acc, n) => Math.max(acc, n.y), TOP_OFFSET);
  setBaseHeight(maxY + 140);
  return positioned;
}

function buildRenderEdges(edges = [], byId = new Map()) {
  const scaleX = getXScale(Array.from(byId.values()));
  const radius = getNodeRadius();
  const arrowLen = 7;

  return edges
    .map((edge, idx) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      if (!source || !target) return null;

      const x1 = scaleX(source.born);
      const y1 = source.y;
      const x2 = scaleX(target.born);
      const y2 = target.y;

      const dir = x2 >= x1 ? 1 : -1;
      const startX = x1 + dir * radius;
      const endX =
        edge.type === "master"
          ? x2 - dir * (radius + arrowLen + 1)
          : x2 - dir * radius;

      const dx = Math.abs(endX - startX);
      const offset = Math.max(24, dx * 0.45);
      const c1x = startX + dir * offset;
      const c2x = endX - dir * offset;

      return {
        key: edge.id || `${edge.source}->${edge.target}:${edge.type || "rel"}:${idx}`,
        type: edge.type || "master",
        source,
        target,
        x1: startX,
        y1,
        x2,
        y2,
        dir,
        pathData: `M ${startX} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${endX} ${y2}`
      };
    })
    .filter(Boolean);
}

function renderHeaderAxis(nodes = []) {
  const { headerSvg: currentHeader } = ensureGraphLayers();
  if (!isD3Selection(currentHeader) || currentHeader.empty()) return;

  const scaleX = syncTimelineScale(nodes);
  const width = getBaseWidth();
  const [domainStart, domainEnd] = scaleX.domain();
  const startTick = Math.floor(domainStart / 50) * 50;
  const endTick = Math.ceil(domainEnd / 50) * 50;

  const ticks = [];
  for (let yr = startTick; yr <= endTick; yr += 50) {
    ticks.push(yr);
  }

  const bands = ERA_BANDS
    .map((band) => {
      const x1 = Math.max(0, scaleX(Math.max(band.start, domainStart)));
      const x2 = Math.min(width, scaleX(Math.min(band.end, domainEnd)));
      return { ...band, x1, width: Math.max(0, x2 - x1) };
    })
    .filter((b) => b.width > 2);

  const bandLayer = currentHeader.select("g.header-bands").empty()
    ? currentHeader.append("g").attr("class", "header-bands")
    : currentHeader.select("g.header-bands");

  const tickLayer = currentHeader.select("g.header-ticks").empty()
    ? currentHeader.append("g").attr("class", "header-ticks")
    : currentHeader.select("g.header-ticks");

  const bandSel = bandLayer.selectAll("rect.era-band").data(bands, (d) => d.label);
  bandSel.exit().remove();
  bandSel
    .enter()
    .append("rect")
    .attr("class", "era-band")
    .attr("y", 0)
    .attr("height", 26)
    .merge(bandSel)
    .attr("x", (d) => d.x1)
    .attr("width", (d) => d.width)
    .attr("fill", (d) => d.color);

  const bandLabels = bandLayer.selectAll("text.era-label").data(bands, (d) => d.label);
  bandLabels.exit().remove();
  bandLabels
    .enter()
    .append("text")
    .attr("class", "era-label")
    .attr("y", 17)
    .attr("font-size", "11")
    .attr("font-weight", "600")
    .attr("fill", "#57534e")
    .merge(bandLabels)
    .attr("x", (d) => d.x1 + 8)
    .text((d) => (d.width > 95 ? d.label : ""));

  const tickLines = tickLayer.selectAll("line.header-tick").data(ticks, (d) => d);
  tickLines.exit().remove();
  tickLines
    .enter()
    .append("line")
    .attr("class", "header-tick")
    .attr("y1", 26)
    .attr("y2", HEADER_HEIGHT)
    .attr("stroke", "#d6d3d1")
    .attr("stroke-width", 1)
    .merge(tickLines)
    .attr("x1", (d) => scaleX(d))
    .attr("x2", (d) => scaleX(d));

  const tickLabels = tickLayer.selectAll("text.header-year").data(ticks, (d) => d);
  tickLabels.exit().remove();
  tickLabels
    .enter()
    .append("text")
    .attr("class", "header-year")
    .attr("y", 46)
    .attr("font-size", "11.5")
    .attr("font-weight", "500")
    .attr("fill", "#292524")
    .merge(tickLabels)
    .attr("x", (d) => scaleX(d) + 4)
    .text((d) => String(d));
}

function renderErasAndGrid(nodes = []) {
  const { svg: currentSvg, erasLayer: eras } = ensureGraphLayers();
  if (!currentSvg || !eras) return;

  const scaleX = syncTimelineScale(nodes);
  const height = getBaseHeight();
  const width = getBaseWidth();
  const [domainStart, domainEnd] = scaleX.domain();
  const startTick = Math.floor(domainStart / 50) * 50;
  const endTick = Math.ceil(domainEnd / 50) * 50;

  const ticks = [];
  for (let yr = startTick; yr <= endTick; yr += 50) {
    ticks.push(yr);
  }

  const bands = ERA_BANDS
    .map((band) => {
      const x1 = Math.max(0, scaleX(Math.max(band.start, domainStart)));
      const x2 = Math.min(width, scaleX(Math.min(band.end, domainEnd)));
      return { ...band, x1, width: Math.max(0, x2 - x1) };
    })
    .filter((b) => b.width > 2);

  const bgBands = eras.selectAll("rect.canvas-era-band").data(bands, (d) => d.label);
  bgBands.exit().remove();
  bgBands
    .enter()
    .append("rect")
    .attr("class", "canvas-era-band")
    .attr("y", 0)
    .merge(bgBands)
    .attr("x", (d) => d.x1)
    .attr("width", (d) => d.width)
    .attr("height", height)
    .attr("fill", (d) => d.color);

  const lines = eras.selectAll("line.grid-year").data(ticks, (d) => d);
  lines.exit().remove();
  lines
    .enter()
    .append("line")
    .attr("class", "grid-year")
    .attr("stroke", "#e7e5e4")
    .attr("stroke-width", 1)
    .merge(lines)
    .attr("x1", (d) => scaleX(d))
    .attr("x2", (d) => scaleX(d))
    .attr("y1", 0)
    .attr("y2", height);

  renderHeaderAxis(nodes);
}

function renderArrows(edges = []) {
  const { edgesLayer: layer } = ensureGraphLayers();
  if (!layer) return;

  const masterEdges = edges.filter((e) => e.type === "master");
  const arrowSel = layer
    .selectAll("polygon.edge-arrow")
    .data(masterEdges, (d) => d.key);

  arrowSel.exit().remove();

  arrowSel
    .enter()
    .append("polygon")
    .attr("class", "edge-arrow")
    .style("pointer-events", "none")
    .merge(arrowSel)
    .attr("points", (d) => {
      const dir = d.dir || (d.x2 >= d.x1 ? 1 : -1);
      const r = getNodeRadius();
      const tipX = d.x2 - dir * (r + 1);
      const tipY = d.y2;
      const len = 7;
      const halfWidth = 3.6;
      const baseX = tipX - dir * len;
      return `${tipX},${tipY} ${baseX},${tipY - halfWidth} ${baseX},${tipY + halfWidth}`;
    });
}

function applyTransform() {
  const { svg: currentSvg, headerSvg: currentHeader, nodesLayer: nodes } = ensureGraphLayers();
  if (!currentSvg) return;

  const nodesData = getGraphData().nodes || [];
  const scaleX = syncTimelineScale(nodesData);
  const width = getBaseWidth();
  const height = getBaseHeight();
  const scale = getZoomScale();
  const scaledWidth = width * scale;
  const scaledHeight = height * scale;

  currentSvg
    .attr("width", scaledWidth)
    .attr("height", scaledHeight)
    .attr("viewBox", `0 0 ${width} ${height}`);

  if (isD3Selection(currentHeader) && !currentHeader.empty()) {
    currentHeader
      .attr("width", scaledWidth)
      .attr("height", HEADER_HEIGHT)
      .attr("viewBox", `0 0 ${width} ${HEADER_HEIGHT}`);
  }

  renderHeaderAxis(nodesData);

  if (typeof renderStickyHeader === "function") {
    renderStickyHeader();
  }

  if (nodes) {
    nodes
      .selectAll("g.node")
      .attr("transform", (d) => `translate(${scaleX(d.born)}, ${d.y})`);
  }

  syncNodeHitAreas();
  if (typeof syncHeaderHorizontalScroll === "function") {
    syncHeaderHorizontalScroll();
  }
  updateZoomButtons();
}

function triggerNodeSelection(nodeData) {
  if (!nodeData || !nodeData.id) return;
  try {
    suppressNextCanvasClick = true;
  } catch (_) {}

  if (typeof selectArtist === "function") {
    selectArtist(nodeData.id);
  } else {
    try {
      selectedId = nodeData.id;
    } catch (_) {}
    updateHighlightState();
    if (typeof renderDetailPanel === "function") renderDetailPanel();
  }
}

function renderGraph() {
  const { svg: currentSvg, edgesLayer: edgesLayerEl, nodesLayer: nodesLayerEl } = ensureGraphLayers();
  if (!currentSvg || !edgesLayerEl || !nodesLayerEl) return;

  const data = getGraphData();
  const radius = getNodeRadius();
  const positionedNodes = computeLayout(data.nodes || []);
  const byId = new Map(positionedNodes.map((n) => [n.id, n]));
  const edges = buildRenderEdges(data.edges || [], byId);

  renderErasAndGrid(positionedNodes);

  const edgeSelection = edgesLayerEl
    .selectAll("path.edge")
    .data(edges, (d) => d.key);

  edgeSelection.exit().remove();

  edgeSelection
    .enter()
    .append("path")
    .attr("class", (d) => `edge edge-${d.type}`)
    .merge(edgeSelection)
    .attr("d", (d) => d.pathData);

  renderArrows(edges);

  const nodeSelection = nodesLayerEl
    .selectAll("g.node")
    .data(positionedNodes, (d) => d.id);

  nodeSelection.exit().remove();

  const nodeEnter = nodeSelection
    .enter()
    .append("g")
    .attr("class", "node")
    .style("cursor", "pointer");

  nodeEnter
    .append("rect")
    .attr("class", "node-hit-area")
    .attr("fill", "transparent")
    .attr("stroke", "none")
    .style("pointer-events", "all");

  nodeEnter
    .append("circle")
    .attr("r", radius);

  nodeEnter
    .append("text")
    .attr("class", "node-name")
    .attr("dx", LABEL_GAP)
    .attr("dy", 4);

  const nodeMerged = nodeEnter.merge(nodeSelection);
  const selId = getSelectedId();
  const locId = getLocatedId();

  nodeMerged
    .classed("is-hungarian", (d) => Boolean(d.hungarian))
    .classed("is-selected", (d) => d.id === selId)
    .classed("is-located", (d) => d.id === locId)
    .each(function (d) {
      this.__nodeData = d;
      if (!this.__clickBound) {
        this.__clickBound = true;
        this.addEventListener("click", (event) => {
          event.stopPropagation();
          event.stopImmediatePropagation();
          triggerNodeSelection(this.__nodeData);
        });
      }
    });

  nodeMerged
    .select("text.node-name")
    .text((d) => `${d.name} (${d.born})`);

  updateMetaCount(positionedNodes.length, edges.length);
  applyTransform();
  updateHighlightState();
  if (typeof renderDetailPanel === "function") {
    renderDetailPanel();
  }
}
