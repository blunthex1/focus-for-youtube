// Checks every rule in src/styles/ported.css really applies: builds the smallest page structure matching each
// selector, then compares the element's computed style with the setting's <html> attribute present vs removed.
// A rule passes if at least one of its properties changes. Rules that can't be checked this way (hover states,
// ::before content, rules that depend on another setting) are listed as SKIP with the reason.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
const css = readFileSync(new URL('../src/styles/ported.css', import.meta.url), 'utf8');

// parse "/* key = value [file] */ <selectors> { body }" blocks (media-wrapped ones too)
const rules = [];
const re = /\/\* ([a-z_]+) = (.*?)\s+\[(.*?)\] \*\/\n([\s\S]*?)(?=\n\/\* [a-z_]+ = |\s*$)/g;
for (const m of css.matchAll(re)) {
  let block = m[4].trim(), media = null;
  const mm = /^@media([^{]*)\{([\s\S]*)\}\s*$/.exec(block);
  if (mm) { media = mm[1].trim(); block = mm[2].trim(); }
  const i = block.indexOf('{');
  const selectors = block.slice(0, i).split(',').map((s) => s.trim()).filter(Boolean);
  const props = [...block.slice(i + 1).matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]);
  rules.push({ key: m[1], value: m[2], file: m[3], selectors, props, media });
}

const ctx = await chromium.launchPersistentContext('/tmp/css' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 800));
await sw.evaluate((s) => chrome.storage.local.set(s), SAMPLE);
await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<html><body><div id="sandbox"></div></body></html>' }));
const page = await ctx.newPage();
await page.goto('https://www.youtube.com/watch?v=x'); await page.waitForTimeout(1200);

