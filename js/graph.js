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
