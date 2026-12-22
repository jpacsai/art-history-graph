let appVersion = "dev";

let graphData = { nodes: [], edges: [] };
let positionedNodes = [];
let selectedId = null;
let locatedId = null;
let locatedTimer = null;
let searchQuery = "";
let searchMatches = [];
let activeSearchIndex = -1;
let currentView = "canvas";
let sortBy = "year";
let sortDir = "asc";
let zoomScale = 1;
let loadError = null;
let totalWidth = BASE_RIGHT_X + BASE_RIGHT_PAD;
let totalHeight = 420;
let scrollClampTimer = null;

let isMousePanning = false;
let hasMousePanned = false;
let suppressNextCanvasClick = false;
let panStartX = 0;
let panStartY = 0;
let panStartScrollLeft = 0;
let panStartScrollTop = 0;

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isSafeExternalUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch (_) {
    return false;
  }
}

function getWikipediaUrl(artist) {
  if (isSafeExternalUrl(artist.wikipedia)) return artist.wikipedia.trim();
  const lang = artist.hungarian ? "hu" : "en";
  return `https://${lang}.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(artist.name)}`;
}

function getWikiArtUrl(artist) {
  if (isSafeExternalUrl(artist.wikiart)) return artist.wikiart.trim();
  return `https://www.wikiart.org/en/Search/${encodeURIComponent(artist.name)}`;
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
