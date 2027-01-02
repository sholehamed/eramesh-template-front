import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Keep raw color values in the shared palette, including preview and shadow colors.
const themedFiles = [
  'src/app/shared/components/breadcrumb/breadcrumb.component.scss',
  'src/app/shared/components/page-header/page-header.component.scss',
  'src/app/shared/components/switch.component.css',
  'src/app/shared/components/skeleton/skeleton.component.ts',
  'src/app/shared/components/avatar-upload/avatar-upload.component.scss',
  'src/app/shared/components/chips-group-autocomplete/chips-group-autocomplete.component.scss',
  'src/app/shared/components/input-string.component.ts',
  'src/app/shared/components/input-select.component.ts',
  'src/app/shared/components/input-text-erea.component.ts',
  'src/app/features/system/menu-management/menu-management.component.scss',
  'src/app/shared/layouts/dashboard-layout/common/header/header.component.scss',
  'src/app/shared/layouts/dashboard-layout/common/sidebar/sidebar.component.scss',
  'src/app/shared/layouts/dashboard-layout/common/customizer-settings/customizer-settings.component.scss',
  'src/app/shared/layouts/dashboard-layout/common/footer/footer.component.scss',
  'src/app/shared/layouts/dashboard-layout/common/header/navbar/navbar.component.scss',
  'src/app/shared/components/grid/grid.component.scss',
  'src/app/features/system/system-dashboard/system-dashboard.component.scss',
  'src/app/shared/components/count-widget/count-widget.component.ts',
  'src/app/features/public/signup-checkout/signup-checkout.component.scss',
  'src/app/features/app/subscription/workspace-subscription.component.scss',
  'src/app/features/app/overview/workspace-overview.component.scss',
  'src/app/features/app/overview/workspace-website.component.scss',
  'src/app/shared/pages/auth/sign-in/sign-in.component.scss',
  'src/app/shared/components/share-captcha/share-captcha.component.ts',
  'src/app/shared/pages/auth/activate/activate.component.scss',
];
for (const path of themedFiles) {
  const styles = readFileSync(path, 'utf8');
  assert.doesNotMatch(styles, /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b|\b(?:rgba?|hsla?)\s*\(/i,
    path + ' contains a literal color. Use a shared token.');
}

const source = readFileSync('src/_brand-palettes.scss', 'utf8');
// Content actions must cover router-link anchors and native Material buttons with the same tokens.
assert.match(source, /\.action-surface\) :is\(button, a\)\.mdc-button/);
assert.match(source, /\.action-surface :is\(button, a\)\.mdc-button/);
assert.match(source, /\.action-surface :is\(button, a\)\.mdc-button[\s\S]*?\[aria-disabled="true"\]/);

