const svg = d3.select("#graphSvg");
const headerSvg = d3.select("#headerSvg");
const eraBandsLayer = d3.select("#eraBandsLayer");
const gridLayer = d3.select("#gridLayer");
const edgesLayer = d3.select("#edgesLayer");
const nodesLayer = d3.select("#nodesLayer");
const arrowsLayer = d3.select("#arrowsLayer");
const stickyEras = d3.select("#stickyEras");
const stickyYears = d3.select("#stickyYears");

const xBase = d3.scaleLinear().domain([TIMELINE_START, TIMELINE_END]).range([BASE_LEFT_PAD, BASE_RIGHT_X]);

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
    typeof searchInput !== "undefined" &&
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

function cubicBezierPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y
  };
}

function cubicBezierTangent(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y)
  };
}

function getEdgeGeometry(sx, sy, ex, ey, edgeRadius) {
  const midX = (sx + ex) / 2;
  const p0 = { x: sx, y: sy };
  const p1 = { x: midX, y: sy };
  const p2 = { x: midX, y: ey };
  const p3 = { x: ex, y: ey };

  // Durva keresés visszafelé, majd bináris finomítás a pontos körperem-metszéshez.
  let farT = 0;
  let nearT = 1;
  for (let i = 1; i <= 120; i += 1) {
    const t = 1 - i / 120;
    const pt = cubicBezierPoint(p0, p1, p2, p3, t);
    if (Math.hypot(pt.x - ex, pt.y - ey) >= edgeRadius) {
      farT = t;
      break;
    }
    nearT = t;
  }

  for (let i = 0; i < 12; i += 1) {
    const midT = (farT + nearT) / 2;
    const pt = cubicBezierPoint(p0, p1, p2, p3, midT);
    if (Math.hypot(pt.x - ex, pt.y - ey) >= edgeRadius) {
      farT = midT;
    } else {
      nearT = midT;
    }
  }

  const endPt = cubicBezierPoint(p0, p1, p2, p3, farT);
  const tan = cubicBezierTangent(p0, p1, p2, p3, farT);
  const angleDeg = (Math.atan2(tan.y, tan.x) * 180) / Math.PI;

  // A nyílhegy tövét 1.5 px-szel a görbe végébe engedjük, hogy ne legyen rés.
  const len = Math.hypot(tan.x, tan.y) || 1;
  const pathEndX = endPt.x - (tan.x / len) * 1.5;
  const pathEndY = endPt.y - (tan.y / len) * 1.5;

  return {
    path: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${pathEndX} ${pathEndY}`,
    tipX: endPt.x,
    tipY: endPt.y,
    angleDeg
  };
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
      g.append("circle").attr("r", NODE_RADIUS);
      g.append("text").attr("class", "node-name").attr("dx", 13).attr("dy", 4);
      return g;
    })
    .classed("is-hungarian", (d) => Boolean(d.hungarian))
    .on("click", (event, d) => {
      event.stopPropagation();
      if (suppressNextCanvasClick) {
        suppressNextCanvasClick = false;
        return;
      }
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

  const metaCountEl = document.getElementById("metaCount");
  if (metaCountEl) {
    metaCountEl.textContent = `${graphData.nodes.length} művész · ${validEdges.length} kapcsolat`;
  }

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
  const masterEdges = validEdges.filter((e) => e.type === "master");

  edgesLayer.selectAll("path")
    .data(validEdges)
    .join("path")
    .attr("class", (d) => `edge edge-${d.type}`)
    .attr("marker-end", null)
    .attr("d", (d) => {
      const s = byId.get(d.source);
      const t = byId.get(d.target);
      if (!s || !t) return "";

      const sx = xScale(s.born);
      const ex = xScale(t.born);
      const midX = (sx + ex) / 2;

      if (d.type !== "master") {
        return `M ${sx} ${s.y} C ${midX} ${s.y}, ${midX} ${t.y}, ${ex} ${t.y}`;
      }

      const isHighlighted = selectedId && (d.source === selectedId || d.target === selectedId);
      const edgeRadius = NODE_RADIUS + (isHighlighted ? 5.5 : 3.5);
      return getEdgeGeometry(sx, s.y, ex, t.y, edgeRadius).path;
    });

  arrowsLayer.selectAll("polygon.edge-arrow")
    .data(masterEdges, (d) => `${d.source}->${d.target}`)
    .join("polygon")
    .attr("class", (d) => {
      const isHighlighted = selectedId && (d.source === selectedId || d.target === selectedId);
      const isDimmed = selectedId && !isHighlighted;
      return `edge-arrow${isHighlighted ? " is-highlighted" : ""}${isDimmed ? " is-dimmed" : ""}`;
    })
    .attr("points", "-9,-3.8 0,0 -9,3.8")
    .attr("transform", (d) => {
      const s = byId.get(d.source);
      const t = byId.get(d.target);
      if (!s || !t) return "";

      const sx = xScale(s.born);
      const ex = xScale(t.born);
      const isHighlighted = selectedId && (d.source === selectedId || d.target === selectedId);
      const edgeRadius = NODE_RADIUS + (isHighlighted ? 5.5 : 3.5);
      const geom = getEdgeGeometry(sx, s.y, ex, t.y, edgeRadius);
      return `translate(${geom.tipX}, ${geom.tipY}) rotate(${geom.angleDeg})`;
    });

  nodesLayer.selectAll("g.node")
    .attr("transform", (d) => `translate(${xScale(d.born)}, ${d.y})`);

  syncHeaderHorizontalScroll();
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
  applyTransform();
}

function stopMousePan() {
  const wrap = document.querySelector(".canvas-wrap");
  if (!isMousePanning) return;
  isMousePanning = false;
  wrap?.classList.remove("is-grabbing");

  if (hasMousePanned) {
    suppressNextCanvasClick = true;
    requestAnimationFrame(() => {
      suppressNextCanvasClick = false;
    });
  }
  hasMousePanned = false;
}
