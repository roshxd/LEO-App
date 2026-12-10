// Metaphone phonetic code (Lawrence Philips, 1990).
// Port of the Jellyfish implementation used by the Flask backend, so both
// sides give the same code for the same word (checked in tests/parity).

const VOWELS = 'aeiou';
const has = (set, ch) => ch !== '' && set.includes(ch);

export function metaphone(word) {
  let s = String(word || '').toLowerCase().normalize('NFKD').replace(/[^a-z ]/g, '');
  if (/^(kn|gn|pn|wr|ae)/.test(s)) s = s.slice(1);

  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    const next = i < s.length - 1 ? s[i + 1] : '';
    const nextnext = i < s.length - 2 ? s[i + 2] : '';
    const prev = i > 0 ? s[i - 1] : '';

    // skip doubles except for cc
    if (c === next && c !== 'c') { i += 1; continue; }

    if (has(VOWELS, c)) {
      if (i === 0 || prev === ' ') out.push(c);
    } else if (c === 'b') {
      // silent b at the end of a word after m (thumb, lamb)
      if (!(prev === 'm' && (next === '' || next === ' '))) out.push('b');
    } else if (c === 'c') {
      if ((next === 'i' && nextnext === 'a') || next === 'h') { out.push('x'); i += 1; }
      else if (has('iey', next)) { out.push('s'); i += 1; }
      else out.push('k');
    } else if (c === 'd') {
      if (next === 'g' && has('iey', nextnext)) { out.push('j'); i += 2; }
      else out.push('t');
    } else if ('fjlmnr'.includes(c)) {
      out.push(c);
    } else if (c === 'g') {
      if (has('iey', next)) out.push('j');
      else if (next === 'h' && !has(VOWELS, nextnext)) i += 1;
      else if (next === 'n' && nextnext === '') i += 1;
      else out.push('k');
    } else if (c === 'h') {
      if (i === 0 || has(VOWELS, next) || !VOWELS.includes(prev)) out.push('h');
    } else if (c === 'k') {
      if (i === 0 || prev !== 'c') out.push('k');
    } else if (c === 'p') {
      if (next === 'h') { out.push('f'); i += 1; }
      else out.push('p');
    } else if (c === 'q') {
      out.push('k');
    } else if (c === 's') {
      if (next === 'h') { out.push('x'); i += 1; }
      else if (next === 'i' && has('oa', nextnext)) { out.push('x'); i += 2; }
      else out.push('s');
    } else if (c === 't') {
      if (next === 'i' && has('oa', nextnext)) out.push('x');
      else if (next === 'h') { out.push('0'); i += 1; }
      else if (!(next === 'c' && nextnext === 'h')) out.push('t');
    } else if (c === 'v') {
      out.push('f');
    } else if (c === 'w') {
      if (i === 0 && next === 'h') { i += 1; out.push('w'); }
      else if (has(VOWELS, next)) out.push('w');
    } else if (c === 'x') {
      if (i === 0) {
        if (next === 'h' || (next === 'i' && has('oa', nextnext))) out.push('x');
        else out.push('s');
      } else { out.push('k'); out.push('s'); }
    } else if (c === 'y') {
      if (has(VOWELS, next)) out.push('y');
    } else if (c === 'z') {
      out.push('s');
    } else if (c === ' ') {
      if (out.length && out[out.length - 1] !== ' ') out.push(' ');
    }
    i += 1;
  }
  return out.join('').toUpperCase();
}
