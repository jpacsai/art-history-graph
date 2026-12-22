const moreMenuBtn = document.getElementById("moreMenuBtn");
const moreMenuPopover = document.getElementById("moreMenuPopover");
const canvasWrap = document.querySelector(".canvas-wrap");

function closeMoreMenu() {
  if (!moreMenuPopover || !moreMenuBtn) return;
  moreMenuPopover.hidden = true;
  moreMenuBtn.setAttribute("aria-expanded", "false");
}

function handleOutsideInteraction(event) {
  if (searchDropdown && !searchDropdown.hidden && !event.target.closest(".search-wrap")) {
    closeSearchDropdown();
  }
  if (!moreMenuPopover || moreMenuPopover.hidden) return;
  if (event.target.closest(".more-actions")) return;
  closeMoreMenu();
}

function handleSortClick(field) {
  if (sortBy === field) {
    sortDir = sortDir === "asc" ? "desc" : "asc";
  } else {
    sortBy = field;
    sortDir = "asc";
  }
  renderArtistList();
}

function touchDistance(t1, t2) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function safeStopMousePan() {
  if (typeof stopMousePan === "function") {
    stopMousePan();
    return;
  }
  isMousePanning = false;
  canvasWrap?.classList.remove("is-grabbing");
  if (hasMousePanned) {
    suppressNextCanvasClick = true;
    requestAnimationFrame(() => {
      hasMousePanned = false;
    });
  }
}

