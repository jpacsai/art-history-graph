:root {
  --bg: #faf9f6;
  --panel: #ffffff;
  --border: #e2dfd7;
  --ink: #1c1917;
  --muted: #57534e;
  --accent: #8c2d19;
  --master: #2f5d8a;
  --friend: #3b7a57;
  --family: #9c4a6a;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  height: 100dvh;
  background: var(--bg);
  color: var(--ink);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  overflow: hidden;
}

body {
  display: flex;
  flex-direction: column;
}

.toolbar {
  flex: 0 0 auto;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  background: rgba(250, 249, 246, 0.96);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
}

.toolbar-title {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.toolbar-title h1 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}

.version-pill {
  font-size: 0.72rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: #1c1917;
  color: #faf9f6;
  white-space: nowrap;
}

.meta-pill,
.source-pill {
  font-size: 0.75rem;
  padding: 3px 9px;
  border-radius: 999px;
  background: #ece8df;
  color: var(--muted);
  white-space: nowrap;
}

.source-pill.ok {
  background: #dff0e6;
  color: #1f5c3a;
}

.source-pill.warn {
  background: #f7ead7;
  color: #7c4a12;
}

.toolbar-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.view-toggle {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  background: var(--panel);
}

.view-toggle button {
  border: 0;
  border-radius: 0;
}

.view-toggle button + button {
  border-left: 1px solid var(--border);
}

.view-toggle button.is-active,
.sort-btn.is-active {
  background: #1c1917;
  color: #faf9f6;
  border-color: #1c1917;
}

.toolbar-controls input[type="search"] {
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  font-size: 0.875rem;
  min-width: 210px;
  color: var(--ink);
}

.toolbar-controls button,
.sort-btn {
  padding: 6px 11px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  font-size: 0.85rem;
  color: var(--ink);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.toolbar-controls button:hover,
.sort-btn:hover {
  border-color: var(--ink);
  background: #f4f1ea;
}

.toolbar-controls button:disabled {
  opacity: 0.45;
  cursor: default;
}

.view-toggle button.is-active:hover,
.sort-btn.is-active:hover {
  background: #292524;
  border-color: #292524;
}

.workspace {
  flex: 1 1 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 310px;
  height: 100%;
  min-height: 0;
  width: 100%;
  overflow: hidden;
}

.workspace[data-view="list"] {
  grid-template-columns: minmax(0, 1fr);
}

.workspace[data-view="list"] .canvas-wrap,
.workspace[data-view="list"] .detail-panel {
  display: none;
}

.canvas-wrap {
  overflow-x: auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x pan-y;
  position: relative;
  background: var(--bg);
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

#graphSvg {
  display: block;
  flex-shrink: 0;
  touch-action: pan-x pan-y;
}

#stickyHeaderLayer {
  pointer-events: none;
}

#stickyBg {
  fill: rgba(250, 249, 246, 0.94);
}

.sticky-year-label {
  font-size: 12px;
  font-weight: 700;
  fill: #292524;
  paint-order: stroke;
  stroke: rgba(250, 249, 246, 0.92);
  stroke-width: 3px;
  stroke-linejoin: round;
}

.sticky-era-label {
  font-size: 11px;
  font-weight: 600;
  fill: #57534e;
  paint-order: stroke;
  stroke: rgba(250, 249, 246, 0.92);
  stroke-width: 3px;
  stroke-linejoin: round;
}

.edge {
  fill: none;
  stroke-width: 1.6;
  opacity: 0.55;
  transition: opacity 0.18s ease, stroke-width 0.18s ease;
}

.edge-master {
  stroke: var(--master);
}

.edge-friend {
  stroke: var(--friend);
}

.edge-family {
  stroke: var(--family);
}

.edge.is-highlighted {
  stroke-width: 3;
  opacity: 1;
}

.edge.is-dimmed,
.node.is-dimmed {
  opacity: 0.16;
}

.node {
  cursor: pointer;
  transition: opacity 0.18s ease;
}

.node circle {
  fill: #ffffff;
  stroke: #44403c;
  stroke-width: 2;
}

.node.is-hungarian circle {
  fill: #fff3ee;
  stroke: var(--accent);
  stroke-width: 2.6;
}

.node.is-selected circle {
  stroke-width: 3.5;
}

