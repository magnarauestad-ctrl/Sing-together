"use strict";

function fitPresentation(slide, lyrics) {
  lyrics.style.fontSize = "";
  if (!slide.clientHeight || slide.scrollHeight <= slide.clientHeight) return;
  let low = 16;
  let high = parseFloat(getComputedStyle(lyrics).fontSize);
  while (high - low > 1) {
    const size = (low + high) / 2;
    lyrics.style.fontSize = `${size}px`;
    if (slide.scrollHeight > slide.clientHeight) high = size;
    else low = size;
  }
  lyrics.style.fontSize = `${low}px`;
}
