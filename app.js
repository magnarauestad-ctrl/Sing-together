"use strict";

const $ = id => document.getElementById(id);
const STORAGE_KEY = "samspill-sangbok-v1";
const emptyData = () => ({ version: 1, songs: [], sets: [] });
let data = emptyData();
let storageReady = true;
let currentView = "library";
let selectedSong = null;
let selectedSet = null;
let readerFromSet = false;
let editingSong = null;
let transpose = 0;
let originalCapo = 0;
let capo = 0;
let fontSize = 18;
let folderResults = null;
let folderScan = 0;
let scrollFrame = null;
let lastScrollTime = null;
let scrollPosition = 0;
let viewHistory = [{ view: "library", songId: null, setId: null, fromSet: false }];
let viewHistoryIndex = 0;
let restoringView = false;
const songFilePattern = /\.(txt|cho|chord|chords|chordpro|chopro|pro|pdf)$/i;

function notice(message, error = false) {
  const box = $("notice");
  box.textContent = message;
  box.className = error ? "error" : "";
  box.hidden = !message;
}

function decide(title, message, value = null, confirmText = "Continue") {
  const dialog = $("decision-dialog");
  $("decision-title").textContent = title;
  $("decision-message").textContent = message;
  $("decision-label").hidden = value === null;
  $("decision-input").required = value !== null;
  $("decision-input").value = value ?? "";
  $("decision-confirm").textContent = confirmText;
  dialog.returnValue = "";
  return new Promise(resolve => {
    dialog.onclose = () => resolve(dialog.returnValue === "confirm" ? (value === null ? true : $("decision-input").value) : null);
    dialog.showModal();
    if (value !== null) $("decision-input").focus();
    else $("decision-confirm").focus();
  });
}

function safeUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function spotifyTrackUrl(value) {
  const text = value.trim();
  if (!text) return "";
  const uri = text.match(/^spotify:track:([a-zA-Z0-9]{22})$/);
  if (uri) return `https://open.spotify.com/track/${uri[1]}`;
  let url;
  try {
    url = new URL(text);
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
  if (url.protocol !== "https:" || url.host !== "open.spotify.com" || url.username || url.password) return null;
  const match = url.pathname.match(/^\/(?:intl-[a-zA-Z-]+\/)?(?:embed\/)?track\/([a-zA-Z0-9]{22})\/?$/);
  return match ? `https://open.spotify.com/track/${match[1]}` : null;
}

function setSpotifySearch(link, title, artist) {
  const query = [title.trim(), artist.trim()].filter(Boolean).join(" ");
  link.href = query ? `https://open.spotify.com/search/${encodeURIComponent(query)}` : "https://open.spotify.com/search";
}

function validData(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.songs) || !Array.isArray(value.sets)) return false;
  if (value.theme !== undefined && !["light", "dark"].includes(value.theme)) return false;
  const ids = new Set();
  for (const song of value.songs) {
    if (!song || typeof song.id !== "string" || !song.id || ids.has(song.id) ||
        typeof song.title !== "string" || !song.title.trim() || typeof song.artist !== "string" ||
        typeof song.text !== "string" || typeof song.url !== "string" || (!song.text.trim() && !song.url.trim()) || !safeUrl(song.url) ||
        (song.spotifyUrl !== undefined && (typeof song.spotifyUrl !== "string" || spotifyTrackUrl(song.spotifyUrl) === null)) ||
        !Array.isArray(song.categories) || !song.categories.every(category => typeof category === "string") ||
        (song.favorite !== undefined && typeof song.favorite !== "boolean") ||
        (song.performance !== undefined && (!song.performance || !Number.isInteger(song.performance.transpose) ||
          song.performance.transpose < -12 || song.performance.transpose > 12 ||
          !Number.isInteger(song.performance.capo) || song.performance.capo < 0 || song.performance.capo > 12))) return false;
    ids.add(song.id);
  }
  const setIds = new Set();
  for (const set of value.sets) {
    if (!set || typeof set.id !== "string" || !set.id || setIds.has(set.id) ||
        typeof set.name !== "string" || !set.name.trim() || !Array.isArray(set.songIds) ||
        new Set(set.songIds).size !== set.songIds.length || !set.songIds.every(id => ids.has(id))) return false;
    setIds.add(set.id);
  }
  return true;
}

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved !== null) {
    const parsed = JSON.parse(saved);
    if (!validData(parsed)) throw new Error("The songbook data has an invalid format.");
    data = parsed;
  }
} catch (error) {
  storageReady = false;
  notice(`Could not open saved data: ${error.message} Import a backup to restore it.`, true);
}

function commit(change) {
  if (!storageReady) {
    notice("Storage is unavailable. Restore a backup before making changes.", true);
    return false;
  }
  const next = JSON.parse(JSON.stringify(data));
  change(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    notice(`Could not save: ${error.message} Check your browser's storage space and settings.`, true);
    return false;
  }
  data = next;
  notice("");
  render();
  return true;
}

