const LABEL_GAP = 13;
const HIT_AREA_HEIGHT = 26;

var baseWidth = typeof baseWidth === "number" && baseWidth > 0 ? baseWidth : 3200;
var baseHeight = typeof baseHeight === "number" && baseHeight > 0 ? baseHeight : 1400;
var zoomScale = typeof zoomScale === "number" && zoomScale > 0 ? zoomScale : 1;
var graphData = typeof graphData === "object" && graphData ? graphData : { nodes: [], edges: [] };
var selectedId = typeof selectedId === "undefined" ? null : selectedId;
var locatedId = typeof locatedId === "undefined" ? null : locatedId;
var hasMousePanned = typeof hasMousePanned === "boolean" ? hasMousePanned : false;
var isMousePanning = typeof isMousePanning === "boolean" ? isMousePanning : false;
var suppressNextCanvasClick = typeof suppressNextCanvasClick === "boolean" ? suppressNextCanvasClick : false;

var svg = typeof svg !== "undefined" && svg && typeof svg.select === "function" ? svg : d3.select("#graphSvg");
var headerSvg = typeof headerSvg !== "undefined" && headerSvg && typeof headerSvg.select === "function" ? headerSvg : d3.select("#headerSvg");

var erasLayer = typeof erasLayer !== "undefined" && erasLayer ? erasLayer : null;
var edgesLayer = typeof edgesLayer !== "undefined" && edgesLayer ? edgesLayer : null;
var nodesLayer = typeof nodesLayer !== "undefined" && nodesLayer ? nodesLayer : null;

var xScale =
  typeof xScale === "function"
    ? xScale
    : d3.scaleLinear().domain([1300, 2050]).range([120, baseWidth - 220]);

function getNodeRadius() {
  return typeof globalThis.NODE_RADIUS === "number" ? globalThis.NODE_RADIUS : 6;
}

function ensureGraphLayers() {
  if (!svg || typeof svg.empty !== "function" || svg.empty()) {
    svg = d3.select("#graphSvg");
  }
  if (!headerSvg || typeof headerSvg.empty !== "function" || headerSvg.empty()) {
    headerSvg = d3.select("#headerSvg");
  }
  if (!svg || svg.empty()) return;

  if (!erasLayer || erasLayer.empty()) {
    const existing = svg.select("g.eras-layer");
    erasLayer = existing.empty() ? svg.append("g").attr("class", "eras-layer") : existing;
    window.erasLayer = erasLayer;
  }

  if (!edgesLayer || edgesLayer.empty()) {
    const existing = svg.select("g.edges-layer");
    edgesLayer = existing.empty() ? svg.append("g").attr("class", "edges-layer") : existing;
    window.edgesLayer = edgesLayer;
  }

  if (!nodesLayer || nodesLayer.empty()) {
    const existing = svg.select("g.nodes-layer");
    nodesLayer = existing.empty() ? svg.append("g").attr("class", "nodes-layer") : existing;
    window.nodesLayer = nodesLayer;
  }
}

function stopMousePan() {
  isMousePanning = false;
  const wrap = document.querySelector(".canvas-wrap");
  wrap?.classList.remove("is-grabbing");
  if (hasMousePanned) {
    suppressNextCanvasClick = true;
    requestAnimationFrame(() => {
      hasMousePanned = false;
    });
  }
}

function updateZoomButtons() {
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  if (zoomOutBtn) zoomOutBtn.disabled = zoomScale <= 0.4;
  if (zoomInBtn) zoomInBtn.disabled = zoomScale >= 3;
}

function updateMetaCount(nodeCount, edgeCount) {
  const metaEl = document.getElementById("metaCount");
  if (metaEl) {
    metaEl.textContent = `${nodeCount} művész · ${edgeCount} kapcsolat`;
  }
}

