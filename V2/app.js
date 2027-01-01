// HarderBPM V2 only. The main homepage uses its own app.js.
const byId = id => document.getElementById(id);
const list = byId("station-list");
const menuButton = byId("mobile-menu-button");
const navigation = byId("main-navigation");
const playerButton = byId("player-button");
const volume = byId("volume-slider");
const filterBar = byId("station-filter");
const statusEndpoint = "https://harderbpm-stream-status.robbertinlog.workers.dev";
let stations = [];
let monitor = new Map();
let filter = "";
let selected = null;
let active = null;
let state = "idle";
let picker = null;

function setMenu(open) {
  navigation.classList.toggle("open", open);
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
menuButton.addEventListener("click", () => setMenu(menuButton.getAttribute("aria-expanded") !== "true"));
navigation.querySelectorAll("a").forEach(link => link.addEventListener("click", () => setMenu(false)));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menuButton.focus();
  }
});

const textElement = (tag, cls, value) => {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  element.textContent = value;
  return element;
};
const stationStatus = station => monitor.get(station.name) || "unknown";
const isActive = () => state === "playing" || state === "connecting" || state === "buffering";

function refreshButtons() {
  list.querySelectorAll(".station-card").forEach(card => {
    const station = stations[Number(card.dataset.index)];
    const current = station === selected;
    card.classList.toggle("active", current);
    const button = card.querySelector("button");
    const stop = current && isActive();
    button.textContent = stop ? "Pause" : stationStatus(station) === "offline" ? "Try anyway" : "Listen live";
    button.setAttribute("aria-label", (stop ? "Pause " : "Listen to ") + station.name);
  });
  picker?.setSelected(selected);
  playerButton.disabled = !selected;
  const report = byId("player-report");
  report.disabled = !selected;
  report.dataset.reportStation = selected?.name || "";
  playerButton.textContent = isActive() ? "❚❚" : "▶";
  playerButton.setAttribute("aria-label", isActive() ? "Pause radio" : "Play radio");
}

function updatePlayer(nextState, message) {
  state = nextState;
  byId("player-state").textContent = message;
  refreshButtons();
}

function renderStations() {
  list.replaceChildren();
  const shown = stations.filter(station => !filter || station.genre === filter);
  filterBar.hidden = !filter;
  byId("station-filter-label").textContent = filter ? filter + " · " + shown.length + " stations" : "";
  if (!shown.length) {
    list.append(textElement("p", "", "No stations in this genre yet."));
    return;
  }
  for (const station of shown) {
    const card = document.createElement("article");
    card.className = "station-card";
    card.dataset.index = String(stations.indexOf(station));
    const status = stationStatus(station);
    const button = textElement("button", "station-play-button", "Listen live");
    button.type = "button";
    button.addEventListener("click", () => toggleStation(station));
    const report = textElement("button", "station-report", "⚑ Report a problem");
    report.type = "button";
    report.dataset.reportStation = station.name;
    card.append(
      textElement("div", "station-initials", station.shortName || "BPM"),
      textElement("h3", "", station.name),
      textElement("p", "station-genre", station.genre),
      textElement("p", "station-status " + status, "Monitor: " + status),
      button, report
    );
    list.append(card);
  }
  refreshButtons();
}

document.querySelectorAll("[data-genre]").forEach(link => {
  link.addEventListener("click", () => {
    filter = link.dataset.genre;
    renderStations();
  });
});
byId("clear-filter").addEventListener("click", () => {
  filter = "";
  renderStations();
});
document.querySelector(".primary-button").addEventListener("click", () => {
  filter = "";
  renderStations();
});

function disposeAudio() {
  if (!active) return;
  const previous = active;
  active = null;
  previous.controller.abort();
  clearTimeout(previous.timer);
  previous.element.pause();
  previous.element.removeAttribute("src");
  previous.element.load();
}

function setSelectedStation(station) {
  selected = station;
  byId("player-station-name").textContent = station.name;
  byId("player-station-genre").textContent = station.genre;
  byId("player-artwork").textContent = station.shortName || "BPM";
}

function chooseStation(station) {
  // A tile click is the user's explicit playback gesture. Keep an active
  // selection running; selecting a paused or failed station starts it again.
  if (station === selected && isActive()) return;
  startStation(station);
}

function startStation(station) {
  disposeAudio();
  setSelectedStation(station);
  // A fresh element per attempt isolates delayed events from previous stations.
  const previous = byId("audio-player");
  const element = previous.cloneNode(false);
  element.removeAttribute("src");
  element.preload = "none";
  element.volume = Number(volume.value);
  element.muted = false;
  previous.replaceWith(element);
  const attempt = { element, controller: new AbortController(), timer: null };
  active = attempt;
  const current = () => active === attempt;
  const on = (event, fn) => element.addEventListener(event, () => {
    if (current()) fn();
  }, { signal: attempt.controller.signal });
  const fail = () => {
    if (!current()) return;
    disposeAudio();
    updatePlayer("error", "Could not start stream. Try again.");
  };
  on("playing", () => {
    clearTimeout(attempt.timer);
    updatePlayer("playing", "Playing on this device");
  });
  on("waiting", () => updatePlayer("buffering", "Buffering…"));
  on("stalled", () => updatePlayer("buffering", "Waiting for stream…"));
  on("error", fail);
  on("ended", () => { disposeAudio(); updatePlayer("paused", "Stream ended"); });
  updatePlayer("connecting", "Connecting…");
  attempt.timer = setTimeout(fail, 15000);
  // Only initiate a stream in response to an explicit tile or Play click.
  try {
    element.src = station.stream;
    Promise.resolve(element.play()).catch(fail);
  } catch {
    fail();
  }
}

function toggleStation(station) {
  if (station === selected && isActive()) {
    disposeAudio();
    updatePlayer("paused", "Paused");
  } else {
    startStation(station);
  }
}
playerButton.addEventListener("click", () => { if (selected) toggleStation(selected); });
volume.addEventListener("input", () => { if (active) active.element.volume = Number(volume.value); });

async function loadMonitor() {
  try {
    const response = await fetch(statusEndpoint, { signal: AbortSignal.timeout(6000), cache: "no-store" });
    if (!response.ok) throw new Error("Status unavailable");
    const data = await response.json();
    if (!Array.isArray(data.stations)) throw new Error("Invalid status data");
    monitor = new Map(data.stations.filter(item =>
      typeof item.station === "string" && ["online","unstable","offline"].includes(item.status)
    ).map(item => [item.station, item.status]));
    // Do not block a visitor's manual playback attempt based on the monitor.
    renderStations();
    picker?.refreshStatus();
  } catch {
    // Unknown is deliberately different from offline or online.
  }
}

async function init() {
  try {
    const response = await fetch("../stations.json");
    if (!response.ok) throw new Error("Station list unavailable");
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("Invalid station list");
    stations = data.filter(s => s && typeof s.name === "string" &&
      typeof s.genre === "string" && typeof s.stream === "string" &&
      s.stream.startsWith("https://"));
    renderStations();
    picker = globalThis.HarderBPMStationPicker?.createPicker({
      stations, selected, onChoose: chooseStation, statusFor: stationStatus
    }) || null;
    void loadMonitor();
  } catch {
    list.replaceChildren(textElement("p", "", "Radio stations could not be loaded. Please reload to try again."));
  }
}
void init();