function makeId(items) {
  let id;
  do { id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`; }
  while (items.some(item => item.id === id));
  return id;
}

function node(tag, className = "", text = "") {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}

function actionButton(label, action, id, text) {
  const button = node("button", "", text);
  button.type = "button";
  button.dataset.action = action;
  button.dataset.id = id;
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
}

function emptyMessage(title, text) {
  const result = node("div", "empty");
  result.append(node("strong", "", title), document.createTextNode(text));
  return result;
}

function viewLocation(view) {
  const fromSet = view === "reader" && readerFromSet;
  return { view, songId: view === "reader" ? selectedSong : null,
    setId: view === "set" || fromSet ? selectedSet : null, fromSet };
}

function sameLocation(first, second) {
  return first.view === second.view && first.songId === second.songId &&
    first.setId === second.setId && first.fromSet === second.fromSet;
}

function recordView(view) {
  if (restoringView) return;
  const next = viewLocation(view);
  const current = viewHistory[viewHistoryIndex];
  if (sameLocation(current, next)) return;
  if (current.view === "reader" && next.view === "reader" &&
      current.fromSet === next.fromSet && current.setId === next.setId) {
    viewHistory[viewHistoryIndex] = next;
    viewHistory.length = viewHistoryIndex + 1;
  } else if (viewHistoryIndex > 0 && sameLocation(viewHistory[viewHistoryIndex - 1], next)) {
    viewHistoryIndex--;
  } else if (viewHistoryIndex + 1 < viewHistory.length && sameLocation(viewHistory[viewHistoryIndex + 1], next)) {
    viewHistoryIndex++;
  } else {
    viewHistory = viewHistory.slice(0, viewHistoryIndex + 1);
    viewHistory.push(next);
    if (viewHistory.length > 60) viewHistory.shift();
    viewHistoryIndex = viewHistory.length - 1;
  }
}

function historyDestination(step) {
  for (let i = viewHistoryIndex + step; i >= 0 && i < viewHistory.length; i += step) {
    const entry = viewHistory[i];
    const set = entry.setId && data.sets.find(item => item.id === entry.setId);
    if (entry.view === "set" && !set) continue;
    if (entry.view === "reader" && (!data.songs.some(song => song.id === entry.songId) ||
        (entry.fromSet && (!set || !set.songIds.includes(entry.songId))))) continue;
    return i;
  }
  return -1;
}

function moveViewHistory(step) {
  const destination = historyDestination(step);
  if (destination < 0) return;
  viewHistoryIndex = destination;
  const entry = viewHistory[destination];
  restoringView = true;
  try {
    if (entry.setId) selectedSet = entry.setId;
    if (entry.view === "reader") openSong(entry.songId, entry.fromSet);
    else showView(entry.view);
  } finally {
    restoringView = false;
  }
}

function showView(view) {
  stopScrolling();
  if (view !== "reader") {
    presentation.stop();
    $("spotify-embed").replaceChildren();
  }
  if (view !== "reader") setSongFullscreen(false);
  currentView = view;
  recordView(view);
  document.body.classList.toggle("reading", view === "reader");
  for (const id of ["library", "sets", "find", "set", "reader"]) {
    $(`${id}-view`).hidden = id !== view;
  }
  const selectedTab = view === "set" ? "sets" : view === "reader" ? (readerFromSet ? "sets" : "library") : view;
  document.querySelectorAll(".tab").forEach(tab => {
    const active = tab.dataset.view === selectedTab;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  render();
  window.scrollTo(0, 0);
}

function songRow(song, set, index) {
  const row = node("div", "song-row");
  const open = node("button", "song-open");
  open.type = "button";
  open.dataset.action = "open-song";
  open.dataset.id = song.id;
  const info = node("span", "song-info");
  info.append(node("strong", "", song.title), node("small", "", song.artist || "Unknown artist"));
  if (song.categories.length) {
    const badges = node("span", "badges");
    for (const category of song.categories) badges.append(node("span", "badge", category));
    info.append(badges);
  }
  open.append(node("span", "song-icon", "♫"), info);
  row.append(open);
  if (!set) {
    const favorite = actionButton(song.favorite ? "Remove from favorites" : "Add to favorites", "toggle-favorite", song.id, song.favorite ? "★" : "☆");
    favorite.setAttribute("aria-pressed", String(!!song.favorite));
    const controls = node("div", "row-buttons");
    controls.append(favorite);
    row.append(controls);
  }
  if (set) {
    const controls = node("div", "row-buttons");
    const up = actionButton("Move up", "move-up", song.id, "↑");
    const down = actionButton("Move down", "move-down", song.id, "↓");
    up.disabled = index === 0;
    down.disabled = index === set.songIds.length - 1;
    controls.append(up, down, actionButton("Remove from setlist", "remove-from-set", song.id, "×"));
    row.append(controls);
  }
  return row;
}

function renderLibrary() {
  $("library-count").textContent = data.songs.length === 1 ? "1 song" : `${data.songs.length} songs`;
  const select = $("category-filter");
  const selected = select.value;
  const categories = [...new Set(data.songs.flatMap(song => song.categories))].sort((a, b) => a.localeCompare(b, "nb"));
  select.replaceChildren(new Option("All categories", ""));
  for (const category of categories) select.add(new Option(category, category));
  select.value = categories.includes(selected) ? selected : "";
  const query = $("library-search").value.trim().toLocaleLowerCase("nb");
  const songs = data.songs.filter(song => {
    const searchText = [song.title, song.artist, ...song.categories].join(" ").toLocaleLowerCase("nb");
    return (!$("favorites-only").checked || song.favorite) && (!select.value || song.categories.includes(select.value)) && searchText.includes(query);
  }).sort((a, b) => a.title.localeCompare(b.title, "nb"));
  const list = $("song-list");
  list.replaceChildren();
  if (!songs.length) list.append(emptyMessage(data.songs.length ? "No results" : "Your songbook is empty", data.songs.length ? "Try another search or category." : "Add a song or import a PDF, ChordPro, or text file."));
  for (const song of songs) list.append(songRow(song));
}

function renderSets() {
  const list = $("set-list");
  list.replaceChildren();
  if (!data.sets.length) list.append(emptyMessage("No setlists yet", "Create a setlist for your next rehearsal or singalong."));
  for (const set of data.sets) {
    const row = node("div", "song-row");
    const open = node("button", "song-open");
    open.type = "button";
    open.dataset.action = "open-set";
    open.dataset.id = set.id;
    const info = node("span", "song-info");
    info.append(node("strong", "", set.name), node("small", "", `${set.songIds.length} ${set.songIds.length === 1 ? "song" : "songs"}`));
    open.append(node("span", "song-icon", "☷"), info);
    row.append(open);
    list.append(row);
  }
}

function renderSet() {
  const set = data.sets.find(item => item.id === selectedSet);
  if (!set) return;
  $("set-title").textContent = set.name;
  $("set-count").textContent = `${set.songIds.length} ${set.songIds.length === 1 ? "song" : "songs"} · use the arrows to change the order`;
  const available = data.songs.filter(song => !set.songIds.includes(song.id)).sort((a, b) => a.title.localeCompare(b.title, "nb"));
  const select = $("add-song-select");
  select.replaceChildren();
  if (!available.length) select.add(new Option("No more songs available", ""));
  for (const song of available) select.add(new Option(`${song.title}${song.artist ? ` – ${song.artist}` : ""}`, song.id));
  $("add-to-set").disabled = available.length === 0;
  const list = $("set-songs");
  list.replaceChildren();
  if (!set.songIds.length) list.append(emptyMessage("This setlist is empty", "Choose songs from your songbook and add them here."));
  set.songIds.forEach((id, index) => {
    const song = data.songs.find(item => item.id === id);
    if (song) list.append(songRow(song, set, index));
  });
}

const chordPattern = /^([A-H])([#b♯♭]?)((?:(?:maj|min|dim|aug|sus|add|dom|omit|no|m|M)|[0-9#b♯♭+°ø()\-])*)(?:\/([A-H])([#b♯♭]?))?$/;
const pitches = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };
const sharpNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const flatNames = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

function isChord(text) {
  return text === "N.C." || chordPattern.test(text);
}

function transposeChord(text, amount) {
  if (!amount || text === "N.C.") return text;
  const match = text.match(chordPattern);
  if (!match) return text;
  const flat = /[b♭]/.test(match[2]) || /[b♭]/.test(match[5] || "");
  const names = flat ? flatNames : sharpNames;
  const note = (letter, accidental) => {
    const shift = accidental === "#" || accidental === "♯" ? 1 : accidental === "b" || accidental === "♭" ? -1 : 0;
    return names[((pitches[letter] + shift + amount) % 12 + 12) % 12];
  };
  return note(match[1], match[2]) + match[3] + (match[4] ? `/${note(match[4], match[5])}` : "");
}

function chordLine(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  let found = false;
  const valid = tokens.every(token => token.split("|").filter(Boolean).every(part => {
    if (isChord(part)) { found = true; return true; }
    return false;
  }));
  return found && valid;
}

function canAlignChordLine(line, next) {
  return next !== undefined && next.trim() && !chordLine(next) &&
    !/[\t|]/.test(line) && !/\t|\[[^\]]+\]|^\s*\{|^\s*[eEBGDA]\|/.test(next);
}

function chordProLines(text) {
  const lines = text.split("\n");
  const output = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!chordLine(line)) { output.push(line); continue; }
    const next = lines[i + 1];
    if (!canAlignChordLine(line, next)) {
      output.push(line.replace(/\S+/g, token => token.split("|").map(part => isChord(part) ? `[${part}]` : part).join("|")));
      continue;
    }
    let result = "";
    let position = 0;
    for (const match of line.matchAll(/\S+/g)) {
      const offset = match.index;
      result += next.slice(position, offset);
      if (offset > next.length) result += " ".repeat(offset - Math.max(position, next.length));
      result += `[${match[0]}]`;
      position = offset;
    }
    output.push(result + next.slice(position));
    i++;
  }
  return output.join("\n");
}

function songFileContent(title, artist, text, convert) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n")
    .filter(line => !/^\s*\{(?:title|t|artist):[^}]*\}\s*$/i.test(line));
  const body = lines.join("\n");
  const metadata = [`{title: ${title}}`];
  if (artist) metadata.push(`{artist: ${artist}}`);
  return `${metadata.join("\n")}\n\n${convert ? chordProLines(body) : body}\n`;
}

function updateChordProPreview() {
  if (!$("chordpro-details").open) return;
  const title = $("song-title").value.trim();
  const text = $("song-text").value;
  $("chordpro-preview").textContent = title && text.trim()
    ? songFileContent(title, $("song-artist").value.trim(), text, true)
    : "Enter a title and paste lyrics to see the preview.";
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = node("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadSongFile(convert) {
  const title = $("song-title").value.trim();
  const artist = $("song-artist").value.trim();
  const text = $("song-text").value;
  let error = "";
  if (!title || !text.trim()) error = "Enter a title and paste lyrics before downloading a file.";
  else if (/[{}\x00-\x1f]/.test(title) || /[{}\x00-\x1f]/.test(artist)) error = "The title and artist cannot contain braces or control characters in a song file.";
  else if (text.includes("\0")) error = "The lyrics contain an invalid null character.";
  if (error) {
    $("form-error").textContent = error;
    $("form-error").hidden = false;
    return;
  }
  const blob = new Blob([songFileContent(title, artist, text, convert)], { type: "text/plain;charset=utf-8" });
  if (blob.size > 2_000_000) {
    $("form-error").textContent = "The file is too large to import into Sing Together. Shorten the text to under 2 MB.";
    $("form-error").hidden = false;
    return;
  }
  const filename = Array.from(title.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_")).slice(0, 100).join("").replace(/[. ]+$/, "") || "song";
  try {
    downloadFile(blob, `${filename}.${convert ? "chordpro" : "txt"}`);
    $("form-error").hidden = true;
  } catch (downloadError) {
    $("form-error").textContent = `Could not download the file: ${downloadError.message}`;
    $("form-error").hidden = false;
  }
}

function transposeChordLine(line, amount) {
  return line.replace(/(\S+)([ \t]*)/g, (part, token, space, index) => {
    const changed = token.replace(/[A-H][#b♯♭]?(?:(?:maj|min|dim|aug|sus|add|dom|omit|no|m|M)|[0-9#b♯♭+°ø()\-])*(?:\/[A-H][#b♯♭]?)?|N\.C\./g, value => transposeChord(value, amount));
    if (!space || space.includes("\t") || index + part.length === line.length) return changed + space;
    return changed + " ".repeat(Math.max(1, space.length - (changed.length - token.length)));
  });
}

function renderSongText(text, amount) {
  const container = $("song-content");
  container.replaceChildren();
  const lyricsOnly = $("lyrics-only").checked;
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (let index = 0; index < lines.length; index++) {
    let line = lines[index];
    if (chordLine(line) && canAlignChordLine(line, lines[index + 1])) {
      line = chordProLines(`${line}\n${lines[++index]}`);
    }
    const directive = line.match(/^\s*\{([^}:]+)(?::\s*(.*))?\}\s*$/);
    if (directive) {
      const name = directive[1].trim().toLowerCase();
      if (["title", "t", "subtitle", "st", "artist", "key", "capo"].includes(name) || name.startsWith("end_of_")) continue;
      const shortSection = name === "sov" ? "verse" : name === "soc" ? "chorus" : name === "sob" ? "bridge" : null;
      const label = name.startsWith("start_of_") ? name.slice(9) : shortSection || (["comment", "c"].includes(name) ? directive[2] : null);
      if (label) container.append(node("div", "section-label", label === "chorus" ? "Chorus" : label === "verse" ? "Verse" : label));
      continue;
    }
    if (chordLine(line)) {
      if (!lyricsOnly) {
        const content = transposeChordLine(line, amount);
        container.append(node("div", "chord-line", content || " "));
      }
      continue;
    }
    if (lyricsOnly && /^\s*[eEBGDA]\|[-\d|hpb/\\~x ]+/.test(line)) continue;
    const matches = [...line.matchAll(/\[([^\[\]]+)\]/g)].filter(match => isChord(match[1]));
    if (lyricsOnly && matches.length && /^[\s|]*$/.test(line.replace(/\[([^\[\]]+)\]/g, (match, chord) => isChord(chord) ? "" : match))) continue;
    if (!matches.length) {
      container.append(node("div", "", line || " "));
      continue;
    }
    const row = node("div", lyricsOnly ? "" : "inline-line");
    row.append(document.createTextNode(line.slice(0, matches[0].index)));
    matches.forEach((match, index) => {
      const lyric = line.slice(match.index + match[0].length, matches[index + 1]?.index ?? line.length);
      if (lyricsOnly) row.append(document.createTextNode(lyric));
      else {
        const pair = node("span", "inline-pair");
        pair.append(node("span", "chord", transposeChord(match[1], amount)), node("span", "lyric", lyric || " "));
        row.append(pair);
      }
    });
    if (!row.textContent) row.textContent = " ";
    container.append(row);
  }
}

function songCapo(text) {
  const directive = text.match(/^[ \t]*\{capo(?:[ \t]*:[ \t]*([^}\r\n]*))?[ \t]*\}[ \t]*$/im);
  if (!directive) return 0;
  const value = directive[1]?.trim();
  return value && /^(?:[0-9]|1[0-2])$/.test(value) ? Number(value) : null;
}

function renderSpotify(song) {
  setSpotifySearch($("reader-spotify-search"), song.title, song.artist);
  const player = $("spotify-player");
  const track = spotifyTrackUrl(song.spotifyUrl || "");
  const key = `${song.id}:${track}`;
  if (player.dataset.song !== key) {
    $("spotify-embed").replaceChildren();
    player.dataset.song = key;
  }
  player.hidden = !track;
  if (track) {
    $("spotify-open").href = track;
    const existingFrame = $("spotify-embed").querySelector("iframe");
    if (existingFrame) existingFrame.title = `Spotify player for ${song.title}`;
    else {
      const frame = node("iframe");
      frame.title = `Spotify player for ${song.title}`;
      frame.src = track.replace("https://open.spotify.com/track/", "https://open.spotify.com/embed/track/");
      frame.loading = "lazy";
      frame.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
      $("spotify-embed").append(frame);
    }
  }
}

function renderReader() {
  const song = data.songs.find(item => item.id === selectedSong);
  if (!song) return;
  const newOriginalCapo = songCapo(song.text);
  if (newOriginalCapo !== originalCapo) {
    if (capo === (originalCapo ?? 0)) capo = newOriginalCapo ?? 0;
    originalCapo = newOriginalCapo;
  }
  $("reader-title").textContent = song.title;
  $("reader-artist").textContent = song.artist || "Unknown artist";
  $("reader-categories").replaceChildren(...song.categories.map(category => node("span", "badge", category)));
  $("favorite-song").textContent = song.favorite ? "★ Favorite" : "☆ Favorite";
  $("favorite-song").setAttribute("aria-pressed", String(!!song.favorite));
  $("transpose-reset").textContent = transpose ? `${transpose > 0 ? "+" : ""}${transpose}` : "Original";
  $("transpose-down").disabled = transpose <= -12;
  $("transpose-up").disabled = transpose >= 12;
  $("song-content").style.fontSize = `${fontSize}px`;
  const source = $("reader-source");
  source.replaceChildren();
  if (song.url) {
    const link = node("a", "source-address", "Open original source ↗");
    link.href = song.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    source.append(link);
  }
  renderSpotify(song);
  if (song.text.trim()) renderSongText(song.text, transpose + (originalCapo ?? 0) - capo);
  else $("song-content").replaceChildren(node("p", "link-only", "This song only has a link. Open the original source to view it. Transpose and lyrics-only mode apply only to content in your songbook."));
  $("transpose-down").disabled ||= !song.text.trim();
  $("transpose-up").disabled ||= !song.text.trim();
  $("transpose-reset").disabled = !song.text.trim();
  $("capo-fret").value = String(capo);
  $("capo-fret").disabled = !song.text.trim() || originalCapo === null;
  $("save-performance").disabled = !song.text.trim() || originalCapo === null;
  $("capo-help").textContent = originalCapo === null
    ? "The song's capo value is invalid. Edit the {capo: ...} directive to use a fret from 0 to 12."
    : `Original capo: ${originalCapo === 0 ? "none" : `fret ${originalCapo}`}. Chord shapes adjust to keep the sounding key; transpose changes the sounding key.`;
  $("lyrics-only").disabled = !song.text.trim();
  const set = readerFromSet && data.sets.find(item => item.id === selectedSet);
  const index = set ? set.songIds.indexOf(song.id) : -1;
  $("reader-navigation").hidden = !set || index < 0;
  $("previous-song").disabled = index <= 0;
  $("next-song").disabled = !set || index >= set.songIds.length - 1;
  renderChordDiagrams();
  presentation.refresh();
}

function render() {
  document.documentElement.dataset.theme = data.theme || "light";
  for (const id of ["theme-toggle", "reader-theme-toggle"]) {
    $(id).textContent = data.theme === "dark" ? "Light mode" : "Dark mode";
    $(id).setAttribute("aria-pressed", String(data.theme === "dark"));
  }
  renderLibrary();
  renderSets();
  renderFolderReview();
  if (currentView === "set") renderSet();
  if (currentView === "reader") renderReader();
}

function toggleFavorite(id) {
  if (!commit(next => {
    const song = next.songs.find(item => item.id === id);
    song.favorite = !song.favorite;
  }) && currentView === "reader") $("reader-status").textContent = $("notice").textContent;
}

function renderChordDiagrams() {
  const chords = new Set();
  for (const chord of $("song-content").querySelectorAll(".chord")) chords.add(chord.textContent);
  for (const line of $("song-content").querySelectorAll(".chord-line")) {
    for (const token of line.textContent.split(/[\s|]+/)) if (isChord(token)) chords.add(token);
  }
  const container = $("chord-diagrams");
  container.replaceChildren();
  const unsupported = [];
  for (const chord of chords) {
    const diagram = createChordDiagram(chord);
    if (diagram) container.append(diagram);
    else unsupported.push(chord);
  }
  $("unsupported-chords").textContent = unsupported.length
    ? `No diagram available for: ${unsupported.join(", ")}.`
    : chords.size ? "" : "No chords to show. Turn off Lyrics only to see chord diagrams.";
}

function stopScrolling() {
  if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
  scrollFrame = null;
  lastScrollTime = null;
  $("scroll-toggle").textContent = "Start scrolling";
  $("scroll-toggle").setAttribute("aria-pressed", "false");
}

function scrollStep(time) {
  if (scrollFrame === null) return;
  const container = document.body.classList.contains("song-fullscreen") ? $("reader-view") : document.scrollingElement;
  if (lastScrollTime !== null) {
    scrollPosition += Number($("scroll-speed").value) * Math.min(time - lastScrollTime, 100) / 1000;
    container.scrollTop = scrollPosition;
    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 1) return stopScrolling();
  }
  lastScrollTime = time;
  scrollFrame = requestAnimationFrame(scrollStep);
}

function startScrolling() {
  const container = document.body.classList.contains("song-fullscreen") ? $("reader-view") : document.scrollingElement;
  if (container.scrollTop + container.clientHeight >= container.scrollHeight - 1) {
    $("reader-status").textContent = "There is no more content to scroll.";
    return;
  }
  $("reader-status").textContent = "";
  scrollPosition = container.scrollTop;
  lastScrollTime = null;
  $("scroll-toggle").textContent = "Stop scrolling";
  $("scroll-toggle").setAttribute("aria-pressed", "true");
  scrollFrame = requestAnimationFrame(scrollStep);
}

let pdfLibrary = null;

async function loadPdfLibrary() {
  if (pdfLibrary) return pdfLibrary;
  try {
    const library = await import("./vendor/pdfjs/legacy/build/pdf.min.mjs");
    library.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs/legacy/build/pdf.worker.min.mjs", document.baseURI).href;
    pdfLibrary = library;
    return library;
  } catch (error) {
    const hint = location.protocol === "file:"
      ? "Run Start Sing Together.command and open http://localhost:8765 instead."
      : "Check that the app's PDF files are installed and use an up-to-date browser.";
    throw new Error(`The PDF reader could not start. ${hint} (${error.message})`);
  }
}

function pdfPageText(items, viewport, library) {
  const fragments = [];
  for (const item of items) {
    if (typeof item.str !== "string" || !item.str) continue;
    const transform = library.Util.transform(viewport.transform, item.transform);
    fragments.push({ text: item.str, x: transform[4], y: transform[5], height: Math.hypot(transform[2], transform[3]), width: item.width });
  }
  if (!fragments.length) return "";
  const widths = fragments.filter(item => item.text.trim().length >= 3 && item.width > 0)
    .map(item => item.width / item.text.length).sort((a, b) => a - b);
  const charWidth = Math.max(1, widths.length ? widths[Math.floor(widths.length / 2)] : fragments[0].height * 0.5);
  const left = fragments.reduce((minimum, item) => Math.min(minimum, item.x), Infinity);
  fragments.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const item of fragments) {
    let line = lines[lines.length - 1];
    if (!line || Math.abs(line.y - item.y) > Math.max(2, Math.min(line.height, item.height) * 0.3)) {
      line = { y: item.y, height: item.height, fragments: [] };
      lines.push(line);
    }
    line.fragments.push(item);
  }
  const result = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (index && line.y - lines[index - 1].y > Math.max(line.height, lines[index - 1].height) * 1.8) result.push("");
    line.fragments.sort((a, b) => a.x - b.x);
    let text = "";
    for (const item of line.fragments) {
      const target = Math.max(0, Math.min(300, Math.round((item.x - left) / charWidth)));
      text += " ".repeat(Math.max(0, target - text.length)) + item.text;
    }
    result.push(text.trimEnd());
  }
  return result.join("\n");
}

function pdfSongDetails(fileName, text) {
  const name = fileName.replace(/\.pdf$/i, "").trim();
  const parts = name.split(/\s+[-–—]\s+/);
  if (parts.length > 1 && /^(?:guitar\s+)?chords?$/i.test(parts[parts.length - 1])) parts.pop();
  let title = name;
  let artist = "";
  if (parts.length === 2 && parts.every(part => part.trim())) {
    [artist, title] = parts.map(part => part.trim());
  } else if (parts.length === 1 && parts[0].trim()) {
    title = parts[0].trim();
  }

  const labels = {};
  const lines = text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean).slice(0, 8);
  for (const line of lines) {
    const match = line.match(/^(title|tittel|artist|by|av)\s*:\s*(\S.{0,159})$/i);
    if (!match) continue;
    const field = /^(title|tittel)$/i.test(match[1]) ? "title" : "artist";
    if (!labels[field]) labels[field] = match[2].trim();
  }
  return { title: labels.title || title, artist: labels.artist || artist };
}

async function readPdfFile(file) {
  if (file.size > 20_000_000) throw new Error("The PDF is too large. Choose a file under 20 MB.");
  const library = await loadPdfLibrary();
  const base = new URL("./vendor/pdfjs/", document.baseURI);
  const task = library.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: new URL("cmaps/", base).href,
    cMapPacked: true,
    standardFontDataUrl: new URL("standard_fonts/", base).href,
    isEvalSupported: false
  });
  try {
    const pdf = await task.promise;
    const pages = [];
    let emptyPages = 0;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const text = pdfPageText(content.items, page.getViewport({ scale: 1 }), library);
      if (text.trim()) pages.push(text);
      else emptyPages++;
      page.cleanup();
    }
    if (!pages.length) throw new Error("The PDF contains no extractable text. Scanned files are not supported.");
    const text = pages.join("\n\n");
    const warning = `Check the title, artist, text and chord placement. Only the text is imported, not the PDF file itself.${emptyPages ? ` ${emptyPages} of ${pdf.numPages} pages contained no text.` : ""}`;
    return { ...pdfSongDetails(file.name, text), text, warning };
  } catch (error) {
    if (error.name === "PasswordException") throw new Error("The PDF is password-protected. Unlock it before importing.");
    if (error.name === "InvalidPDFException") throw new Error("The PDF is invalid or damaged.");
    if (location.protocol === "file:" && /worker|fetch|import/i.test(error.message)) {
      throw new Error("The PDF reader could not start. Run Start Sing Together.command and open http://localhost:8765 instead.");
    }
    throw error;
  } finally {
    await task.destroy();
  }
}

async function readSongFile(file) {
  if (!songFilePattern.test(file.name)) throw new Error("Choose a PDF, ChordPro, or text file.");
  if (/\.pdf$/i.test(file.name)) return readPdfFile(file);
  if (file.size > 2_000_000) throw new Error("The file is too large. Choose a text file under 2 MB.");
  const bytes = await file.arrayBuffer();
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new Error("The file is not valid UTF-8. Save it as UTF-8 and try again.");
  }
  if (!text.trim()) throw new Error("The file is empty.");
  if (text.includes("\0")) throw new Error("The file is not a valid text file.");
  return {
    title: (text.match(/^\s*\{(?:title|t):\s*(.*?)\s*\}\s*$/im)?.[1] || file.name.replace(/\.[^.]+$/, "")).trim(),
    artist: (text.match(/^\s*\{(?:artist|subtitle|st):\s*(.*?)\s*\}\s*$/im)?.[1] || "").trim(),
    text
  };
}

function songKey(song) {
  return JSON.stringify([
    song.title.trim().toLocaleLowerCase("nb"),
    song.artist.trim().toLocaleLowerCase("nb"),
    song.text.replace(/\r\n?/g, "\n").trim()
  ]);
}

function updateFolderSelection() {
  const selected = folderResults.files.filter(item => item.isNew && item.selected).length;
  $("import-folder").disabled = selected === 0;
  $("import-folder").textContent = `Import selected (${selected})`;
}

function renderFolderReview() {
  if (!folderResults) return;
  const known = new Set(data.songs.map(songKey));
  const list = $("folder-results");
  list.replaceChildren();
  let duplicates = 0;
  let errors = 0;
  for (const item of folderResults.files) {
    const row = node("li");
    item.isNew = false;
    if (item.error) {
      errors++;
      row.className = "file-error";
      row.textContent = `${item.name}: ${item.error}`;
    } else {
      const key = songKey(item.song);
      if (known.has(key)) {
        duplicates++;
        row.textContent = `${item.name} – already exists / duplicate`;
      } else {
        known.add(key);
        item.isNew = true;
        const label = node("label");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = item.selected;
        checkbox.addEventListener("change", () => { item.selected = checkbox.checked; updateFolderSelection(); });
        label.append(checkbox, document.createTextNode(`${item.name} – ${item.song.title}${item.song.artist ? ` · ${item.song.artist}` : ""}${item.song.warning ? ` – ${item.song.warning}` : ""}`));
        row.append(label);
      }
    }
    list.append(row);
  }
  const found = folderResults.files.length;
  $("folder-summary").textContent = `${found} supported files found. ${found - duplicates - errors} ready, ${duplicates} duplicates, ${errors} could not be read, ${folderResults.ignored} other files skipped.`;
  $("folder-review").hidden = false;
  updateFolderSelection();
}

async function scanFolderFiles(input) {
  const files = Array.from(input.files);
  if (!files.length) return;
  input.value = "";
  const scan = ++folderScan;
  folderResults = null;
  $("folder-review").hidden = false;
  $("folder-summary").textContent = "Reading files …";
  $("folder-results").replaceChildren();
  $("import-folder").disabled = true;
  const results = [];
  let ignored = 0;
  for (const file of files) {
    if (!songFilePattern.test(file.name)) { ignored++; continue; }
    const name = file.webkitRelativePath || file.name;
    try {
      const song = await readSongFile(file);
      if (!song.title) throw new Error("The file has no title or filename.");
      results.push({ name, song, selected: true });
    } catch (error) {
      results.push({ name, error: error instanceof Error ? (error.message || error.name) : String(error) || "Unknown read error." });
    }
    if (scan !== folderScan) return;
  }
  if (scan !== folderScan) return;
  folderResults = { files: results, ignored };
  renderFolderReview();
}

function openSong(id, fromSet) {
  presentation.newSong();
  selectedSong = id;
  readerFromSet = fromSet;
  const song = data.songs.find(song => song.id === id);
  transpose = song.performance?.transpose ?? 0;
  originalCapo = songCapo(song.text);
  capo = originalCapo === null ? 0 : (song.performance?.capo ?? originalCapo);
  $("reader-status").textContent = "";
  $("lyrics-only").checked = false;
  $("reader-view").scrollTop = 0;
  showView("reader");
}

function setSongFullscreen(active) {
  stopScrolling();
  document.body.classList.toggle("song-fullscreen", active);
  $("fullscreen-song").setAttribute("aria-pressed", String(active));
  $("fullscreen-song").textContent = active ? "Exit full screen" : "Full screen";
}

function openSongForm(song = null) {
  stopScrolling();
  editingSong = song?.id || null;
  $("song-form-title").textContent = song ? "Edit song" : "Add song";
  $("song-title").value = song?.title || "";
  $("song-artist").value = song?.artist || "";
  $("song-spotify").value = song?.spotifyUrl || "";
  setSpotifySearch($("song-spotify-search"), $("song-title").value, $("song-artist").value);
  $("song-categories").value = song?.categories.join(", ") || "";
  $("category-preset").value = "";
  $("song-text").value = song?.text || "";
  $("paste-chordpro").open = false;
  $("paste-chordpro-text").value = "";
  $("paste-chordpro-error").hidden = true;
  $("form-error").hidden = true;
  $("song-import-warning").hidden = true;
  updateChordProPreview();
  $("song-dialog").showModal();
  $("song-title").focus();
}

function chordProMetadata(text) {
  const lines = text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
  const metadata = { title: "", artist: "" };
  let hasDirectives = false;
  for (const line of lines) {
    const directive = line.match(/^\{(title|t|artist|subtitle|st):\s*(.*?)\s*\}$/i);
    if (!directive) continue;
    hasDirectives = true;
    const field = /^(title|t)$/i.test(directive[1]) ? "title" : "artist";
    if (!metadata[field]) metadata[field] = directive[2];
  }
  return { metadata, hasDirectives };
}

function pastedSongDetails(text) {
  const { metadata, hasDirectives } = chordProMetadata(text);
  if (hasDirectives) return metadata;
  const lines = text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
  const candidate = line => line && line.length <= 160 && !/[{}\[\]]/.test(line) &&
    !chordLine(line) && !/^(?:verse|chorus|bridge|intro|outro|vers|refreng)\s*\d*\s*:?$/i.test(line);
  return {
    title: candidate(lines[0]) ? lines[0].replace(/^title:\s*/i, "") : "",
    artist: candidate(lines[0]) && candidate(lines[1]) ? lines[1].replace(/^(?:artist|by):\s*/i, "") : ""
  };
}

document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => showView(tab.dataset.view)));
$("library-search").addEventListener("input", renderLibrary);
$("category-filter").addEventListener("change", renderLibrary);
$("favorites-only").addEventListener("change", renderLibrary);
for (const id of ["theme-toggle", "reader-theme-toggle"]) {
  $(id).addEventListener("click", () => {
    if (!commit(next => { next.theme = next.theme === "dark" ? "light" : "dark"; }) && currentView === "reader") {
      $("reader-status").textContent = $("notice").textContent;
    }
  });
}
$("new-song").addEventListener("click", () => openSongForm());
$("close-song").addEventListener("click", () => $("song-dialog").close());
$("cancel-song").addEventListener("click", () => $("song-dialog").close());
$("edit-song").addEventListener("click", () => openSongForm(data.songs.find(song => song.id === selectedSong)));
$("category-preset").addEventListener("change", event => {
  const category = event.currentTarget.value;
  if (!category) return;
  const categories = $("song-categories").value.split(",").map(value => value.trim()).filter(Boolean);
  if (!categories.some(value => value.toLocaleLowerCase() === category.toLocaleLowerCase())) categories.push(category);
  $("song-categories").value = categories.join(", ");
  event.currentTarget.value = "";
});
$("apply-chordpro").addEventListener("click", () => {
  const text = $("paste-chordpro-text").value;
  if (!text.trim()) {
    $("paste-chordpro-error").textContent = "Paste ChordPro text before replacing the lyrics.";
    $("paste-chordpro-error").hidden = false;
    return;
  }
  $("song-text").value = text;
  const { metadata } = chordProMetadata(text);
  for (const field of ["title", "artist"]) {
    if (!$(`song-${field}`).value.trim() && metadata[field] && metadata[field].length <= 160) {
      $(`song-${field}`).value = metadata[field];
    }
  }
  $("paste-chordpro-error").hidden = true;
  $("form-error").hidden = true;
  $("paste-chordpro").open = false;
  updateChordProPreview();
  setSpotifySearch($("song-spotify-search"), $("song-title").value, $("song-artist").value);
  $("song-text").focus();
});
$("song-text").addEventListener("paste", event => {
  if (editingSong || $("song-text").value.trim() || !event.clipboardData) return;
  const details = pastedSongDetails(event.clipboardData.getData("text/plain"));
  for (const field of ["title", "artist"]) {
    if (!$(`song-${field}`).value.trim() && details[field] && details[field].length <= 160) {
      $(`song-${field}`).value = details[field];
    }
  }
});
for (const id of ["song-title", "song-artist", "song-text", "song-spotify"]) {
  $(id).addEventListener("input", () => {
    $("form-error").hidden = true;
    updateChordProPreview();
    setSpotifySearch($("song-spotify-search"), $("song-title").value, $("song-artist").value);
  });
}
$("chordpro-details").addEventListener("toggle", updateChordProPreview);
$("download-chordpro").addEventListener("click", () => downloadSongFile(true));
$("download-text").addEventListener("click", () => downloadSongFile(false));
$("song-form").addEventListener("submit", event => {
  event.preventDefault();
  const title = $("song-title").value.trim();
  const url = data.songs.find(song => song.id === editingSong)?.url || "";
  const text = $("song-text").value.trim();
  const spotifyUrl = spotifyTrackUrl($("song-spotify").value);
  if (spotifyUrl === null) {
    $("form-error").textContent = "Enter a valid Spotify track link or leave the Spotify field empty.";
    $("form-error").hidden = false;
    return;
  }
  if (!title || (!url && !text) || !safeUrl(url)) {
    $("form-error").textContent = "Enter a title and lyrics.";
    $("form-error").hidden = false;
    return;
  }
  const categories = [...new Set($("song-categories").value.split(",").map(value => value.trim()).filter(Boolean))];
  const previous = data.songs.find(item => item.id === editingSong);
  const song = { ...previous, id: editingSong || makeId(data.songs), title, artist: $("song-artist").value.trim(), categories, url, text, spotifyUrl };
  if (commit(next => {
    const index = next.songs.findIndex(item => item.id === song.id);
    if (index >= 0) next.songs[index] = song;
    else next.songs.push(song);
  })) {
    $("song-dialog").close();
    notice(`"${song.title}" has been saved.`);
  } else {
    $("form-error").textContent = $("notice").textContent;
    $("form-error").hidden = false;
  }
});

$("import-song").addEventListener("click", () => $("song-file").click());
$("song-file").addEventListener("change", async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  $("import-song").disabled = true;
  if (/\.pdf$/i.test(file.name)) notice("Extracting text from the PDF …");
  try {
    const song = await readSongFile(file);
    openSongForm();
    $("song-title").value = song.title;
    $("song-artist").value = song.artist;
    $("song-text").value = song.text;
    setSpotifySearch($("song-spotify-search"), $("song-title").value, $("song-artist").value);
    if (song.warning) {
      $("song-import-warning").textContent = song.warning;
      $("song-import-warning").hidden = false;
    }
    notice("");
    updateChordProPreview();
  } catch (error) {
    notice(`Could not read the file: ${error.message}`, true);
  } finally {
    $("import-song").disabled = false;
    input.value = "";
  }
});

if (!("webkitdirectory" in $("folder-files"))) {
  $("choose-folder").hidden = true;
  $("folder-help").textContent = "Your browser does not support folder selection. Use “Choose files” instead.";
}
$("choose-folder").addEventListener("click", () => $("folder-files").click());
$("choose-files").addEventListener("click", () => $("multiple-files").click());
for (const id of ["folder-files", "multiple-files"]) {
  $(id).addEventListener("change", event => scanFolderFiles(event.currentTarget));
}
$("import-folder").addEventListener("click", () => {
  if (!folderResults) return;
  const selected = folderResults.files.filter(item => item.isNew && item.selected);
  if (!selected.length) return;
  if (commit(next => {
    for (const item of selected) {
      next.songs.push({ id: makeId(next.songs), title: item.song.title, artist: item.song.artist, categories: [], url: "", text: item.song.text.trim() });
    }
  })) {
    folderResults = null;
    $("folder-review").hidden = true;
    notice(`${selected.length} ${selected.length === 1 ? "song" : "songs"} imported. The source files have not been changed.`);
  }
});

$("new-set").addEventListener("click", async () => {
  const name = await decide("New setlist", "Give your setlist a name.", "", "Create");
  if (name === null) return;
  if (!name.trim()) return notice("The setlist must have a name.", true);
  const id = makeId(data.sets);
  if (commit(next => next.sets.push({ id, name: name.trim(), songIds: [] }))) {
    selectedSet = id;
    showView("set");
  }
});
$("export-set").addEventListener("click", () => {
  if (!storageReady) return notice("Cannot export until the songbook has been restored.", true);
  const set = data.sets.find(item => item.id === selectedSet);
  if (!set) return notice("The setlist could not be found.", true);
  const songs = set.songIds.map(id => data.songs.find(song => song.id === id));
  const contents = { format: "sing-together-setlist", version: 1, name: set.name, songs };
  try {
    const blob = new Blob([JSON.stringify(contents, null, 2)], { type: "application/json" });
    if (blob.size > 10_000_000) throw new Error("The setlist is larger than 10 MB.");
    downloadFile(blob, "sing-together-setlist.json");
    notice("Setlist exported, including its song text. Share only content you have the right to share.");
  } catch (error) {
    notice(`Could not export the setlist: ${error.message}`, true);
  }
});
$("import-set").addEventListener("click", () => $("set-file").click());
$("set-file").addEventListener("change", async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 10_000_000) throw new Error("The setlist is larger than 10 MB.");
    const imported = JSON.parse(await file.text());
    if (!imported || imported.format !== "sing-together-setlist" || imported.version !== 1 ||
        typeof imported.name !== "string" || !imported.name.trim() || imported.name.trim().length > 160 ||
        !Array.isArray(imported.songs) ||
        !validData({ version: 1, songs: imported.songs, sets: [{ id: "import", name: imported.name, songIds: imported.songs.map(song => song?.id) }] })) {
      throw new Error("This is not a valid Sing Together setlist.");
    }
    if (!await decide("Import setlist", `Add "${imported.name}" and its ${imported.songs.length} songs? Existing matching songs keep their current settings. Nothing will be replaced.`, null, "Import")) return;
    let added = 0;
    let id;
    if (commit(next => {
      id = makeId(next.sets);
      const songIds = [];
      for (const song of imported.songs) {
        const existing = next.songs.find(item => !songIds.includes(item.id) && songKey(item) === songKey(song) &&
          item.url === song.url && spotifyTrackUrl(item.spotifyUrl || "") === spotifyTrackUrl(song.spotifyUrl || "") &&
          JSON.stringify(item.categories) === JSON.stringify(song.categories));
        if (existing) songIds.push(existing.id);
        else {
          const copy = { ...song, id: makeId(next.songs) };
          next.songs.push(copy);
          songIds.push(copy.id);
          added++;
        }
      }
      next.sets.push({ id, name: imported.name.trim(), songIds });
    })) {
      selectedSet = id;
      showView("set");
      notice(`Setlist imported. ${added} new songs added; matching songs were kept unchanged.`);
    }
  } catch (error) {
    notice(`Could not import the setlist: ${error.message}`, true);
  } finally {
    input.value = "";
  }
});
$("rename-set").addEventListener("click", async () => {
  const set = data.sets.find(item => item.id === selectedSet);
  if (!set) return;
  const name = await decide("Rename setlist", "Give your setlist a new name.", set.name, "Save");
  if (name === null) return;
  if (!name.trim()) return notice("The setlist must have a name.", true);
  commit(next => { next.sets.find(item => item.id === selectedSet).name = name.trim(); });
});
$("delete-set").addEventListener("click", async () => {
  const set = data.sets.find(item => item.id === selectedSet);
  if (!set || !await decide("Delete setlist", `Delete "${set.name}"? The songs will remain in your songbook.`, null, "Delete setlist")) return;
  if (commit(next => { next.sets = next.sets.filter(item => item.id !== selectedSet); })) showView("sets");
});
$("add-to-set").addEventListener("click", () => {
  const id = $("add-song-select").value;
  if (!id) return;
  commit(next => { next.sets.find(item => item.id === selectedSet).songIds.push(id); });
});

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "back-sets") return showView("sets");
  if (action === "open-set") { selectedSet = id; return showView("set"); }
  if (action === "open-song") return openSong(id, currentView === "set");
  if (action === "toggle-favorite") return toggleFavorite(id);
  if (["move-up", "move-down", "remove-from-set"].includes(action)) {
    commit(next => {
      const ids = next.sets.find(item => item.id === selectedSet).songIds;
      const index = ids.indexOf(id);
      if (action === "remove-from-set") ids.splice(index, 1);
      else {
        const other = index + (action === "move-up" ? -1 : 1);
        if (index >= 0 && other >= 0 && other < ids.length) [ids[index], ids[other]] = [ids[other], ids[index]];
      }
    });
  }
});

$("reader-back").addEventListener("click", () => showView(readerFromSet ? "set" : "library"));
$("favorite-song").addEventListener("click", () => toggleFavorite(selectedSong));
$("save-performance").addEventListener("click", () => {
  if (commit(next => { next.songs.find(song => song.id === selectedSong).performance = { transpose, capo }; })) {
    $("reader-status").textContent = "Capo and transpose saved for this song.";
  } else $("reader-status").textContent = $("notice").textContent;
});
$("scroll-toggle").addEventListener("click", () => scrollFrame === null ? startScrolling() : stopScrolling());
document.addEventListener("visibilitychange", () => { if (document.hidden) stopScrolling(); });
document.addEventListener("wheel", () => { if (scrollFrame !== null) stopScrolling(); }, { passive: true });
$("fullscreen-song").addEventListener("click", () => setSongFullscreen(!document.body.classList.contains("song-fullscreen")));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !event.defaultPrevented && document.body.classList.contains("song-fullscreen") &&
      !$("song-dialog").open && !$("decision-dialog").open && !$("presentation-dialog").open) setSongFullscreen(false);
});
$("delete-song").addEventListener("click", async () => {
  const song = data.songs.find(item => item.id === selectedSong);
  if (!song || !await decide("Delete song", `Delete "${song.title}" from your songbook and all setlists?`, null, "Delete song")) return;
  if (commit(next => {
    next.songs = next.songs.filter(item => item.id !== selectedSong);
    for (const set of next.sets) set.songIds = set.songIds.filter(id => id !== selectedSong);
  })) showView(readerFromSet ? "set" : "library");
});
$("transpose-down").addEventListener("click", () => { if (transpose > -12) transpose--; $("reader-status").textContent = ""; renderReader(); });
$("transpose-up").addEventListener("click", () => { if (transpose < 12) transpose++; $("reader-status").textContent = ""; renderReader(); });
$("transpose-reset").addEventListener("click", () => { transpose = 0; $("reader-status").textContent = ""; renderReader(); });
$("capo-fret").addEventListener("change", event => { capo = Number(event.currentTarget.value); $("reader-status").textContent = ""; renderReader(); });
$("lyrics-only").addEventListener("change", renderReader);
$("font-down").addEventListener("click", () => { fontSize = Math.max(12, fontSize - 2); renderReader(); });
$("font-up").addEventListener("click", () => { fontSize = Math.min(36, fontSize + 2); renderReader(); });
let textPinch = null;
document.addEventListener("touchstart", event => {
  if (scrollFrame !== null && $("song-content").contains(event.target)) stopScrolling();
  if (event.touches.length !== 2) { textPinch = null; return; }
  const [first, second] = event.touches;
  const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
  if (currentView === "reader" && !$("song-dialog").open && !$("decision-dialog").open &&
      $("song-content").contains(first.target) && $("song-content").contains(second.target) && distance > 0) {
    textPinch = { first: first.identifier, second: second.identifier, distance, fontSize };
  } else textPinch = null;
}, { passive: true });
document.addEventListener("touchmove", event => {
  if (event.touches.length < 2) return;
  if (event.cancelable) event.preventDefault();
  if (!textPinch || event.touches.length !== 2) return;
  const touches = Array.from(event.touches);
  const first = touches.find(touch => touch.identifier === textPinch.first);
  const second = touches.find(touch => touch.identifier === textPinch.second);
  if (!first || !second) return;
  const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
  fontSize = Math.max(12, Math.min(36, Math.round(textPinch.fontSize * distance / textPinch.distance)));
  $("song-content").style.fontSize = `${fontSize}px`;
}, { passive: false });
for (const name of ["touchend", "touchcancel"]) {
  document.addEventListener(name, () => { textPinch = null; }, { passive: true });
}
for (const name of ["gesturestart", "gesturechange"]) {
  document.addEventListener(name, event => { if (event.cancelable) event.preventDefault(); }, { passive: false });
}
function adjacentSong(step) {
  const set = data.sets.find(item => item.id === selectedSet);
  const index = set?.songIds.indexOf(selectedSong) ?? -1;
  return index < 0 ? null : set.songIds[index + step];
}

for (const [id, step] of [["previous-song", -1], ["next-song", 1]]) {
  $(id).addEventListener("click", () => {
    const next = adjacentSong(step);
    if (next) openSong(next, true);
  });
}

function gestureTarget(target, x = null) {
  if (!(target instanceof Element) || document.querySelector("dialog[open]") ||
      target.closest("input, textarea, select, a, iframe, summary, [contenteditable]:not([contenteditable='false']), button:not(.song-open)")) return null;
  if (x !== null && (x < 20 || x > window.innerWidth - 20)) return null;
  const edge = x !== null && (x <= 64 || x >= window.innerWidth - 64);
  if (!edge && currentView === "reader" && readerFromSet && $("song-content").contains(target)) return "song";
  return "history";
}

function horizontalScrollAvailable(target, direction) {
  for (let element = target; element instanceof Element; element = element.parentElement) {
    const overflow = getComputedStyle(element).overflowX;
    if (!["auto", "scroll"].includes(overflow) || element.scrollWidth <= element.clientWidth + 1) continue;
    if (direction > 0 ? element.scrollLeft < element.scrollWidth - element.clientWidth - 1 : element.scrollLeft > 0) return true;
  }
  return false;
}

function canGestureNavigate(kind, direction) {
  return kind === "song" ? !!adjacentSong(direction) : historyDestination(direction) >= 0;
}

function gestureNavigate(kind, direction) {
  if (kind === "song") {
    const next = adjacentSong(direction);
    if (next) openSong(next, true);
  } else moveViewHistory(direction);
}

let swipe = null;
document.addEventListener("touchstart", event => {
  if (event.touches.length !== 1) { swipe = null; return; }
  const touch = event.touches[0];
  const kind = gestureTarget(event.target, touch.clientX);
  swipe = kind ? { kind, target: event.target, x: touch.clientX, y: touch.clientY, dx: 0, dy: 0 } : null;
}, { passive: true });
document.addEventListener("touchmove", event => {
  if (!swipe || event.touches.length !== 1) { swipe = null; return; }
  const touch = event.touches[0];
  swipe.dx = touch.clientX - swipe.x;
  swipe.dy = touch.clientY - swipe.y;
  const dx = Math.abs(swipe.dx);
  const dy = Math.abs(swipe.dy);
  if (dy > 15 && dy > dx) { swipe = null; return; }
  const direction = swipe.dx < 0 ? 1 : -1;
  if (dx > 15 && dx > dy * 1.5) {
    if (horizontalScrollAvailable(swipe.target, direction)) { swipe = null; return; }
    if (canGestureNavigate(swipe.kind, direction) && event.cancelable) event.preventDefault();
  }
}, { passive: false });
document.addEventListener("touchend", event => {
  if (!swipe || event.touches.length) { swipe = null; return; }
  const { kind, target, dx, dy } = swipe;
  swipe = null;
  const direction = dx < 0 ? 1 : -1;
  if (Math.abs(dx) < 70 || Math.abs(dx) <= Math.abs(dy) * 1.5 ||
      !canGestureNavigate(kind, direction) || horizontalScrollAvailable(target, direction)) return;
  if (event.cancelable) event.preventDefault();
  gestureNavigate(kind, direction);
}, { passive: false });
document.addEventListener("touchcancel", () => { swipe = null; }, { passive: true });

let wheelGesture = null;
let wheelIdle = null;
document.addEventListener("wheel", event => {
  if (event.ctrlKey || event.metaKey || event.altKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  const kind = gestureTarget(event.target);
  const direction = event.deltaX > 0 ? 1 : -1;
  if (wheelGesture?.completed) {
    clearTimeout(wheelIdle);
    wheelIdle = setTimeout(() => { wheelGesture = null; }, 250);
    if (kind && !horizontalScrollAvailable(event.target, direction) && event.cancelable) event.preventDefault();
    return;
  }
  if (!kind || horizontalScrollAvailable(event.target, direction) || !canGestureNavigate(kind, direction)) return;
  if (event.cancelable) event.preventDefault();
  clearTimeout(wheelIdle);
  wheelIdle = setTimeout(() => { wheelGesture = null; }, 250);
  if (!wheelGesture || wheelGesture.kind !== kind || wheelGesture.direction !== direction) {
    wheelGesture = { kind, direction, distance: 0, completed: false };
  }
  if (wheelGesture.completed) return;
  wheelGesture.distance += Math.abs(event.deltaX) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerWidth : 1);
  if (wheelGesture.distance >= 90) {
    wheelGesture.completed = true;
    gestureNavigate(kind, direction);
  }
}, { passive: false });

$("external-query").addEventListener("input", event => {
  const query = event.currentTarget.value.trim();
  $("search-nortabs").href = query ? `https://nortabs.net/search/?${new URLSearchParams({ q: query })}` : "https://nortabs.net/";
  $("search-ultimate").href = query ? `https://www.ultimate-guitar.com/search.php?${new URLSearchParams({ search_type: "title", value: query })}` : "https://www.ultimate-guitar.com/";
  $("search-lovsang").href = query ? `https://www.lovsang.no/search?${new URLSearchParams({ query })}` : "https://www.lovsang.no/";
});

