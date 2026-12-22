// Turns ==highlight== and **colour** on or off for the chosen words, so nobody has to type the signs.
const MARKED = /(==(?=\S).+?(?<=\S)==|\*\*(?=\S).+?(?<=\S)\*\*)/s; // the same rule as src/sketch.js

// Every letter with its mark, and where each place in the typed text falls among the letters
function read(raw) {
  const letters = [], place = [];
  for (const part of raw.split(MARKED)) {
    const sign = MARKED.test(part) && part.slice(0, 2);
    [...Array(part.length).keys()].forEach(i => { place.push(letters.length); if (!sign || (i > 1 && i < part.length - 2)) letters.push([part[i], sign || '']); });
  }
  place.push(letters.length);
  return { letters, place };
}

// Returns the new text and what to select in it. With nothing chosen it takes the word at the cursor.
export function toggleMark(raw, from, to, sign) {
  const { letters, place } = read(raw), space = i => /\s/.test(letters[i]?.[0] ?? ' ');
  let a = place[from], b = place[to];
  if (a === b) { while (a > 0 && !space(a - 1)) a--; while (b < letters.length && !space(b)) b++; }
  while (a < b && space(a)) a++;
  while (b > a && space(b - 1)) b--;
  if (a === b) return { text: raw, from, to };
  const off = letters.slice(a, b).every(([, m]) => m === sign);
  for (let i = a; i < b; i++) letters[i][1] = off ? '' : sign;
  let text = '', start = 0, end = 0;
  for (let i = 0; i < letters.length;) {
    let j = i; while (j < letters.length && letters[j][1] === letters[i][1]) j++;
    let x = i, y = j; const m = letters[i][1];
    if (m) { while (x < y && space(x)) x++; while (y > x && space(y - 1)) y--; } // a mark never starts or ends with a space
    for (let k = i; k <= j; k++) {
      if (m && x < y && k === y) text += m;
      if (m && x < y && k === x) text += m;
      if (k === a && k < j) start = text.length;
      if (k < j) text += letters[k][0];
      if (k + 1 === b) end = text.length;
    }
    i = j;
  }
  return { text, from: start, to: end };
}
