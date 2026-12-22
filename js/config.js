const ERAS = [
  { label: "Trecento / Korai reneszánsz", start: 1260, end: 1420, color: "#efeae0" },
  { label: "Reneszánsz / Manierizmus", start: 1420, end: 1600, color: "#e8ede7" },
  { label: "Barokk / Rokokó", start: 1600, end: 1780, color: "#ede7e2" },
  { label: "Romantika / Realizmus", start: 1780, end: 1865, color: "#e5ebf0" },
  { label: "Impresszionizmus / Posztimpresszionizmus", start: 1865, end: 1905, color: "#f1e8e4" },
  { label: "Modern / Expresszionizmus / Szürrealizmus", start: 1905, end: 1970, color: "#e7e5f0" },
  { label: "Kortárs", start: 1970, end: 2026, color: "#e9ece9" }
];

const EDGE_LABELS = {
  master: "Mester–tanítvány",
  friend: "Barátság / alkotótárs",
  family: "Családi / párkapcsolati"
};

const TIMELINE_START = 1260;
const TIMELINE_END = 2026;
const BASE_LEFT_PAD = 90;
const BASE_RIGHT_X = 3400;
const BASE_RIGHT_PAD = 180;
const ZOOM_MIN = 0.65;
const ZOOM_MAX = 3.5;
const STICKY_HEADER_HEIGHT = 58;
const PAN_THRESHOLD_PX = 5;
const NODE_RADIUS = 8;
const ARROW_CLEARANCE = 2.5; // kis lélegzet a kör pereme és a nyílhegy hegye között