function initEvents() {
  moreMenuBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!moreMenuPopover) return;
    const willOpen = moreMenuPopover.hidden;
    moreMenuPopover.hidden = !willOpen;
    moreMenuBtn.setAttribute("aria-expanded", String(willOpen));
  });

  document.addEventListener("click", handleOutsideInteraction);
  document.addEventListener("pointerdown", handleOutsideInteraction, { passive: true });
  document.addEventListener("touchstart", handleOutsideInteraction, { passive: true });

  document.getElementById("viewCanvasBtn")?.addEventListener("click", () => setView("canvas"));
  document.getElementById("viewListBtn")?.addEventListener("click", () => setView("list"));

  document.getElementById("zoomOutBtn")?.addEventListener("click", () => setZoomScale(zoomScale / 1.2));
  document.getElementById("zoomInBtn")?.addEventListener("click", () => setZoomScale(zoomScale * 1.2));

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

  if (typeof svg !== "undefined" && svg && typeof svg.on === "function") {
    svg.on("click", () => {
      if (suppressNextCanvasClick) {
        suppressNextCanvasClick = false;
        return;
      }
      clearSelection({ clearMatchingSearch: true });
    });
  }

  canvasWrap?.addEventListener("selectstart", (event) => {
    if (currentView === "canvas") {
      event.preventDefault();
    }
  });

  canvasWrap?.addEventListener("mousedown", (event) => {
    if (event.button !== 0 || currentView !== "canvas") return;
    if (event.target.closest("g.node, button, a, input, .timeline-sticky-header")) return;

    isMousePanning = true;
    hasMousePanned = false;
    panStartX = event.clientX;
    panStartY = event.clientY;
    panStartScrollLeft = canvasWrap.scrollLeft;
    panStartScrollTop = canvasWrap.scrollTop;
  });

  window.addEventListener("mousemove", (event) => {
    if (!isMousePanning || !canvasWrap) return;

    const dx = event.clientX - panStartX;
    const dy = event.clientY - panStartY;

    if (!hasMousePanned && Math.hypot(dx, dy) >= PAN_THRESHOLD_PX) {
      hasMousePanned = true;
      canvasWrap.classList.add("is-grabbing");
      closeSearchDropdown();
    }

    if (hasMousePanned) {
      canvasWrap.scrollLeft = panStartScrollLeft - dx;
      canvasWrap.scrollTop = panStartScrollTop - dy;
      syncHeaderHorizontalScroll();
    }
  });

  window.addEventListener("mouseup", safeStopMousePan);
  window.addEventListener("blur", safeStopMousePan);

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
    const originalSvg = typeof svg !== "undefined" ? svg.node() : null;
    if (!originalSvg) return;

    const clone = originalSvg.cloneNode(true);
    clone.querySelectorAll("rect.node-hit-area").forEach((el) => el.remove());

    const rootStyle = getComputedStyle(document.documentElement);
    const masterColor = rootStyle.getPropertyValue("--master").trim() || "#1d4ed8";
    const friendColor = rootStyle.getPropertyValue("--friend").trim() || "#15803d";
    const familyColor = rootStyle.getPropertyValue("--family").trim() || "#be185d";
    const accentColor = rootStyle.getPropertyValue("--accent").trim() || "#8c2d19";
    const inkColor = rootStyle.getPropertyValue("--ink").trim() || "#1c1917";
    const bgColor = rootStyle.getPropertyValue("--bg").trim() || "#faf9f6";

    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.style.backgroundColor = bgColor;

    clone.querySelectorAll("path.edge").forEach((el) => {
      el.setAttribute("fill", "none");
      if (el.classList.contains("edge-master")) {
        el.setAttribute("stroke", masterColor);
        el.setAttribute("stroke-width", el.classList.contains("is-highlighted") ? "3" : "1.8");
      } else if (el.classList.contains("edge-friend")) {
        el.setAttribute("stroke", friendColor);
        el.setAttribute("stroke-width", el.classList.contains("is-highlighted") ? "3" : "1.6");
      } else if (el.classList.contains("edge-family")) {
        el.setAttribute("stroke", familyColor);
        el.setAttribute("stroke-width", el.classList.contains("is-highlighted") ? "3" : "1.6");
      }
      el.setAttribute(
        "opacity",
        el.classList.contains("is-dimmed") ? "0.28" : (el.classList.contains("is-highlighted") ? "1" : "0.65")
      );
    });

    clone.querySelectorAll("polygon.edge-arrow").forEach((el) => {
      el.setAttribute("fill", masterColor);
      el.setAttribute("stroke", masterColor);
      el.setAttribute("stroke-width", "1");
      el.setAttribute("stroke-linejoin", "round");
      el.setAttribute(
        "opacity",
        el.classList.contains("is-dimmed") ? "0.25" : (el.classList.contains("is-highlighted") ? "1" : "0.92")
      );
    });

    clone.querySelectorAll("g.node").forEach((g) => {
      const isHu = g.classList.contains("is-hungarian");
      const isSel = g.classList.contains("is-selected");
      const isDim = g.classList.contains("is-dimmed");
      if (isDim) g.setAttribute("opacity", "0.28");

      const circle = g.querySelector("circle");
      if (circle) {
        circle.setAttribute("fill", isHu ? "#fff3ee" : "#ffffff");
        circle.setAttribute("stroke", isHu ? accentColor : "#44403c");
        circle.setAttribute("stroke-width", isSel ? "3.5" : (isHu ? "2.6" : "2"));
      }

      const text = g.querySelector("text.node-name");
      if (text) {
        text.setAttribute("font-family", "system-ui, -apple-system, sans-serif");
        text.setAttribute("font-size", "12");
        text.setAttribute("fill", inkColor);
        text.setAttribute("stroke", "rgba(250, 249, 246, 0.92)");
        text.setAttribute("stroke-width", "3");
        text.setAttribute("stroke-linejoin", "round");
        text.setAttribute("paint-order", "stroke");
      }
    });

    const serializer = new XMLSerializer();
    const source = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
    downloadFile("art_history_graph.svg", source, "image/svg+xml;charset=utf-8");
  });

  document.getElementById("printBtn")?.addEventListener("click", () => {
    closeMoreMenu();
    window.print();
  });

  let savedScrollLeft = 0;
  let savedScrollTop = 0;
  let savedZoomScale = null;

  window.addEventListener("beforeprint", () => {
    if (canvasWrap) {
      savedScrollLeft = canvasWrap.scrollLeft;
      savedScrollTop = canvasWrap.scrollTop;
      canvasWrap.scrollLeft = 0;
      canvasWrap.scrollTop = 0;
    }
    if (currentView === "canvas" && graphData.nodes.length && zoomScale !== 1) {
      savedZoomScale = zoomScale;
      zoomScale = 1;
      applyTransform();
    }
  });

  window.addEventListener("afterprint", () => {
    if (savedZoomScale !== null) {
      zoomScale = savedZoomScale;
      savedZoomScale = null;
      applyTransform();
    }
    if (canvasWrap) {
      canvasWrap.scrollLeft = savedScrollLeft;
      canvasWrap.scrollTop = savedScrollTop;
      syncHeaderHorizontalScroll();
    }
  });
}

initEvents();
initSearchEvents();

loadVersion()
  .then((version) => loadGraphData(version))
  .then((data) => {
    graphData = data;
    renderGraph();
    if (currentView === "list") {
      renderArtistList();
    }
  });
