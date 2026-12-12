"use strict";

const label = document.getElementById("screen-label");
const lyrics = document.getElementById("screen-lyrics");
const count = document.getElementById("screen-count");
const previous = document.getElementById("screen-prev");
const next = document.getElementById("screen-next");
const token = location.hash.slice(1);

if (!/^[0-9a-f]{32}$/.test(token) || !("BroadcastChannel" in window)) {
  label.textContent = "Open this screen from the songbook's presentation controls.";
} else {
  const channel = new BroadcastChannel(`sing-together-presentation:${token}`);
  channel.onmessage = event => {
    const data = event.data;
    if (!data) return;
    if (data.type === "stop") {
      label.textContent = "Presentation ended.";
      lyrics.textContent = "";
      count.textContent = "";
      previous.disabled = true;
      next.disabled = true;
    } else if (data.type === "slide" && Array.isArray(data.lines) && data.lines.every(line => typeof line === "string")) {
      label.textContent = data.label;
      lyrics.textContent = data.lines.join("\n");
      count.textContent = `${data.index + 1} / ${data.total}`;
      previous.disabled = data.index <= 0;
      next.disabled = data.index >= data.total - 1;
      fitPresentation(document.querySelector(".presentation-slide"), lyrics);
    }
  };
  const move = direction => channel.postMessage({ type: direction });
  previous.addEventListener("click", () => move("previous"));
  next.addEventListener("click", () => move("next"));
  document.addEventListener("keydown", event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = ["ArrowRight", "ArrowDown", "PageDown"].includes(event.key) ? "next" :
      ["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key) ? "previous" : "";
    if (direction) { event.preventDefault(); move(direction); }
  });
  window.addEventListener("resize", () => fitPresentation(document.querySelector(".presentation-slide"), lyrics));
  window.addEventListener("pagehide", () => { channel.postMessage({ type: "closed" }); channel.close(); });
  channel.postMessage({ type: "ready" });
}