const parsedCount = await page.evaluate((css) => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); const n = st.sheet.cssRules.length; st.remove(); return n; }, readFileSync(EXT + '/styles.css', 'utf8'));
// count the top-level rules in the built stylesheet (all style files merged), skipping comments and strings
const expected = (() => { const t = readFileSync(EXT + '/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); let n = 0, depth = 0, q = null;
  for (const ch of t) { if (q) { if (ch === q) q = null; continue; } if (ch === '"' || ch === "'") q = ch; else if (ch === '{') { if (depth === 0) n++; depth++; } else if (ch === '}') depth--; } return n; })();
console.log(`${parsedCount === expected ? 'PASS' : 'FAIL'}  styles.css parses completely: ${parsedCount} of ${expected} rules`);

const results = await page.evaluate((rules) => {
  const root = document.documentElement;
  root.removeAttribute('it-layout-settling');
  const sandbox = document.getElementById('sandbox');
  const baseline = document.createElement('style'); document.head.prepend(baseline);
  const SENTINEL = { 'background': 'rgb(1, 2, 3)', 'background-color': 'rgb(1, 2, 3)', 'border-radius': '7px', 'display': 'inline-flex',
    'visibility': 'visible', 'opacity': '0.42', 'height': '123px', 'max-height': '123px', 'min-height': '12px', 'width': '321px', 'max-width': '321px',
    'min-width': '12px', 'margin': '3px', 'margin-top': '3px', 'padding': '3px', 'top': '9px', 'left': '9px', 'transform': 'translateX(1px)',
    'color': 'rgb(1, 2, 3)', 'fill': 'rgb(1, 2, 3)', 'box-shadow': 'rgb(1, 2, 3) 1px 1px', 'overflow': 'scroll', 'position': 'relative', 'padding-top': '3px', 'padding-bottom': '3px', 'object-fit': 'fill',
    'aspect-ratio': '3 / 1', 'border': '3px solid rgb(1, 2, 3)', 'outline': '3px solid rgb(1, 2, 3)', 'z-index': '3' };
  // build elements matching one compound selector like  ytd-watch-flexy#id.cls[attr='v']
  function makeCompound(compound) {
    if (/::|:hover|:focus|:active|:visited/.test(compound)) throw new Error('state/pseudo-element');
    let s = compound.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '').replace(/:(first-child|last-child|first-of-type|only-child)/g, '');
    const has = []; s = s.replace(/:has\(((?:[^()]|\([^()]*\))*)\)/g, (_, inner) => { has.push(inner.trim()); return ''; });
    if (/:[a-z]/.test(s)) throw new Error('unsupported :' + s.split(':')[1]);
    const tag = (/^[a-z][\w-]*/i.exec(s) || ['div'])[0];
    const el = document.createElement(tag === '*' ? 'div' : tag);
    for (const m of s.matchAll(/#([\w-]+)/g)) el.id = m[1];
    for (const m of s.matchAll(/\.([\w-]+)/g)) el.classList.add(m[1]);
    for (const m of s.matchAll(/\[([\w-]+)(?:([*^$~|]?=)['"]?([^'"\]]*)['"]?)?\]/g)) el.setAttribute(m[1], m[3] ?? '');
    for (const h of has) el.appendChild(build(h).top);
    return el;
  }
  function build(sel) { // returns { top, target }
    // split into compounds on whitespace/combinators that are outside (...), [...] and quotes
    const parts = []; let tok = '', depth = 0, quote = null;
    for (const ch of sel.trim()) {
      if (quote) { tok += ch; if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'") { quote = ch; tok += ch; continue; }
      if (ch === '(' || ch === '[') depth++;
      if (ch === ')' || ch === ']') depth--;
      if (depth === 0 && (/\s/.test(ch) || '>+~'.includes(ch))) { if (tok) parts.push(tok); tok = ''; if ('>+~'.includes(ch)) parts.push(ch); continue; }
      tok += ch;
    }
    if (tok) parts.push(tok);
    let top = null, cur = null, pending = ' ';
    for (const p of parts) {
      if (['>', '+', '~'].includes(p)) { pending = p; continue; }
      const el = makeCompound(p);
      if (!top) top = el;
      else if (pending === '+' || pending === '~') cur.after(el);
      else cur.appendChild(el);
      cur = el; pending = ' ';
    }
    return { top, target: cur };
  }
  const out = [];
  for (const r of rules) {
    const attr = 'it-' + r.key.replace(/_/g, '-');
    let tested = 0, applied = 0, why = '';
    for (const sel of r.selectors) {
      // the html[...] part comes from the real settings; other settings' attributes we add just for this check
      const m = /^html((?:\[[^\]]+\])*)\s*(.*)$/.exec(sel);
      if (!m) { why = 'no html[...] prefix'; continue; }
      const htmlConds = [...m[1].matchAll(/\[([\w-]+)(?:=['"]?([^'"\]]*)['"]?)?\]/g)];
      const foreign = htmlConds.filter(([, a]) => a !== attr && a !== 'data-page-type' && a !== 'it-pathname' && !root.hasAttribute(a));
      if (foreign.length) { why = 'needs another setting: ' + foreign.map((f) => f[1]).join(','); continue; }
      const pageType = htmlConds.find(([, a]) => a === 'data-page-type');
      if (pageType) root.setAttribute('data-page-type', pageType[2]);
      const path = htmlConds.find(([, a]) => a === 'it-pathname');
      if (path) root.setAttribute('it-pathname', path[2]);
      let built;
      try { built = build(m[2] || 'body'); } catch (e) { why = e.message; continue; }
      sandbox.replaceChildren(built.top);
      // give the target a YouTube-like starting value for each property the rule sets (low priority, so the rule
      // can override it): a plain mock element often already has e.g. no background or no rounded corners
      built.target.setAttribute('data-baseline', '');
      // (not for CSS variables: setting them on the element would block the value inherited from the page)
      baseline.textContent = '[data-baseline]{' + r.props.filter((p) => !p.startsWith('--')).map((p) => p + ':' + (SENTINEL[p] || 'initial')).join(';') + '}';
      const target = m[2] ? built.target : root; // a rule on html itself is checked on html
      const read = () => { const cs = getComputedStyle(target); return r.props.map((p) => cs.getPropertyValue(p)).join('|'); };
      const on = read(); const saved = root.getAttribute(attr); root.removeAttribute(attr); const off = read(); root.setAttribute(attr, saved);
      tested++; if (on !== off) applied++;
    }
    out.push({ key: r.key, file: r.file, tested, applied, why, media: r.media });
  }
  return out;
}, rules);
await ctx.close();

let pass = 0, fail = 0, skip = 0;
for (const r of results) {
  const status = r.tested === 0 ? 'SKIP' : r.applied > 0 ? 'PASS' : 'FAIL';
  if (status === 'PASS') pass++; else if (status === 'FAIL') fail++; else skip++;
  if (status !== 'PASS') console.log(`${status}  ${r.key.padEnd(34)} ${r.tested ? r.applied + '/' + r.tested + ' selectors applied' : r.why}${r.media ? '  (media: ' + r.media + ')' : ''}  [${r.file.split('/').pop()}]`);
}
console.log(`\nCSS rules: ${pass} applied, ${fail} did not apply, ${skip} not checkable (of ${results.length})`);
const covered = new Set(results.filter((r) => r.applied).map((r) => r.key));
console.log('settings with at least one rule verified:', covered.size, '/', new Set(results.map((r) => r.key)).size);