.node-name {
  font-size: 12px;
  fill: var(--ink);
  paint-order: stroke;
  stroke: rgba(250, 249, 246, 0.92);
  stroke-width: 3px;
  stroke-linejoin: round;
}

.detail-panel {
  border-left: 1px solid var(--border);
  background: var(--panel);
  padding: 16px;
  overflow-y: auto;
  min-width: 0;
  height: 100%;
}

.list-view {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 14px 20px 28px;
  background: var(--bg);
}

.list-toolbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0 12px;
  background: var(--bg);
  border-bottom: 1px solid var(--border);
  margin-bottom: 12px;
}

.list-sort-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.list-sort-label,
.list-count {
  font-size: 0.85rem;
  color: var(--muted);
}

.artist-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.artist-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.artist-row:hover {
  background: #f8f6f1;
}

.artist-row.is-selected {
  border-color: var(--accent);
  background: #fff6f3;
}

.artist-row-content {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.artist-row-line1 {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.artist-name {
  font-size: 0.98rem;
  font-weight: 700;
  color: var(--ink);
}

.artist-meta {
  font-size: 0.84rem;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
}

.artist-row-line2 {
  font-size: 0.85rem;
  line-height: 1.35;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.locate-btn {
  flex-shrink: 0;
  padding: 7px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  color: var(--ink);
  font-size: 0.82rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.locate-btn:hover {
  border-color: var(--accent);
  background: #fff3ee;
  color: var(--accent);
}

.panel-card h2 {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
}

.panel-card h3 {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--ink);
}

.panel-card .meta,
.panel-card .pron {
  font-size: 0.85rem;
  color: var(--muted);
  margin-top: 4px;
}

.panel-card .note {
  font-size: 0.88rem;
  line-height: 1.45;
  color: var(--ink);
}

.badge-hu {
  display: inline-block;
  font-size: 0.72rem;
  padding: 2px 8px;
  border-radius: 999px;
  background: #fde8e2;
  color: var(--accent);
  font-weight: 600;
  white-space: nowrap;
}

.rel-list {
  margin: 8px 0 0;
  padding-left: 18px;
  font-size: 0.875rem;
  line-height: 1.6;
}

.rel-type {
  font-weight: 600;
  color: var(--ink);
}

.rel-link {
  display: inline;
  padding: 1px 4px;
  margin-left: 2px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  cursor: pointer;
}

.rel-link:hover,
.rel-link:focus-visible {
  background: #fde8e2;
  outline: none;
}

.app-footer {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 16px;
  border-top: 1px solid var(--border);
  background: var(--bg);
  font-size: 0.8rem;
}

body:has(.workspace[data-view="list"]) .legend {
  visibility: hidden;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}

.swatch {
  display: inline-block;
  width: 12px;
  height: 3px;
  vertical-align: middle;
  margin-right: 4px;
}

.swatch.master {
  background: var(--master);
}

.swatch.friend {
  background: var(--friend);
}

.swatch.family {
  background: var(--family);
}

@media (max-width: 960px) {
  html,
  body {
    height: auto;
    overflow: auto;
  }

  .workspace {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(58vh, 68vh) auto;
    height: auto;
    overflow: visible;
  }

  .workspace[data-view="list"] {
    grid-template-rows: minmax(0, 1fr);
  }

  .canvas-wrap {
    height: 64vh;
  }

  .list-view {
    height: auto;
    min-height: 64vh;
    padding: 12px 14px 24px;
  }

  .artist-row {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px 12px;
    padding: 11px 13px;
  }

  .artist-row-line1 {
    flex-wrap: wrap;
    white-space: normal;
  }

  .artist-row-line2 {
    -webkit-line-clamp: 2;
  }

  .detail-panel {
    border-left: 0;
    border-top: 1px solid var(--border);
    height: auto;
    max-height: 36vh;
  }
}

@media print {
  @page {
    size: landscape;
    margin: 10mm;
  }

  .toolbar,
  .detail-panel,
  .app-footer {
    display: none !important;
  }

  html,
  body,
  .workspace {
    display: block;
    height: auto;
    min-height: 0;
    overflow: visible;
  }

  .canvas-wrap {
    overflow: visible;
    height: auto;
    min-height: 0;
  }

  #graphSvg {
    width: 100%;
    height: auto;
  }
}
