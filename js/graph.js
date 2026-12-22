const LABEL_GAP = 13;
const HIT_AREA_HEIGHT = 26;

function getNodeRadius() {
  return typeof globalThis.NODE_RADIUS === "number" ? globalThis.NODE_RADIUS : 6;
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
  const maxYear = years.length ? Math.max(...years) : 2000;
  const span = Math.max(1, maxYear - minYear);
  const width = typeof baseWidth === "number" && baseWidth > 0 ? baseWidth : 3200;
  const rowHeight = 36;
  const topOffset = 90;
  const columnCounts = new Map();

  return nodes.map((node, index) => {
    const born = Number(node.born) || minYear;
    const bucket = Math.floor((born - minYear) / 25);
    const row = columnCounts.get(bucket) || 0;
    columnCounts.set(bucket, row + 1);

    const x = 120 + ((born - minYear) / span) * (width - 280);
    const y = topOffset + (row + (index % 2) * 0.25) * rowHeight;

    return {
      ...node,
      x,
      y,
      _labelWidth: Math.max(120, String(node.name || "").length * 8 + 48)
    };
  });
}

function buildRenderEdges(edges = [], byId = new Map()) {
  return edges
    .map((edge, idx) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      if (!source || !target) return null;

      const x1 = typeof xScale === "function" ? xScale(source.born) : source.x;
      const y1 = source.y;
      const x2 = typeof xScale === "function" ? xScale(target.born) : target.x;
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

function renderErasAndGrid() {
  if (!svg) return;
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
  const scaledWidth = baseWidth * zoomScale;
  const scaledHeight = baseHeight * zoomScale;

  svg
    .attr("width", scaledWidth)
    .attr("height", scaledHeight)
    .attr("viewBox", `0 0 ${baseWidth} ${baseHeight}`);

  headerSvg
    .attr("width", scaledWidth)
    .attr("height", 58)
    .attr("viewBox", `0 0 ${baseWidth} 58`);

  if (typeof renderStickyHeader === "function") {
    renderStickyHeader();
  }

  nodesLayer
    .selectAll("g.node")
    .attr("transform", (d) => `translate(${xScale(d.born)}, ${d.y})`);

  syncNodeHitAreas();
  syncHeaderHorizontalScroll();
  updateZoomButtons();
}

function renderGraph() {
  const radius = getNodeRadius();
  const positionedNodes = computeLayout(graphData.nodes);
  const byId = new Map(positionedNodes.map((n) => [n.id, n]));
  const edges = buildRenderEdges(graphData.edges, byId);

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
      selectArtist(d.id);
    });

  nodeMerged
    .select("text.node-name")
    .text((d) => `${d.name} (${d.born})`);

  updateMetaCount(positionedNodes.length, edges.length);
  applyTransform();
  updateHighlightState();
  renderDetailPanel();
}