// Check the shared dropdown rules as well as the palette values they consume.
const ui = readFileSync('src/_ui-kit.scss', 'utf8');
const options = ui.slice(ui.indexOf('.mat-mdc-select-panel {'), ui.indexOf('&::-webkit-scrollbar', ui.indexOf('.mat-mdc-select-panel {')));
assert.match(options, /\.mdc-list-item--selected[\s\S]*?\.mdc-list-item__primary-text\s*\{\s*color:\s*var\(--on-primary/);
assert.match(options, /--mat-minimal-pseudo-checkbox-selected-checkmark-color:\s*var\(--on-primary/);
assert.match(options, /\.mat-mdc-option-active[\s\S]*?background-color:\s*var\(--option-focus-bg/);
const palettes = [...source.matchAll(/@include velvet\(([\s\S]*?)\);/g)];
assert.equal(palettes.length, 8);
const hoverOpacity = Number(source.match(/--interaction-hover:\s*([\d.]+);/)[1]);
assert.ok(hoverOpacity > 0 && hoverOpacity < 1);
const alertTint = Number(source.match(/--alert-tint:\s*(\d+)%/)[1]) / 100;
const gridOpacity = Number(source.match(/--grid-hover-opacity:\s*(\d+)%/)[1]) / 100;
const toolbarOpacity = Number(source.match(/--toolbar-active-opacity:\s*(\d+)%/)[1]) / 100;
const selectedOpacity = Number(source.match(/--navigation-selected-opacity:\s*(\d+)%/)[1]) / 100;
assert.ok(source.includes('.sidebar-area.dark-sidebar {'), 'Standalone dark sidebar must inherit dark tokens');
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
  const name = args.match(/\$id:\s*"([\w-]+)"/)?.[1];
  assert.ok(name, 'Missing palette id');
  if (process.argv[2] && process.argv[2] !== name) continue;
  const preview = args.match(/\$preview:\s*\(([^)]+)\)/)?.[1].split(',').map(x => x.trim());
  assert.equal(preview?.length, 5, name + ' needs five preview colors');
  const validate = (hex, key) => {
    assert.match(hex ?? '', /^#[a-f\d]{6}$/i, name + ' $' + key + ' must be #RRGGBB');
    return hex;
  };
  preview.forEach(hex => validate(hex, 'preview'));
  const field = key => validate(args.match(new RegExp('\\$' + key + ':\\s*([^,\\s]+)'))?.[1], key);
  const ink = field('light-primary'), bright = field('dark-primary'), base = field('base');
  for (const mode of [light, dark]) {
    const vars = Object.fromEntries([...(light + (mode === dark ? dark : "")).matchAll(/--([\w-]+): ([^;]+);/g)].map(m => [m[1], m[2]]));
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
    let lowest = Infinity;
    function check(k, bg, state) {
      const [a,b] = [lum(token(k)), lum(bg)].sort((x,y) => y-x);
      const ratio = (a + .05) / (b + .05);
      minimum = Math.min(minimum, ratio);
      count++;
      lowest = Math.min(lowest, ratio);
      assert.ok(ratio >= 4.5, [name, mode === dark ? 'dark' : 'light', k, 'on', state, ratio.toFixed(2), '< 4.5'].join(' '));
    }
    for (const surface of ['cardBgColor','bodyBgColor','surfaceColor']) {
      const bg = token(surface);
      for (const k of ['headingColor','bodyColor','mutedColor','primaryColor','errorColor','warningColor','successColor']) {
        check(k, bg, surface);
        check(k, mix(token('bodyColor'), bg, toolbarOpacity), surface + ' toolbar expanded');
        check(k, mix(token(k), bg, hoverOpacity), surface + ' hover');
        check(k, mix(token('primaryColor'), bg, selectedOpacity), surface + ' selected');
      }
    }
    for (const k of ['successColor','errorColor','warningColor','primaryColor']) {
      check('on-primary', token(k), k + ' solid alert');
      check(k, mix(token(k), token('cardBgColor'), alertTint), k + ' subtle alert');
    }
    check('cardBgColor', token('headingColor'), 'snackbar text and action');
    check('disabled-text', token('disabled-surface'), 'disabled control');
    check('disabled-text', token('cardBgColor'), 'disabled text button');
    check('choice-mark', token('choice-fill'), 'checkbox mark and selected switch handle');
    for (const surface of ['cardBgColor', 'surfaceColor']) {
      check('choice-fill', token(surface), 'selected control on ' + surface);
      check('choice-outline', token(surface), 'unselected control on ' + surface);
    }
    const calendarRange = mix(token('primaryColor'), token('cardBgColor'), selectedOpacity);
    check('headingColor', calendarRange, 'calendar range or hover');
    check('primaryColor', calendarRange, 'today outline within range');
    check('disabled-text', token('cardBgColor'), 'unavailable date');
    check('headingColor', token('surfaceColor'), 'calendar navigation');
    check('on-primary', token('primaryColor'), 'selected date');
    check('cardBgColor', token('headingColor'), 'tooltip');
    check('bodyColor', token('cardBgColor'), 'dialog content');
    check('headingColor', token('cardBgColor'), 'dialog title');
    check('primaryColor', token('cardBgColor'), 'action keyboard focus');
    check('on-primary', token('errorColor'), 'destructive action');
    for (const tone of ['errorColor', 'primaryColor']) {
      check(tone, token('cardBgColor'), 'outlined action');
      check(tone, mix(token(tone), token('cardBgColor'), hoverOpacity), 'icon action hover');
    }
    for (const surface of ['cardBgColor', 'surfaceColor']) {
      check('errorColor', token(surface), 'validation feedback on ' + surface);
      check('mutedColor', token(surface), 'pending feedback on ' + surface);
      check('primaryColor', token(surface), 'field focus on ' + surface);
    }
    check('headingColor', token('surfaceColor'), 'chip label and remove icon');
    check('on-primary', token('primaryColor'), 'chip group badge');
    check('headingColor', mix(token('primaryColor'), token('cardBgColor'), selectedOpacity), 'active suggestion');
    check('mutedColor', token('cardBgColor'), 'search placeholder and option group');
    check('primaryColor', token('surfaceColor'), 'avatar placeholder');
    check('on-primary', token('primaryColor'), 'avatar camera');
    check('headingColor', token('surfaceColor'), 'avatar refresh hover');
    check('disabled-text', token('disabled-surface'), 'avatar disabled action');
    check('mutedColor', token('cardBgColor'), 'grid loading and empty feedback');
    check('errorColor', token('cardBgColor'), 'grid request error');
    for (const tone of ['successColor', 'warningColor', 'errorColor']) {
      check(tone, token('cardBgColor'), 'feedback dismiss action');
    }
    check('cardBgColor', token('choice-outline'), 'off switch thumb');
    check('choice-mark', token('errorColor'), 'warning switch thumb');
    check('bodyColor', token('bodyBgColor'), 'breadcrumb ancestors');
    check('primaryColor', token('cardBgColor'), 'breadcrumb current and hover');
    check('headingColor', token('surfaceColor'), 'grid column heading');
    const rowHover = mix(token('primaryColor'), token('cardBgColor'), gridOpacity);
    for (const tone of ['primaryColor', 'errorColor']) {
      check(tone, mix(token(tone), rowHover, hoverOpacity), 'action on hovered grid row');
    }
    for (const k of ['bodyColor','headingColor','successColor','mutedColor','primaryColor']) {
      check(k, rowHover, 'grid row hover');
    }
    check('primaryColor', mix(token('primaryColor'), token('cardBgColor'), .08), 'toolbar refresh hover');
    check('primaryColor', mix(token('primaryColor'), token('surfaceColor'), .08), 'grid filter hover');
    check('on-primary', token('primaryColor'), 'primaryColor');
    check('on-primary', token('primaryHoverColor'), 'primaryHoverColor');
    check('on-primary', mix(token('on-primary'), token('primaryColor'), hoverOpacity), 'button hover');
    console.log(name, mode === dark ? 'dark' : 'light', 'minimum', lowest.toFixed(2));
  }
}
assert.ok(count, "Unknown palette: " + process.argv[2]);
console.log({ count, minimum });
