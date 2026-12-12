"use strict";

const presentation = (() => {
  const controls = document.getElementById("presentation-controls");
  const toggle = document.getElementById("presentation-toggle");
  const dialog = document.getElementById("presentation-dialog");
  const status = document.getElementById("presentation-status");
  const pedalStatus = document.getElementById("pedal-status");
  const pedalStorageKey = "samspill-presentation-pedal-key";
  let active = false;
  let slides = [];
  let index = 0;
  let channel = null;
  let connectionTimer = null;
  let ignoreScrollUntil = 0;
  let scrollPending = false;
  let blank = false;
  let pedalKey = null;
  let learningPedal = false;
  let pedalTimer = null;
  const heading = /^\s*\[?\s*(verse|vers|chorus|refrain|refreng|bridge|bro|intro|outro|pre[ -]?chorus|mellomspill)(?:\s+\d+)?\s*\]?\s*:?\s*$/i;

  try {
    pedalKey = localStorage.getItem(pedalStorageKey);
  } catch (error) {
    pedalStatus.textContent = `Could not load pedal settings: ${error.message}`;
  }

  function showPedalStatus(message) {
    pedalStatus.textContent = message || (pedalKey
      ? `One-button pedal: ${pedalKey === " " ? "Space" : pedalKey}. One press goes forward; two quick presses go back.`
      : "Set a one-button pedal, or use arrow keys or Page Up / Page Down.");
    document.getElementById("pedal-clear").hidden = !pedalKey;
  }
  if (!pedalStatus.textContent) showPedalStatus();
  else document.getElementById("pedal-clear").hidden = !pedalKey;

  function splitLine(text) {
    const result = [];
    let line = "";
    for (let word of text.trim().split(/\s+/)) {
      let characters = Array.from(word);
      while (characters.length > 58) {
        if (line) { result.push(line); line = ""; }
        result.push(characters.slice(0, 58).join(""));
        characters = characters.slice(58);
      }
      word = characters.join("");
      if (line && line.length + word.length + 1 > 58) { result.push(line); line = ""; }
      line += (line ? " " : "") + word;
    }
    if (line) result.push(line);
    return result;
  }

  function readSlides() {
    const result = [];
    let lines = [];
    let elements = [];
    let label = "";
    const flush = () => {
      if (lines.length) result.push({ label, lines, elements });
      lines = [];
      elements = [];
    };
    for (const element of document.getElementById("song-content").children) {
      if (element.classList.contains("chord-line") || element.classList.contains("link-only")) continue;
      const copy = element.cloneNode(true);
      copy.querySelectorAll(".chord").forEach(chord => chord.remove());
      const text = copy.textContent.trim();
      if (element.classList.contains("section-label") || heading.test(text)) {
        flush();
        label = text.replace(/:$/, "").trim().replace(/^\[|\]$/g, "").trim();
        continue;
      }
      if (!text) { flush(); continue; }
      if (/^[eEBGDA]\|[-\d|hpb/\\~x ]+/.test(text)) continue;
      for (const line of splitLine(text)) {
        lines.push(line);
        if (!elements.includes(element)) elements.push(element);
        if (lines.length === 4) flush();
      }
    }
    flush();
    return result;
  }

  function message() {
    const song = data.songs.find(item => item.id === selectedSong);
    const slide = slides[index];
    return { type: "slide", title: song?.title || "", label: slide?.label || "Lyrics",
      lines: slide?.lines || [], index, total: slides.length,
      nextSong: !!adjacentSong(1), blank, pedalKey };
  }

  function adjacentSong(step) {
    const set = readerFromSet && data.sets.find(item => item.id === selectedSet);
    const position = set ? set.songIds.indexOf(selectedSong) : -1;
    return position < 0 ? null : set.songIds[position + step] || null;
  }

  function render() {
    document.querySelectorAll("#song-content .present-current").forEach(element => element.classList.remove("present-current"));
    if (!active || !slides.length) return;
    const slide = slides[index];
    slide.elements.forEach(element => element.classList.add("present-current"));
    document.getElementById("presentation-prev").disabled = index === 0;
    document.getElementById("presentation-next").disabled = index === slides.length - 1;
    document.getElementById("mirror-prev").disabled = index === 0;
    document.getElementById("mirror-next").disabled = index === slides.length - 1;
    document.getElementById("presentation-next-song").disabled = !adjacentSong(1);
    document.getElementById("mirror-next-song").disabled = !adjacentSong(1);
    const blackButton = document.getElementById("presentation-black");
    blackButton.textContent = blank ? "Show lyrics" : "Black screen";
    blackButton.setAttribute("aria-pressed", String(blank));
    dialog.classList.toggle("presentation-blank", blank);
    document.getElementById("mirror-black-overlay").hidden = !blank;
    document.getElementById("presentation-label").textContent = slide.label || "Lyrics";
    document.getElementById("presentation-lyrics").textContent = slide.lines.join("\n");
    document.getElementById("presentation-count").textContent = `${index + 1} / ${slides.length}`;
    if (dialog.open) fitPresentation(dialog.querySelector(".presentation-slide"), document.getElementById("presentation-lyrics"));
    status.textContent = `Showing ${slide.label || "lyrics"} · part ${index + 1} of ${slides.length}.`;
    if (channel) channel.postMessage(message());
  }

  function select(next, scroll) {
    if (!active || !slides.length) return;
    index = Math.max(0, Math.min(slides.length - 1, next));
    if (scroll && !dialog.open) {
      ignoreScrollUntil = performance.now() + 700;
      slides[index].elements[0]?.scrollIntoView({ block: "start", behavior: "auto" });
    }
    render();
  }

  function cancelPedal() {
    clearTimeout(pedalTimer);
    pedalTimer = null;
  }

  function goSong(step, lastPart = false) {
    const song = adjacentSong(step);
    if (!song) return;
    cancelPedal();
    openSong(song, true);
    if (lastPart && active) select(slides.length - 1, !dialog.open);
  }

  function pedalPress() {
    if (pedalTimer !== null) {
      cancelPedal();
      if (index > 0) select(index - 1, !dialog.open);
      else goSong(-1, true);
    } else {
      pedalTimer = setTimeout(() => {
        pedalTimer = null;
        if (!active) return;
        if (index < slides.length - 1) select(index + 1, !dialog.open);
        else goSong(1);
      }, 450);
    }
  }

  function setBlank(value) {
    cancelPedal();
    blank = value;
    render();
    if (dialog.open) {
      (blank ? document.getElementById("mirror-black-overlay") : document.getElementById("mirror-black")).focus();
    }
  }

  function stop() {
    cancelPedal();
    if (learningPedal) showPedalStatus();
    learningPedal = false;
    blank = false;
    active = false;
    if (dialog.open) dialog.close();
    dialog.classList.remove("presentation-blank");
    document.getElementById("mirror-black-overlay").hidden = true;
    if (channel) {
      channel.postMessage({ type: "stop" });
      channel.close();
      channel = null;
    }
    clearTimeout(connectionTimer);
    slides = [];
    index = 0;
    controls.hidden = true;
    toggle.textContent = "Start presentation";
    toggle.setAttribute("aria-pressed", "false");
    document.querySelectorAll("#song-content .present-current").forEach(element => element.classList.remove("present-current"));
  }

  function refresh() {
    if (!active) return;
    slides = readSlides();
    if (!slides.length) {
      slides = [{ label: "Lyrics unavailable", lines: ["No lyrics available for this song."], elements: [] }];
    }
    index = Math.min(index, slides.length - 1);
    render();
  }

  function indexAtScroll() {
    const viewport = document.body.classList.contains("song-fullscreen") ?
      document.getElementById("reader-view").getBoundingClientRect() : { top: 0, height: window.innerHeight };
    const threshold = viewport.top + viewport.height * 0.35;
    let candidate = 0;
    slides.forEach((slide, i) => {
      if (slide.elements[0] && slide.elements[0] !== slides[i - 1]?.elements[0] &&
          slide.elements[0].getBoundingClientRect().top <= threshold) candidate = i;
    });
    return candidate;
  }

  function start() {
    slides = readSlides();
    if (!slides.length) {
      document.getElementById("reader-status").textContent = "No lyrics available for presentation.";
      return;
    }
    active = true;
    controls.hidden = false;
    index = document.getElementById("presentation-follow").checked ? indexAtScroll() : 0;
    toggle.textContent = "Stop presentation";
    toggle.setAttribute("aria-pressed", "true");
    document.getElementById("reader-status").textContent = "";
    render();
  }

  function openSecondScreen() {
    if (!("BroadcastChannel" in window) || !window.isSecureContext) {
      status.textContent = "A second screen requires HTTPS or localhost and a browser that supports BroadcastChannel. Use Show lyrics here for screen mirroring.";
      return;
    }
    if (channel) { channel.postMessage({ type: "stop" }); channel.close(); }
    clearTimeout(connectionTimer);
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const token = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    channel = new BroadcastChannel(`sing-together-presentation:${token}`);
    channel.onmessage = event => {
      if (!active || !event.data) return;
      if (event.data.type === "ready") {
        clearTimeout(connectionTimer);
        channel.postMessage(message());
        status.textContent = "Second screen connected. Move the window to the display.";
      } else if (event.data.type === "previous") { cancelPedal(); select(index - 1, true); }
      else if (event.data.type === "next") { cancelPedal(); select(index + 1, true); }
      else if (event.data.type === "next-song") goSong(1);
      else if (event.data.type === "toggle-blank") setBlank(!blank);
      else if (event.data.type === "pedal" && pedalKey && event.data.key === pedalKey) pedalPress();
      else if (event.data.type === "closed") status.textContent = "Second screen closed.";
    };
    const url = new URL("presentation.html", document.baseURI);
    url.hash = token;
    const popup = window.open(url.href, "_blank", "popup,width=1000,height=700");
    if (!popup) {
      channel.close();
      channel = null;
      status.textContent = "The second-screen window was blocked. Allow pop-ups and try again.";
      return;
    }
    status.textContent = "Connecting to the second screen …";
    connectionTimer = setTimeout(() => {
      if (channel) status.textContent = "The second screen did not connect. Check your browser settings or use Show lyrics here.";
    }, 5000);
  }

  toggle.addEventListener("click", () => active ? stop() : start());
  document.getElementById("presentation-prev").addEventListener("click", () => { cancelPedal(); select(index - 1, true); });
  document.getElementById("presentation-next").addEventListener("click", () => { cancelPedal(); select(index + 1, true); });
  document.getElementById("mirror-prev").addEventListener("click", () => { cancelPedal(); select(index - 1, false); });
  document.getElementById("mirror-next").addEventListener("click", () => { cancelPedal(); select(index + 1, false); });
  for (const id of ["presentation-next-song", "mirror-next-song"]) {
    document.getElementById(id).addEventListener("click", () => goSong(1));
  }
  for (const id of ["presentation-black", "mirror-black", "mirror-black-overlay"]) {
    document.getElementById(id).addEventListener("click", () => setBlank(!blank));
  }
  document.getElementById("pedal-set").addEventListener("click", () => {
    cancelPedal();
    learningPedal = true;
    showPedalStatus("Press your pedal once now. Press Escape to cancel.");
  });
  document.getElementById("pedal-clear").addEventListener("click", () => {
    cancelPedal();
    learningPedal = false;
    pedalKey = null;
    try {
      localStorage.removeItem(pedalStorageKey);
      showPedalStatus();
    } catch (error) {
      showPedalStatus(`Pedal disabled for this session, but could not save the setting: ${error.message}`);
    }
    render();
  });
  document.getElementById("mirror-close").addEventListener("click", () => dialog.close());
  document.getElementById("presentation-mirror").addEventListener("click", () => {
    stopScrolling();
    dialog.showModal();
    fitPresentation(dialog.querySelector(".presentation-slide"), document.getElementById("presentation-lyrics"));
  });
  document.getElementById("presentation-window").addEventListener("click", openSecondScreen);
  document.addEventListener("keydown", event => {
    if (learningPedal && active) {
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === "Escape") {
        learningPedal = false;
        showPedalStatus();
      } else if (!event.ctrlKey && !event.altKey && !event.metaKey &&
          !["Tab", "Shift", "Control", "Alt", "Meta", "Unidentified", "Dead"].includes(event.key)) {
        pedalKey = event.key;
        learningPedal = false;
        try {
          localStorage.setItem(pedalStorageKey, pedalKey);
          showPedalStatus();
        } catch (error) {
          showPedalStatus(`Pedal set for this session, but could not save the setting: ${error.message}`);
        }
        render();
      } else showPedalStatus("This key cannot be used. Press the pedal again or Escape to cancel.");
      return;
    }
    if (event.key === "Escape" && dialog.open) {
      event.preventDefault();
      dialog.close();
      return;
    }
    if (!active || event.altKey || event.ctrlKey || event.metaKey ||
        document.getElementById("song-dialog").open || document.getElementById("decision-dialog").open ||
        (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable=true]"))) return;
    if (pedalKey && event.key === pedalKey) {
      event.preventDefault();
      if (!event.repeat) pedalPress();
      return;
    }
    if (event.repeat) return;
    const step = ["ArrowRight", "ArrowDown", "PageDown"].includes(event.key) ? 1 :
      ["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key) ? -1 : 0;
    if (step) { event.preventDefault(); cancelPedal(); select(index + step, !dialog.open); }
  });
  const onScroll = () => {
    if (!active || !document.getElementById("presentation-follow").checked || dialog.open ||
        performance.now() < ignoreScrollUntil || scrollPending) return;
    scrollPending = true;
    requestAnimationFrame(() => {
      scrollPending = false;
      if (!active || dialog.open || performance.now() < ignoreScrollUntil) return;
      const candidate = indexAtScroll();
      if (candidate !== index) select(candidate, false);
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => {
    if (dialog.open) fitPresentation(dialog.querySelector(".presentation-slide"), document.getElementById("presentation-lyrics"));
  });
  document.getElementById("reader-view").addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pagehide", stop);
  return { refresh, stop, newSong: () => { cancelPedal(); index = 0; } };
})();
