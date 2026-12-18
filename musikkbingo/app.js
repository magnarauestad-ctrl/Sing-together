"use strict";

const $ = id => document.getElementById(id);
let importedPlaylists = [];
let readyToPrint = false;

function showMessage(message) {
  $("message").textContent = message;
}

function songsFromText(text) {
  const seen = new Set();
  return text.split(/\r?\n/).map(line => line.trim()).filter(line => {
    const key = line.toLocaleLowerCase("no");
    if (!line || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mainArtist(value) {
  let artist = "";
  for (let index = 0; index < value.length; index++) {
    if (value[index] === "\\" && value[index + 1] === ",") {
      artist += ",";
      index++;
    } else if (value[index] === ",") {
      break;
    } else {
      artist += value[index];
    }
  }
  return artist.replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
}

function updateCount() {
  const songs = songsFromText($("songs").value);
  $("song-count").textContent = `${songs.length} unike sanger`;
}

function invalidate() {
  readyToPrint = false;
  document.body.classList.remove("print-ready");
  $("print").disabled = true;
  $("shorten-report").hidden = true;
  $("shorten-details").hidden = true;
  if ($("cards").childElementCount) {
    $("preview-description").textContent = "Innstillingene er endret. Lag arkene på nytt før utskrift.";
  }
}

function abbreviate(text, limit) {
  if (text.length <= limit) return text;
  let start = text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, "");
  const space = start.lastIndexOf(" ");
  if (space >= (limit - 1) * 0.6) start = start.slice(0, space);
  return `${start.trimEnd()}…`;
}

function shortenSongs(songs) {
  const key = song => song.toLocaleLowerCase("no");
  const originals = new Set(songs.map(key));
  const candidates = songs.map(song => {
    if (song.length <= 45) return { text: song, truncated: false };
    const separator = song.lastIndexOf(" – ");
    let title = separator < 0 ? song : song.slice(0, separator);
    let artist = separator < 0 ? "" : song.slice(separator + 3);
    const suffix = title.match(/\s*(?:\(([^()]*)\)|\[([^\[\]]*)\]|\s+[-–—]\s+([^-–—]+))\s*$/);
    if (suffix) {
      const descriptor = (suffix[1] || suffix[2] || suffix[3] || "").trim();
      const shortened = title.slice(0, suffix.index).trim();
      if (shortened && /^(?:(?:19|20)\d{2}\s+)?(?:remaster(?:ed)?(?:\s+version)?|radio edit)(?:\s+(?:19|20)\d{2})?$/i.test(descriptor)) {
        title = shortened;
      }
    }
    let text = artist ? `${title} – ${artist}` : title;
    const truncated = text.length > 120;
    if (truncated) {
      if (artist) {
        const artistLimit = Math.min(artist.length, Math.max(37, 117 - Math.min(title.length, 80)));
        title = abbreviate(title, 117 - artistLimit);
        artist = abbreviate(artist, artistLimit);
        text = `${title} – ${artist}`;
      } else {
        text = abbreviate(title, 120);
      }
    }
    return { text, truncated };
  });
  const candidateCounts = new Map();
  for (const candidate of candidates) {
    const candidateKey = key(candidate.text);
    candidateCounts.set(candidateKey, (candidateCounts.get(candidateKey) || 0) + 1);
  }
  let blocked = 0;
  let truncated = 0;
  const changes = [];
  const result = songs.map((song, index) => {
    const candidate = candidates[index];
    if (candidate.text === song) return song;
    if (originals.has(key(candidate.text)) || candidateCounts.get(key(candidate.text)) > 1) {
      blocked++;
      return song;
    }
    if (candidate.truncated) truncated++;
    changes.push({ original: song, shortened: candidate.text });
    return candidate.text;
  });
  return { songs: result, changes, blocked, truncated };
}

function getPlaylists(data) {
  if (!data || !Array.isArray(data.playlists)) {
    throw new Error("Filen er ikke en gjenkjent spillelistefil fra Spotifys kontodata.");
  }
  return data.playlists.map((playlist, index) => {
    if (!playlist || !Array.isArray(playlist.items)) {
      throw new Error(`Spilleliste ${index + 1} mangler en gyldig sangliste.`);
    }
    let skipped = 0;
    const songs = [];
    for (const item of playlist.items) {
      const track = item?.track || item?.localTrack;
      const title = track?.trackName;
      if (typeof title !== "string" || !title.trim()) {
        skipped++;
        continue;
      }
      const artist = typeof track.artistName === "string" ? mainArtist(track.artistName) : "";
      songs.push(artist ? `${title.trim()} – ${artist}` : title.trim());
    }
    return {
      name: typeof playlist.name === "string" && playlist.name.trim() ? playlist.name.trim() : `Spilleliste ${index + 1}`,
      songs,
      skipped
    };
  });
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let closed = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else {
        field += char;
      }
    } else if (char === '"') {
      if (field || closed) throw new Error("Ugyldige anførselstegn i CSV-filen.");
      quoted = true;
    } else if (char === "," || char === "\r" || char === "\n") {
      row.push(field);
      field = "";
      closed = false;
      if (char !== ",") {
        rows.push(row);
        row = [];
        if (char === "\r" && text[i + 1] === "\n") i++;
      }
    } else {
      if (closed) throw new Error("Uventede tegn etter et sitert CSV-felt.");
      field += char;
    }
  }
  if (quoted) throw new Error("CSV-filen har et uavsluttet sitert felt.");
  if (row.length || field || closed) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function getCsvPlaylist(text, filename) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error("CSV-filen er tom.");
  const headers = rows[0].map(header => header.trim().toLowerCase());
  const titleIndex = headers.indexOf("track name");
  const artistIndex = headers.indexOf("artist name(s)");
  if (titleIndex < 0 || artistIndex < 0) {
    throw new Error("CSV-filen må ha kolonnene «Track Name» og «Artist Name(s)». Bruk engelsk språk i Exportify.");
  }
  let skipped = 0;
  const songs = [];
  for (const row of rows.slice(1)) {
    if (row.every(value => !value.trim())) continue;
    if (row.length !== headers.length) throw new Error("En rad i CSV-filen har feil antall kolonner.");
    const title = row[titleIndex].replace(/\s+/g, " ").trim();
    const artist = mainArtist(row[artistIndex]);
    if (!title) { skipped++; continue; }
    songs.push(artist ? `${title} – ${artist}` : title);
  }
  return { name: filename.replace(/\.csv$/i, "") || "Spilleliste", songs, skipped };
}

async function importFiles(files) {
  const lists = [];
  for (const file of files) {
    try {
      const contents = await file.text();
      const playlists = /\.csv$/i.test(file.name)
        ? [getCsvPlaylist(contents, file.name)]
        : getPlaylists(JSON.parse(contents));
      lists.push(...playlists.map(list => ({...list, file: file.name})));
    } catch (error) {
      throw new Error(`${file.name}: ${error.message}`);
    }
  }
  if (!lists.length) throw new Error("Ingen spillelister ble funnet i filene.");
  return lists;
}

function randomInt(max) {
  const values = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  do { crypto.getRandomValues(values); } while (values[0] >= limit);
  return values[0] % max;
}

function shuffled(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function spreadFinishCards(songs, songsPerCard, count) {
  const firstFinish = songs.length > songsPerCard ? songsPerCard + 1 : songsPerCard;
  const lastFinish = songs.length;
  const targets = Array.from({ length: count }, (_, index) =>
    count === 1
      ? Math.round((firstFinish + lastFinish) / 2)
      : firstFinish + Math.round(index * (lastFinish - firstFinish) / (count - 1))
  );
  const used = new Set();
  const cards = [];
  for (const target of shuffled(targets)) {
    let selection = null;
    for (let attempt = 0; attempt < 100; attempt++) {
      const candidates = shuffled(songs.slice(0, target - 1)).slice(0, songsPerCard - 1);
      const selectionKey = JSON.stringify([...candidates, songs[target - 1]].sort((a, b) => a.localeCompare(b, "no")));
      if (used.has(selectionKey)) continue;
      used.add(selectionKey);
      selection = [...candidates, songs[target - 1]];
      break;
    }
    if (!selection) return null;
    cards.push(selection);
  }
  return cards;
}

function createCard(title, tracks, size, number) {
  const card = document.createElement("article");
  card.className = "bingo-card";
  card.style.setProperty("--grid-size", size);
  const top = document.createElement("div");
  top.className = "card-top";
  const kicker = document.createElement("div");
  kicker.className = "card-kicker";
  kicker.textContent = "LYTT · KRYSS AV · VINN";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const subtitle = document.createElement("div");
  subtitle.className = "card-subtitle";
  subtitle.textContent = `Bingoark ${number} · Kryss av når du hører sangen`;
  top.append(kicker, heading, subtitle);
  const grid = document.createElement("div");
  grid.className = "card-grid";
  let trackIndex = 0;
  for (let index = 0; index < size * size; index++) {
    const cell = document.createElement("div");
    cell.className = "card-cell";
    if (size % 2 === 1 && index === Math.floor(size * size / 2)) {
      cell.classList.add("free-cell");
      cell.setAttribute("role", "img");
      cell.setAttribute("aria-label", "Fri rute – Musikkbingo");
      const note = document.createElement("span");
      note.className = "free-note";
      note.textContent = "♫";
      const logo = document.createElement("span");
      logo.className = "free-logo";
      logo.textContent = "MUSIKKBINGO";
      const label = document.createElement("span");
      label.className = "free-label";
      label.textContent = "FRI RUTE";
      cell.append(note, logo, label);
    } else {
      const track = tracks[trackIndex++];
      cell.textContent = track;
      const length = track.length;
      const printFont = Math.max(9, Math.min(size === 5 ? 10 : 12, 340 / Math.max(length, 1)));
      cell.style.setProperty("--print-font", `${printFont}pt`);
      cell.style.setProperty("--cell-font", `${Math.max(11, printFont * .8)}px`);
    }
    grid.append(cell);
  }
  const footer = document.createElement("div");
  footer.className = "card-footer";
  footer.textContent = "Når du har en full rekke, rop BINGO!";
  card.append(top, grid, footer);
  return card;
}

$("playlist-file").addEventListener("change", async event => {
  const input = event.currentTarget;
  if (!input.files.length) return;
  try {
    const lists = await importFiles(Array.from(input.files));
    importedPlaylists = lists;
    const select = $("playlist-select");
    select.replaceChildren();
    lists.forEach((list, index) => {
      const option = document.createElement("option");
      option.value = index;
      option.textContent = `${list.name} (${list.songs.length} sanger) – ${list.file}`;
      select.append(option);
    });
    $("playlist-picker").hidden = false;
    showMessage("Velg en spilleliste og trykk «Bruk denne spillelisten».");
  } catch (error) {
    showMessage(`Kunne ikke importere: ${error.message}`);
  } finally {
    input.value = "";
  }
});

$("use-playlist").addEventListener("click", () => {
  const list = importedPlaylists[Number($("playlist-select").value)];
  if (!list) return;
  $("songs").value = list.songs.join("\n");
  $("card-title").value = list.name.slice(0, 60);
  updateCount();
  invalidate();
  showMessage(list.skipped ? `${list.skipped} elementer uten sangtittel ble hoppet over.` : `«${list.name}» er lagt til.`);
});

$("songs").addEventListener("input", () => { updateCount(); invalidate(); });
for (const id of ["card-title", "grid-size", "card-count", "shorten-titles", "spread-finish"]) {
  $(id).addEventListener("input", invalidate);
  $(id).addEventListener("change", invalidate);
}

$("generate").addEventListener("click", () => {
  const originalSongs = songsFromText($("songs").value);
  const size = Number($("grid-size").value);
  const count = Number($("card-count").value);
  const title = $("card-title").value.trim();
  if (!title) return showMessage("Skriv inn en tittel på bingoarket.");
  if (![3, 4, 5].includes(size)) return showMessage("Velg en gyldig størrelse på rutenettet.");
  if (!Number.isInteger(count) || count < 1 || count > 100) return showMessage("Velg mellom 1 og 100 bingoark.");
  const songsPerCard = size * size - (size % 2);
  if (originalSongs.length < songsPerCard) return showMessage(`Du trenger minst ${songsPerCard} unike sanger for ${size} × ${size}. Du har ${originalSongs.length}.`);
  if (originalSongs.some(song => /^(https?:\/\/open\.spotify\.com\/|spotify:)/i.test(song))) {
    return showMessage("Listen inneholder Spotify-lenker, ikke sangtitler. Importer spillelistefilen eller skriv inn sangtitlene.");
  }
  const shortened = $("shorten-titles").checked
    ? shortenSongs(originalSongs)
    : { songs: originalSongs, changes: [], blocked: 0, truncated: 0 };
  const songs = shortened.songs;
  const longSong = songs.find(song => song.length > 120);
  if (longSong) {
    const instruction = $("shorten-titles").checked
      ? "Forkortingen ville gitt like titler. Endre denne sangen manuelt"
      : "Slå på forkorting eller endre denne sangen manuelt";
    return showMessage(`${instruction}: ${longSong}`);
  }
  const cards = [];
  let finishSpreadApplied = false;
  if ($("spread-finish").checked) {
    const selections = spreadFinishCards(songs, songsPerCard, count);
    if (selections) {
      selections.forEach((selection, index) => cards.push(createCard(title, shuffled(selection), size, index + 1)));
      finishSpreadApplied = true;
    }
  }
  if (!finishSpreadApplied) {
    const unique = new Set();
    for (let attempt = 0; cards.length < count && attempt < count * 30; attempt++) {
      const selection = shuffled(songs).slice(0, songsPerCard);
      const key = JSON.stringify(selection);
      if (unique.has(key)) continue;
      unique.add(key);
      cards.push(createCard(title, selection, size, cards.length + 1));
    }
  }
  if (cards.length < count) return showMessage("Kunne ikke lage nok ulike ark. Prøv færre ark eller flere sanger.");
  $("cards").replaceChildren(...cards);
  $("empty").hidden = true;
  $("preview-description").textContent = `${count} ulike bingoark er klare til utskrift.${$("spread-finish").checked && !finishSpreadApplied ? " Spredning var ikke mulig med dette antallet sanger og ark; flere kan fullføre samtidig." : ""}`;
  $("print").disabled = false;
  readyToPrint = true;
  document.body.classList.add("print-ready");
  if ($("shorten-titles").checked) {
    const longCount = songs.filter(song => song.length > 60).length;
    const parts = [`${shortened.changes.length} sangtitler forkortet på arkene.`];
    if (shortened.blocked) parts.push(`${shortened.blocked} beholdt for å unngå like titler.`);
    if (shortened.truncated) parts.push(`${shortened.truncated} svært lange oppføringer er avkortet med «…». Sjekk at sangene er gjenkjennelige.`);
    if (longCount) parts.push(`${longCount} er fortsatt lange og kan redigeres i sanglisten.`);
    $("shorten-report").textContent = parts.join(" ");
    $("shorten-report").hidden = false;
    const list = $("shorten-changes");
    list.replaceChildren();
    for (const change of shortened.changes) {
      const item = document.createElement("li");
      item.textContent = `${change.original} → ${change.shortened}`;
      list.append(item);
    }
    $("shorten-details").hidden = shortened.changes.length === 0;
  }
  showMessage("");
});

$("print").addEventListener("click", () => {
  if (readyToPrint) window.print();
});