$("backup").addEventListener("click", () => {
  if (!storageReady) return notice("Cannot export until the songbook has been restored.", true);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const date = new Date();
  const pad = number => String(number).padStart(2, "0");
  const timestamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  downloadFile(blob, `sing-together-songbook_${timestamp}.json`);
  notice("The backup has been downloaded.");
});
$("restore").addEventListener("click", () => $("backup-file").click());
$("backup-file").addEventListener("change", async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 10_000_000) throw new Error("The backup is larger than 10 MB.");
    const restored = JSON.parse(await file.text());
    if (!validData(restored)) throw new Error("This is not a valid Sing Together backup.");
    if (!await decide("Import backup", "Importing will replace the songbook and setlists on this device.", null, "Import")) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
    data = restored;
    storageReady = true;
    selectedSet = null;
    selectedSong = null;
    viewHistory = [viewLocation("library")];
    viewHistoryIndex = 0;
    showView("library");
    notice("The backup has been imported.");
  } catch (error) {
    notice(`Could not import the backup: ${error.message}`, true);
  } finally {
    input.value = "";
  }
});

async function prepareOffline() {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) return;
  const status = $("offline-status");
  status.textContent = "Preparing offline access …";
  try {
    const registration = await navigator.serviceWorker.register("./service-worker.js");
    const watch = worker => {
      if (!worker) return;
      const report = () => {
        if (worker.state === "activated") status.textContent = "The app is ready for offline use on this device.";
        else if (worker.state === "installed" && registration.active) status.textContent = "An update is ready. Close all Sing Together tabs and reopen the app.";
        else if (worker.state === "redundant") status.textContent = "Offline access could not be prepared or updated. Check your internet connection and try again.";
      };
      worker.addEventListener("statechange", report);
      report();
    };
    registration.addEventListener("updatefound", () => watch(registration.installing));
    if (registration.waiting) watch(registration.waiting);
    else if (registration.installing) watch(registration.installing);
    else if (registration.active) status.textContent = "The app is ready for offline use on this device.";
  } catch (error) {
    status.textContent = `Offline access could not be prepared: ${error.message}`;
  }
}

render();
prepareOffline();
