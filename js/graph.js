const LABEL_GAP = 13;
const HIT_AREA_HEIGHT = 26;

let fallbackBaseHeight = 1400;

function isD3Selection(value) {
  return Boolean(value && typeof value.select === "function" && typeof value.empty === "function");
}

function getBaseWidth() {
  return typeof baseWidth === "number" && baseWidth > 0 ? baseWidth : 3200;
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
  } catch (_) {
    // Ha külső const/read-only, a fallbackBaseHeight marad az irányadó
  }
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

function getHasMousePanned() {
  return typeof hasMousePanned === "boolean" ? hasMousePanned : false;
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

function getXScale(nodes = []) {
  if (typeof xScale === "function") {
    return xScale;
  }
  const years = nodes.map((n) => Number(n.born)).filter((y) => Number.isFinite(y));
  const minYear = years.length ? Math.min(...years) : 1300;
  const maxYear = years.length ? Math.max(...years) : 2050;
  return d3.scaleLinear().domain([minYear - 20, maxYear + 30]).range([120, getBaseWidth() - 220]);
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

function ensureGraphLayers() {
  const currentSvg = getSvg();
  const currentHeader = getHeaderSvg();
  if (!isD3Selection(currentSvg) || currentSvg.empty()) {
    return { svg: null, headerSvg: currentHeader, erasLayer: null, edgesLayer: null, nodesLayer: null };
  }

  const eras = resolveLayer(currentSvg, typeof erasLayer !== "undefined" ? erasLayer : null, "eras-layer");
  const edges = resolveLayer(currentSvg, typeof edgesLayer !== "undefined" ? edgesLayer : null, "edges-layer");
  const nodes = resolveLayer(currentSvg, typeof nodesLayer !== "undefined" ? nodesLayer : null, "nodes-layer");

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
  if (getHasMousePanned()) {
    try {
      suppressNextCanvasClick = true;
    } catch (_) {}
    requestAnimationFrame(() => {
      try {
        hasMousePanned = false;
      } catch (_) {}
    });
  }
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

function buildNodeHitBox(d, textNode) {
  const radius = getNodeRadius();
  const textWidth =
    textNode && typeof textNode.getComputedTextLength === "function"
      ? textNode.getComputedTextLength()
      : Math.max(90, (d._labelWidth || 140) - 24);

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
  const scaleX = getXScale(nodes);
  const width = getBaseWidth();
  const years = nodes.map((n) => Number(n.born)).filter((y) => Number.isFinite(y));
  const minYear = years.length ? Math.min(...years) : 1300;
  const maxYear = years.length ? Math.max(...years) : 2050;
  scaleX.domain([minYear - 20, maxYear + 30]).range([120, width - 220]);

  const rowHeight = 36;
  const topOffset = 90;
  const columnCounts = new Map();

  const positioned = nodes.map((node, index) => {
    const born = Number(node.born) || minYear;
    const bucket = Math.floor((born - minYear) / 25);
    const row = columnCounts.get(bucket) || 0;
    columnCounts.set(bucket, row + 1);

    const x = scaleX(born);
    const y = topOffset + (row + (index % 2) * 0.25) * rowHeight;

    return {
      ...node,
      x,
      y,
      _labelWidth: Math.max(120, String(node.name || "").length * 8 + 48)
    };
  });

  const maxY = positioned.reduce((acc, n) => Math.max(acc, n.y), topOffset);
  setBaseHeight(maxY + 120);
  return positioned;
}

function buildRenderEdges(edges = [], byId = new Map()) {
  const scaleX = getXScale(Array.from(byId.values()));
  return edges
    .map((edge, idx) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      if (!source || !target) return null;

      const x1 = scaleX(source.born);
      const y1 = source.y;
      const x2 = scaleX(target.born);
      const y2 = target.y;
      const midX = (x1 + x2) / 2;

      return {
        key: edge.id || `${edge.source}->${edge.target}:${edge.type || "rel"}:${idx}`,
        type: edge.type || "master",
        source,
        target,
        x1,
        y1,
        x2,
        y2,
        pathData: `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`
      };
    })
    .filter(Boolean);
}

function renderErasAndGrid(nodes = []) {
  const { svg: currentSvg, erasLayer: eras } = ensureGraphLayers();
  if (!currentSvg || !eras) return;

  const scaleX = getXScale(nodes);
  const height = getBaseHeight();
  const years = nodes.map((n) => Number(n.born)).filter((y) => Number.isFinite(y));
  const minYear = years.length ? Math.floor(Math.min(...years) / 50) * 50 : 1300;
  const maxYear = years.length ? Math.ceil(Math.max(...years) / 50) * 50 : 2050;
  const ticks = [];
  for (let yr = minYear; yr <= maxYear; yr += 50) {
    ticks.push(yr);
  }

  const lines = eras.selectAll("line.grid-year").data(ticks, (d) => d);
  lines.exit().remove();
  lines
    .enter()
    .append("line")
    .attr("class", "grid-year")
    .attr("stroke", "#e8e4dc")
    .attr("stroke-width", 1)
    .merge(lines)
    .attr("x1", (d) => scaleX(d))
    .attr("x2", (d) => scaleX(d))
    .attr("y1", 0)
    .attr("y2", height);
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
    .merge(arrowSel)
    .attr("points", (d) => {
      const angle = Math.atan2(d.y2 - d.y1, d.x2 - d.x1);
      const r = getNodeRadius() + 2;
      const tipX = d.x2 - Math.cos(angle) * r;
      const tipY = d.y2 - Math.sin(angle) * r;
      const backAngle = angle + Math.PI;
      const spread = 0.45;
      const len = 7;
      const lx = tipX + Math.cos(backAngle - spread) * len;
      const ly = tipY + Math.sin(backAngle - spread) * len;
      const rx = tipX + Math.cos(backAngle + spread) * len;
      const ry = tipY + Math.sin(backAngle + spread) * len;
      return `${tipX},${tipY} ${lx},${ly} ${rx},${ry}`;
    });
}

function applyTransform() {
  const { svg: currentSvg, headerSvg: currentHeader, nodesLayer: nodes } = ensureGraphLayers();
  if (!currentSvg) return;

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
      .attr("height", 58)
      .attr("viewBox", `0 0 ${width} 58`);
  }

  if (typeof renderStickyHeader === "function") {
    renderStickyHeader();
  }

  if (nodes) {
    const scaleX = getXScale(getGraphData().nodes || []);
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
    .attr("class", "node");

  nodeEnter
    .append("rect")
    .attr("class", "node-hit-area")
    .attr("fill", "transparent")
    .attr("stroke", "none");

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
    .on("click", (event, d) => {
      event.stopPropagation();
      if (getHasMousePanned()) return;
      if (typeof selectArtist === "function") {
        selectArtist(d.id);
      } else {
        try {
          selectedId = d.id;
        } catch (_) {}
        updateHighlightState();
        if (typeof renderDetailPanel === "function") renderDetailPanel();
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
