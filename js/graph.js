const LABEL_GAP = 13;
const HIT_AREA_HEIGHT = 26;
const HEADER_HEIGHT = 58;
const ROW_HEIGHT = 46;
const MIN_VERTICAL_GAP = 34;
const TOP_OFFSET = 96;
const ARROW_LEN = 7;
const ARROW_HALF_WIDTH = 3.6;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 3;

const ERA_BANDS = [
  { label: "Középkor / Kora reneszánsz", start: 1250, end: 1490, color: "rgba(180, 155, 120, 0.10)" },
  { label: "Reneszánsz / Manierizmus", start: 1490, end: 1600, color: "rgba(140, 110, 75, 0.10)" },
  { label: "Barokk / Rokokó", start: 1600, end: 1780, color: "rgba(120, 135, 165, 0.10)" },
  { label: "Klasszicizmus / Romantika", start: 1780, end: 1855, color: "rgba(110, 145, 130, 0.10)" },
  { label: "Realizmus / Impresszionizmus", start: 1855, end: 1905, color: "rgba(75, 125, 175, 0.10)" },
  { label: "Modern / Kortárs", start: 1905, end: 2050, color: "rgba(165, 95, 85, 0.10)" }
];

let computedBaseHeight = 1400;
let fallbackZoomScale = 1;
let activeTimelineScale = null;
let lastScaleSignature = "";

function isD3Selection(value) {
  return Boolean(value && typeof value.select === "function" && typeof value.empty === "function");
}

function getBaseWidth() {
  return typeof baseWidth === "number" && baseWidth > 0 ? baseWidth : 3400;
}

function getBaseHeight() {
  return computedBaseHeight;
}

function setBaseHeight(nextHeight) {
  const value = Math.max(900, Math.ceil(nextHeight));
  computedBaseHeight = value;
  try {
    baseHeight = value;
  } catch (_) {}
}

function getZoomScale() {
  if (typeof window.__graphZoomScale === "number" && window.__graphZoomScale > 0) {
    return window.__graphZoomScale;
  }
  if (typeof zoomScale === "number" && zoomScale > 0) {
    return zoomScale;
  }
  return fallbackZoomScale;
}

function writeZoomScale(nextScale) {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(nextScale) || 1));
  fallbackZoomScale = clamped;
  window.__graphZoomScale = clamped;
  try {
    zoomScale = clamped;
  } catch (_) {}
  return clamped;
}

function setZoomScale(nextScale, anchorClientX = null) {
  const wrap = document.querySelector(".canvas-wrap");
  const prevScale = getZoomScale();
  const next = writeZoomScale(nextScale);

  if (wrap && prevScale > 0 && Math.abs(next - prevScale) > 0.0001) {
    const rect = wrap.getBoundingClientRect();
    const anchorX =
      typeof anchorClientX === "number" && Number.isFinite(anchorClientX)
        ? anchorClientX - rect.left
        : wrap.clientWidth / 2;
    const contentX = (wrap.scrollLeft + anchorX) / prevScale;
    applyTransform();
    wrap.scrollLeft = Math.max(0, contentX * next - anchorX);
    if (typeof syncHeaderHorizontalScroll === "function") {
      syncHeaderHorizontalScroll();
    }
    return next;
  }

  applyTransform();
  return next;
}

function resetZoomScale() {
  const wrap = document.querySelector(".canvas-wrap");
  writeZoomScale(1);
  applyTransform();
  wrap?.scrollTo({ left: 0, top: 0, behavior: "smooth" });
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
  const domainStart = minYear - 25;
  const domainEnd = maxYear + 35;
  const rangeStart = 140;
  const rangeEnd = Math.max(rangeStart + 400, width - 260);
  const sig = `${domainStart}:${domainEnd}:${rangeStart}:${rangeEnd}`;

  if (!activeTimelineScale) {
    activeTimelineScale = d3.scaleLinear();
  }

  if (sig !== lastScaleSignature) {
    lastScaleSignature = sig;
    activeTimelineScale.domain([domainStart, domainEnd]).range([rangeStart, rangeEnd]);
    if (typeof xScale === "function" && typeof xScale.domain === "function" && typeof xScale.range === "function") {
      xScale.domain([domainStart, domainEnd]).range([rangeStart, rangeEnd]);
    }
  }

  return activeTimelineScale;
}

