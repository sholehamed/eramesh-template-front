import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync('src/_brand-palettes.scss', 'utf8');
const palettes = [...source.matchAll(/@include velvet\((.*?)\);/g)];
assert.equal(palettes.length, 8);
const [light, dark] = source.split('&.dark-theme');
const rgb = hex => (hex.length === 4 ? hex.slice(1).split('').map(v => v + v).join('') : hex.slice(1))
  .match(/../g).map(v => parseInt(v, 16));
const mix = (a, b, weight) => a.map((v, i) => v * weight + b[i] * (1 - weight));
const lum = a => a.reduce((sum, v, i) => {
  const x = v / 255;
  return sum + [0.2126, 0.7152, 0.0722][i] * (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
}, 0);
let count = 0, minimum = Infinity;
for (const [, args] of palettes) {
  const [name, , , , , , ink, bright, base] = args.split(', ');
  for (const mode of [light, dark]) {
    const vars = Object.fromEntries([...mode.matchAll(/--([\w-]+): ([^;]+);/g)].map(m => [m[1], m[2]]));
    Object.assign(vars, {'brand-ink': ink, 'brand-bright': bright, 'brand-base': base});
    function resolve(value) {
      if (value === 'white' || value === 'black') return rgb(value === 'white' ? '#ffffff' : '#000000');
      if (value.startsWith('#')) return rgb(value);
      const ref = value.match(/^var\(--([\w-]+)\)$/);
      if (ref) return resolve(vars[ref[1]]);
      const [, a, weight, b] = value.match(/^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/);
      return mix(resolve(a), resolve(b), Number(weight) / 100);
    }
    const token = k => resolve(vars[k]);
    function check(k, bg) {
      const [a,b] = [lum(token(k)), lum(bg)].sort((x,y) => y-x);
      const ratio = (a + .05) / (b + .05);
      minimum = Math.min(minimum, ratio);
      count++;
      assert.ok(ratio >= 4.5, [name, mode === dark ? 'dark' : 'light', k, ratio].join(' '));
    }
    for (const surface of ['cardBgColor','bodyBgColor','surfaceColor']) {
      const bg = token(surface);
      for (const k of ['headingColor','bodyColor','mutedColor','primaryColor','errorColor','warningColor','successColor']) {
        check(k, bg);
        check(k, mix(token(k), bg, .1));
        check(k, mix(token('primaryColor'), bg, .12));
      }
    }
    check('on-primary', token('primaryColor'));
    check('on-primary', token('primaryHoverColor'));
    check('on-primary', mix(token('on-primary'), token('primaryColor'), .1));
  }
}
console.log({ count, minimum });
