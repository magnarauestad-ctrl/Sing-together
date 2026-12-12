/* Load as a classic script, then call createChordDiagram("Am"). */
var createChordDiagram = (() => {
  // Each pair is [fret, finger], ordered from the low E string to the high e.
  // A fret of -1 means muted; 0 means open.
  const chords = new Map([
    ["C",  [[-1, 0], [3, 3], [2, 2], [0, 0], [1, 1], [0, 0]]],
    ["D",  [[-1, 0], [-1, 0], [0, 0], [2, 1], [3, 3], [2, 2]]],
    ["E",  [[0, 0], [2, 2], [2, 3], [1, 1], [0, 0], [0, 0]]],
    ["F",  [[-1, 0], [-1, 0], [3, 3], [2, 2], [1, 1], [1, 1]]],
    ["G",  [[3, 2], [2, 1], [0, 0], [0, 0], [0, 0], [3, 3]]],
    ["A",  [[-1, 0], [0, 0], [2, 1], [2, 2], [2, 3], [0, 0]]],
    ["Am", [[-1, 0], [0, 0], [2, 2], [2, 3], [1, 1], [0, 0]]],
    ["Dm", [[-1, 0], [-1, 0], [0, 0], [2, 2], [3, 3], [1, 1]]],
    ["Em", [[0, 0], [2, 2], [2, 3], [0, 0], [0, 0], [0, 0]]],
    ["A7", [[-1, 0], [0, 0], [2, 1], [0, 0], [2, 2], [0, 0]]],
    ["D7", [[-1, 0], [-1, 0], [0, 0], [2, 2], [1, 1], [2, 3]]],
    ["E7", [[0, 0], [2, 2], [0, 0], [1, 1], [0, 0], [0, 0]]],
    ["G7", [[3, 3], [2, 2], [0, 0], [0, 0], [0, 0], [1, 1]]],
    ["C7", [[-1, 0], [3, 3], [2, 2], [3, 4], [1, 1], [0, 0]]]
  ]);
  const strings = ["E (low)", "A", "D", "G", "B", "e (high)"];
  const svgNamespace = "http://www.w3.org/2000/svg";

  function element(name, attributes, text) {
    const node = document.createElementNS(svgNamespace, name);
    for (const [key, value] of Object.entries(attributes)) {
      node.setAttribute(key, value);
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }

  return function createChordDiagram(chord) {
    const fingering = chords.get(chord);
    if (!fingering) return null;

    const description = fingering.map(([fret, finger], index) => {
      const position = fret < 0 ? "muted" : fret === 0 ? "open" : `fret ${fret}, finger ${finger}`;
      return `${strings[index]}: ${position}`;
    }).join("; ");
    const svg = element("svg", {
      class: "chord-diagram",
      xmlns: svgNamespace,
      viewBox: "0 0 180 180",
      width: "180",
      height: "180",
      role: "img",
      "aria-label": `${chord} guitar chord. Strings from low to high: ${description}. Fingers: 1 index, 2 middle, 3 ring, 4 little.`
    });

    svg.appendChild(element("text", {
      x: 90, y: 19, class: "chord-diagram__name", "text-anchor": "middle"
    }, chord));

    for (let fret = 0; fret <= 4; fret++) {
      const y = 52 + fret * 24;
      svg.appendChild(element("line", {
        x1: 30, y1: y, x2: 150, y2: y,
        class: fret === 0 ? "chord-diagram__nut" : "chord-diagram__line"
      }));
    }

    fingering.forEach(([fret, finger], index) => {
      const x = 30 + index * 24;
      svg.appendChild(element("line", {
        x1: x, y1: 52, x2: x, y2: 148, class: "chord-diagram__line"
      }));
      if (fret <= 0) {
        svg.appendChild(element("text", {
          x, y: 43, class: "chord-diagram__marker", "text-anchor": "middle"
        }, fret < 0 ? "×" : "○"));
      } else {
        const y = 52 + (fret - 0.5) * 24;
        svg.appendChild(element("circle", {
          cx: x, cy: y, r: 9, class: "chord-diagram__finger"
        }));
        svg.appendChild(element("text", {
          x, y: y + 3.5, class: "chord-diagram__finger-number", "text-anchor": "middle"
        }, String(finger)));
      }
      svg.appendChild(element("text", {
        x, y: 170, class: "chord-diagram__string", "text-anchor": "middle"
      }, index === 5 ? "e" : strings[index][0]));
    });
    return svg;
  };
})();