function getXScale(nodes = []) {
  if (activeTimelineScale && lastScaleSignature) {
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
  if (isD3Selection(globalLayer) && !globalLayer.empty()) {
    return globalLayer;
  }
  if (globalLayer && globalLayer.nodeType === 1) {
    return d3.select(globalLayer);
  }
  const existing = currentSvg.select(`g.${className}`);
  return existing.empty() ? currentSvg.append("g").attr("class", className) : existing;
}

function ensureGraphLayers(forceOrder = false) {
  const currentSvg = getSvg();
  const currentHeader = getHeaderSvg();
  if (!isD3Selection(currentSvg) || currentSvg.empty()) {
    return { svg: null, headerSvg: currentHeader, erasLayer: null, edgesLayer: null, nodesLayer: null };
  }

  const eras = resolveLayer(currentSvg, typeof erasLayer !== "undefined" ? erasLayer : null, "eras-layer");
  const edges = resolveLayer(currentSvg, typeof edgesLayer !== "undefined" ? edgesLayer : null, "edges-layer");
  const nodes = resolveLayer(currentSvg, typeof nodesLayer !== "undefined" ? nodesLayer : null, "nodes-layer");

  if (forceOrder) {
    const svgNode = currentSvg.node();
    const erasNode = eras.node();
    const edgesNode = edges.node();
    const nodesNode = nodes.node();
    if (svgNode && erasNode && edgesNode && nodesNode) {
      if (erasNode.nextSibling !== edgesNode) svgNode.insertBefore(erasNode, edgesNode);
      if (edgesNode.nextSibling !== nodesNode) svgNode.insertBefore(edgesNode, nodesNode);
    }
  }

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
  if (zoomOutBtn) zoomOutBtn.disabled = scale <= MIN_ZOOM + 0.001;
  if (zoomInBtn) zoomInBtn.disabled = scale >= MAX_ZOOM - 0.001;
}

function updateMetaCount(nodeCount, edgeCount) {
  const metaEl = document.getElementById("metaCount");
  if (metaEl) {
    metaEl.textContent = `${nodeCount} művész · ${edgeCount} kapcsolat`;
  }
}

function updateHighlightState() {
  const { nodesLayer: nodes, edgesLayer: edges } = ensureGraphLayers(false);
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
  const measured = textNode && typeof textNode.getComputedTextLength === "function"
    ? textNode.getComputedTextLength()
    : 0;
  const textWidth = measured > 0 ? measured : Math.max(90, (d._labelWidth || 150) - 24);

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
  const { nodesLayer: nodes } = ensureGraphLayers(false);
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
      const tipX = x2 - dir * (radius + 1);
      const endX = edge.type === "master" ? tipX - dir * ARROW_LEN : x2 - dir * radius;

      const dx = Math.max(24, Math.abs(endX - startX) * 0.45);
      const c1x = startX + dir * dx;
      const c2x = endX - dir * dx;

      return {
        key: edge.id || `${edge.source}->${edge.target}:${edge.type || "rel"}:${idx}`,
        type: edge.type || "master",
        source,
        target,
        startX,
        y1,
        tipX,
        endX,
        y2,
        dir,
        pathData: `M ${startX} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${endX} ${y2}`
      };
    })
    .filter(Boolean);
}

function renderHeaderAxis(nodes = []) {
  const { headerSvg: currentHeader } = ensureGraphLayers(false);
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
  const { svg: currentSvg, erasLayer: eras } = ensureGraphLayers(true);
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
  const { edgesLayer: layer } = ensureGraphLayers(false);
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
      const dir = d.dir || (d.endX >= d.startX ? 1 : -1);
      const tipX = typeof d.tipX === "number" ? d.tipX : d.endX + dir * ARROW_LEN;
      const tipY = d.y2;
      const baseX = tipX - dir * ARROW_LEN;
      return `${tipX},${tipY} ${baseX},${tipY - ARROW_HALF_WIDTH} ${baseX},${tipY + ARROW_HALF_WIDTH}`;
    });
}

function applyTransform() {
  const { svg: currentSvg, headerSvg: currentHeader, nodesLayer: nodes } = ensureGraphLayers(false);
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

  requestAnimationFrame(() => {
    try {
      suppressNextCanvasClick = false;
    } catch (_) {}
  });
}

function renderGraph() {
  const { svg: currentSvg, edgesLayer: edgesLayerEl, nodesLayer: nodesLayerEl } = ensureGraphLayers(true);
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
    .style("pointer-events", "none")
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

window.setZoomScale = setZoomScale;
window.resetZoomScale = resetZoomScale;