function updateHighlightState() {
  if (!nodesLayer || !edgesLayer) return;

  const activeId = selectedId || locatedId;
  const connectedIds = new Set();

  if (activeId) {
    connectedIds.add(activeId);
    (graphData.edges || []).forEach((edge) => {
      if (edge.source === activeId) connectedIds.add(edge.target);
      if (edge.target === activeId) connectedIds.add(edge.source);
    });
  }

  nodesLayer.selectAll("g.node")
    .classed("is-selected", (d) => d.id === selectedId)
    .classed("is-located", (d) => d.id === locatedId)
    .classed("is-dimmed", (d) => Boolean(activeId) && !connectedIds.has(d.id));

  edgesLayer.selectAll("path.edge")
    .classed("is-highlighted", (d) => Boolean(activeId) && (d.source.id === activeId || d.target.id === activeId))
    .classed("is-dimmed", (d) => Boolean(activeId) && d.source.id !== activeId && d.target.id !== activeId);

  edgesLayer.selectAll("polygon.edge-arrow")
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
  if (!nodesLayer) return;
  nodesLayer.selectAll("g.node").each(function (d) {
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
  const years = nodes.map((n) => Number(n.born)).filter((y) => Number.isFinite(y));
  const minYear = years.length ? Math.min(...years) : 1300;
  const maxYear = years.length ? Math.max(...years) : 2050;
  xScale.domain([minYear - 20, maxYear + 30]).range([120, baseWidth - 220]);

  const rowHeight = 36;
  const topOffset = 90;
  const columnCounts = new Map();

  const positioned = nodes.map((node, index) => {
    const born = Number(node.born) || minYear;
    const bucket = Math.floor((born - minYear) / 25);
    const row = columnCounts.get(bucket) || 0;
    columnCounts.set(bucket, row + 1);

    const x = xScale(born);
    const y = topOffset + (row + (index % 2) * 0.25) * rowHeight;

    return {
      ...node,
      x,
      y,
      _labelWidth: Math.max(120, String(node.name || "").length * 8 + 48)
    };
  });

  const maxY = positioned.reduce((acc, n) => Math.max(acc, n.y), topOffset);
  baseHeight = Math.max(900, Math.ceil(maxY + 120));
  return positioned;
}

function buildRenderEdges(edges = [], byId = new Map()) {
  return edges
    .map((edge, idx) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      if (!source || !target) return null;

      const x1 = xScale(source.born);
      const y1 = source.y;
      const x2 = xScale(target.born);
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
  ensureGraphLayers();
  if (!svg || svg.empty() || !erasLayer) return;

  const years = nodes.map((n) => Number(n.born)).filter((y) => Number.isFinite(y));
  const minYear = years.length ? Math.floor(Math.min(...years) / 50) * 50 : 1300;
  const maxYear = years.length ? Math.ceil(Math.max(...years) / 50) * 50 : 2050;
  const ticks = [];
  for (let yr = minYear; yr <= maxYear; yr += 50) {
    ticks.push(yr);
  }

  const lines = erasLayer.selectAll("line.grid-year").data(ticks, (d) => d);
  lines.exit().remove();
  lines
    .enter()
    .append("line")
    .attr("class", "grid-year")
    .attr("stroke", "#e8e4dc")
    .attr("stroke-width", 1)
    .merge(lines)
    .attr("x1", (d) => xScale(d))
    .attr("x2", (d) => xScale(d))
    .attr("y1", 0)
    .attr("y2", baseHeight);
}

function renderArrows(edges = []) {
  if (!edgesLayer) return;
  const masterEdges = edges.filter((e) => e.type === "master");
  const arrowSel = edgesLayer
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
  ensureGraphLayers();
  if (!svg || svg.empty()) return;

  const scaledWidth = baseWidth * zoomScale;
  const scaledHeight = baseHeight * zoomScale;

  svg
    .attr("width", scaledWidth)
    .attr("height", scaledHeight)
    .attr("viewBox", `0 0 ${baseWidth} ${baseHeight}`);

  if (headerSvg && !headerSvg.empty()) {
    headerSvg
      .attr("width", scaledWidth)
      .attr("height", 58)
      .attr("viewBox", `0 0 ${baseWidth} 58`);
  }

  if (typeof renderStickyHeader === "function") {
    renderStickyHeader();
  }

  if (nodesLayer) {
    nodesLayer
      .selectAll("g.node")
      .attr("transform", (d) => `translate(${xScale(d.born)}, ${d.y})`);
  }

  syncNodeHitAreas();
  if (typeof syncHeaderHorizontalScroll === "function") {
    syncHeaderHorizontalScroll();
  }
  updateZoomButtons();
}

function renderGraph() {
  ensureGraphLayers();
  if (!svg || svg.empty() || !edgesLayer || !nodesLayer) return;

  const radius = getNodeRadius();
  const positionedNodes = computeLayout(graphData.nodes || []);
  const byId = new Map(positionedNodes.map((n) => [n.id, n]));
  const edges = buildRenderEdges(graphData.edges || [], byId);

  renderErasAndGrid(positionedNodes);

  const edgeSelection = edgesLayer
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

  const nodeSelection = nodesLayer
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

  nodeMerged
    .classed("is-hungarian", (d) => Boolean(d.hungarian))
    .classed("is-selected", (d) => d.id === selectedId)
    .classed("is-located", (d) => d.id === locatedId)
    .on("click", (event, d) => {
      event.stopPropagation();
      if (hasMousePanned) return;
      if (typeof selectArtist === "function") {
        selectArtist(d.id);
      } else {
        selectedId = d.id;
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
