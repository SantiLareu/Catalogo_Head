// head-2027-performance-flow-integration T2 (S2, S4, S5, S7, S8): Performance Flow
// oscuro sólo detrás de las fichas. Una capa decorativa `aria-hidden` dentro de
// `#catalog-sections` (no toda la página), con un escenario sticky recortado con
// `overflow: clip`; las estelas e impactos son los del artboard aprobado
// (design/head-2027-motion-background/lab/artboard-source/flow/) y se animan con
// Motion for React (WAAPI, transform/opacity, sin trabajo por frame). El chunk se
// pide recién cerca del catálogo; sin él, con contraste alto o si falla, queda el
// fondo estático de product.css. Movimiento reducido: pose estática oscura.
// Contrato en el código fuente y en los datos de pistas; el comportamiento real
// se mide en Chromium (odd/tasks/head-2027-performance-flow-integration.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relativePath) => readFile(path.join(repoRoot, relativePath), 'utf8');
const loadTracks = () => import(pathToFileURL(path.join(repoRoot, 'src/components/catalog/performanceFlowTracks.js')).href);

// Cuerpo de la primera regla `selector{…}` (CSS compacto de una línea por regla).
function rule(css, selector) {
  const start = css.indexOf(`${selector}{`);
  assert.notEqual(start, -1, `falta la regla ${selector}`);
  return css.slice(start + selector.length + 1, css.indexOf('}', start));
}
function block(css, prelude) {
  const start = css.indexOf(prelude);
  assert.notEqual(start, -1, `falta el bloque ${prelude}`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`bloque sin cerrar: ${prelude}`);
}

// WCAG 2.x: luminancia relativa y relación de contraste de dos colores #rrggbb.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('Flow: las 14 pistas del artboard aprobado, con su duración, barrido, fase, opacidad y pivote', async () => {
  const { FLOW_TRACKS } = await loadTracks();
  const summary = FLOW_TRACKS.map((t) => t.track === 'swoosh'
    ? [t.side, t.className, t.dur, t.sweep, t.ph, t.a, t.left, t.top, t.height, t.origin]
    : [t.side, t.className, t.ph, t.top]);
  assert.deepEqual(summary, [
    ['l', 'f-swoosh', 5.6, 36.9, 0.1, 1, 20, 'calc(50% - 170px)', 340, '-880px 170px'],
    ['l', 'f-swoosh f-echo f-desk', 5.6, 36.9, 0.6, 0.6, 20, 'calc(50% - 170px)', 340, '-880px 170px'],
    ['l', 'f-swoosh f-accent', 7.4, 24.5, 0.55, 0.95, 2, 'calc(34% - 210px)', 420, '-1280px 210px'],
    ['l', 'f-swoosh f-desk', 4.6, 50.5, 0.8, 0.75, 30, 'calc(72% - 130px)', 260, '-680px 130px'],
    ['l', 'f-swoosh f-desk f-echo', 4.6, 50.5, 0.3, 0.45, 30, 'calc(72% - 130px)', 260, '-680px 130px'],
    ['l', 'f-ring', 0.2, 'calc(28% - 110px)'],
    ['l', 'f-ring f-desk', 0.65, 'calc(80% - 110px)'],
    ['r', 'f-swoosh f-accent', 6.2, 32.7, 0.35, 1, 14, 'calc(42% - 180px)', 360, '-980px 180px'],
    ['r', 'f-swoosh f-accent f-echo f-desk', 6.2, 32.7, 0.85, 0.6, 14, 'calc(42% - 180px)', 360, '-980px 180px'],
    ['r', 'f-swoosh', 4.9, 45.3, 0.05, 0.9, 26, 'calc(68% - 140px)', 280, '-740px 140px'],
    ['r', 'f-swoosh f-desk', 8.1, 22.7, 0.7, 0.75, -2, 'calc(22% - 220px)', 440, '-1380px 220px'],
    ['r', 'f-swoosh f-desk f-echo', 8.1, 22.7, 0.2, 0.45, -2, 'calc(22% - 220px)', 440, '-1380px 220px'],
    ['r', 'f-ring', 0.45, 'calc(60% - 110px)'],
    ['r', 'f-ring f-desk', 0.9, 'calc(14% - 110px)']
  ]);
  for (const t of FLOW_TRACKS.filter((x) => x.track === 'swoosh')) {
    assert.match(t.path, /^M[\d. L-]+Z$/, 'medialuna afinada del artboard, en SVG');
    assert.equal(t.width, 40);
  }
  // Mobile (≤ 768 px) oculta f-desk y f-echo, como el lab: 6 pistas.
  assert.equal(FLOW_TRACKS.filter((t) => !/\bf-(desk|echo)\b/.test(t.className)).length, 6);
});

test('Flow: keyframes y opciones del artboard, sólo transform/opacity y bucles nativos', async () => {
  const { FLOW_TRACKS, flowKeyframes, flowTrackOptions } = await loadTracks();
  const swoosh = FLOW_TRACKS[0];
  assert.deepEqual(flowKeyframes(swoosh), {
    transform: [`rotate(${36.9}deg)`, `rotate(${36.9 * 0.56}deg)`, `rotate(${-36.9 * 0.56}deg)`, `rotate(${-36.9}deg)`],
    opacity: [0, 1, 1, 0]
  });
  assert.deepEqual(flowTrackOptions(swoosh), { duration: 5.6, ease: 'linear', times: [0, 0.22, 0.78, 1], repeat: Infinity });
  const ring = FLOW_TRACKS.find((t) => t.track === 'ring');
  assert.deepEqual(flowKeyframes(ring), { transform: ['scale(0.3)', 'scale(1.2)', 'scale(1.2)'], opacity: [0.85, 0, 0] });
  assert.deepEqual(flowTrackOptions(ring), { duration: 5.4, ease: ['easeOut', 'linear'], times: [0, 0.6, 1], repeat: Infinity });
  assert.notEqual(flowKeyframes(ring), flowKeyframes(ring), 'cada animación recibe su propio objeto');
  for (const t of FLOW_TRACKS) {
    const options = flowTrackOptions(t);
    assert.equal(options.repeatType, undefined, 'mirror sacaría la pista de WAAPI');
    assert.deepEqual(Object.keys(flowKeyframes(t)).sort(), ['opacity', 'transform']);
  }
});

test('Flow: bandas esculpidas, trazos y trayectorias del artboard', async () => {
  const { FLOW_BANDS, FLOW_TRACES, FLOW_SIDE_PATHS } = await loadTracks();
  assert.deepEqual(FLOW_BANDS.map((b) => b.className), ['f-band f-band--shade', 'f-band', 'f-band f-band--shade f-band--thin', 'f-band f-band--thin']);
  for (const b of FLOW_BANDS) assert.match(b.d, /^M-40 \d+C.+Z$/);
  assert.equal(FLOW_TRACES.length, 2);
  assert.deepEqual(FLOW_SIDE_PATHS, {
    l: [{ className: 'f-path', cx: -860, cy: '50%', r: 900 }, { className: 'f-path f-accent', cx: -1278, cy: '34%', r: 1300 }, { className: 'f-path f-desk', cx: -650, cy: '72%', r: 700 }],
    r: [{ className: 'f-path f-accent', cx: -966, cy: '42%', r: 1000 }, { className: 'f-path', cx: -714, cy: '68%', r: 760 }, { className: 'f-path f-desk', cx: -1382, cy: '22%', r: 1400 }]
  });
});

test('CatalogSections: una sola capa de fondo como primer hijo de #catalog-sections, antes de las secciones', async () => {
  const source = await read('src/components/catalog/CatalogSections.jsx');
  assert.match(source, /import PerformanceFlowBackground from '\.\/PerformanceFlowBackground\.jsx';/);
  assert.match(source, /<div id="catalog-sections">\s*<PerformanceFlowBackground sectionKey=\{sectionKey\} \/>\s*\{sections\.map\(/);
  assert.equal((source.match(/<PerformanceFlowBackground/g) || []).length, 1);
  assert.match(source, /const sectionKey = sections\.map\(\(\{ category \}\) => category\.id\)\.join\(' '\);/);
  assert.doesNotMatch(source, /motion|PerformanceFlowMotion/, 'el motor llega sólo por import diferido');
});

test('CatalogSections conserva las secciones del catálogo con sus props (PRESERVE)', async () => {
  const source = await read('src/components/catalog/CatalogSections.jsx');
  assert.match(source, /buildCatalogSections\(categories, products\)/);
  const section = source.slice(source.indexOf('<CatalogSection'), source.indexOf('/>', source.indexOf('<CatalogSection')));
  for (const prop of [/category=\{category\}/, /categories=\{categories\}/, /editorialCover=\{getCategoryEditorialCover\(category\.id\)\}/, /key=\{category\.id\}/, /products=\{sectionProducts\}/]) {
    assert.match(section, prop);
  }
});

test('PerformanceFlowBackground: capa aria-hidden, chunk diferido cerca del catálogo y fallback estático', async () => {
  const source = await read('src/components/catalog/PerformanceFlowBackground.jsx');
  assert.match(source, /import '\.\.\/\.\.\/styles\/performance-flow\.css';/);
  assert.doesNotMatch(source, /from 'motion|from "motion|framer-motion|import PerformanceFlowMotion/, 'sin import estático del motor');
  assert.equal((source.match(/import\('\.\/PerformanceFlowMotion\.jsx'\)/g) || []).length, 1);
  assert.match(source, /'IntersectionObserver' in window/);
  assert.match(source, /typeof Element\.prototype\.animate === 'function'/);
  assert.match(source, /rootMargin: '0px 0px 50% 0px'/, 'medio viewport antes de entrar: la portada no lo pide');
  assert.match(source, /\(prefers-reduced-motion: reduce\)/);
  assert.match(source, /\(prefers-contrast: more\), \(forced-colors: active\)/);
  assert.match(source, /useSyncExternalStore/, 'sigue los cambios de preferencia en vivo');
  const layer = source.slice(source.indexOf('<div className="performance-flow"'), source.indexOf('>', source.indexOf('<div className="performance-flow"')));
  assert.match(layer, /aria-hidden="true"/);
  assert.match(layer, /data-flow=\{active \? 'dark' : undefined\}/, 'el tratamiento oscuro sólo con la capa montada');
  assert.match(source, /const allowed = supported && !contrastMore && !failed;/);
  assert.match(source, /\(\) => \{\s*if \(!cancelled\) setFailed\(true\);\s*\}/, 'si el chunk falla queda el fondo estático');
  assert.match(source, /<Flow paused=\{paused\} reduced=\{reduced\} sectionKey=\{sectionKey\} \/>/);
});

test('PerformanceFlowBackground: pausa real sólo del fondo, con nombre que dice lo que hace', async () => {
  const source = await read('src/components/catalog/PerformanceFlowBackground.jsx');
  const controls = source.slice(source.indexOf('<div className="performance-flow-controls"'), source.indexOf('</div>', source.indexOf('<div className="performance-flow-controls"')));
  for (const attribute of [/type="button"/, /className="performance-flow-toggle"/, /disabled=\{!canPause\}/, /onClick=\{\(\) => setPaused\(\(value\) => !value\)\}/, /\{label\}/]) {
    assert.match(controls, attribute);
  }
  assert.match(source, /const canPause = allowed && !reduced;/);
  assert.match(source, /'Animación del fondo desactivada'/);
  assert.match(source, /'Reanudar animación del fondo'/);
  assert.match(source, /'Pausar animación del fondo'/);
  assert.doesNotMatch(controls, /aria-pressed/, 'el nombre cambia con el estado');
});

test('PerformanceFlowMotion: Motion for React (useAnimate) con WAAPI; nada corre por frame ni re-renderiza', async () => {
  const source = await read('src/components/catalog/PerformanceFlowMotion.jsx');
  assert.match(source, /import \{ useAnimate \} from 'motion\/react';/);
  assert.doesNotMatch(source, /framer-motion|requestAnimationFrame|onUpdate|repeatType|useState|setInterval|setTimeout|dangerouslySetInnerHTML/);
  assert.match(source, /from '\.\/performanceFlowTracks\.js'/);
  assert.match(source, /animate\(node, flowKeyframes\(track\), options\)/);
  assert.match(source, /control\.time = track\.ph \* options\.duration;/, 'arranca en la fase de la pose estática');
  assert.match(source, /control\.cancel\(\)/, 'cancelar no deja estilos en línea');
  assert.match(source, /live \? control\.play\(\) : control\.pause\(\)/);
  assert.match(source, /const live = !state\.reduced && !state\.paused && state\.inView && !document\.hidden;/);
  assert.match(source, /if \(state\.reduced\) stopTracks\(\);/, 'movimiento reducido: pose estática');
  assert.match(source, /document\.addEventListener\('visibilitychange', sync\)/);
  assert.match(source, /document\.removeEventListener\('visibilitychange', sync\)/);
  assert.match(source, /if \(!node\.getClientRects\(\)\.length\) continue;/, 'pistas ocultas por breakpoint: sin animación');
  assert.match(source, /rootMargin: '-50% 0px -50% 0px'/, 'acento de colección por la sección del centro');
  assert.match(source, /\}, \[scope, sectionKey\]\);/, 'se rehace si cambian las secciones del catálogo');
  assert.match(source, /aria-hidden|data-track="swoosh"/);
});

test('performance-flow.css: escenario aislado detrás de las fichas, recortado con clip y sin eventos', async () => {
  const css = await read('src/styles/performance-flow.css');
  assert.match(rule(css, '#catalog-sections'), /^position:relative;isolation:isolate$/);
  const layer = rule(css, '.performance-flow');
  for (const declaration of ['position:absolute', 'inset:0', 'z-index:-1', 'overflow:clip', 'pointer-events:none']) {
    assert.ok(layer.split(';').includes(declaration), `.performance-flow: ${declaration}`);
  }
  assert.doesNotMatch(css, /\.performance-flow\{[^}]*overflow:hidden/, 'hidden rompería el sticky');
  const stage = rule(css, '.performance-flow-stage');
  for (const declaration of ['position:sticky', 'top:0', 'height:100vh']) assert.ok(stage.split(';').includes(declaration), `.performance-flow-stage: ${declaration}`);
  assert.match(stage, /background:radial-gradient\(80% 60% at 100% 0,rgba\(255,255,255,\.06\),rgba\(255,255,255,0\)\),linear-gradient\(#0b0b0b,#111 55%,#0b0b0b\)/, 'tono oscuro aprobado');
  assert.doesNotMatch(css, /data-tone="light"|#ececec,#f3f3f3/, 'un solo Flow: el oscuro');
  assert.doesNotMatch(css, /(^|[\s,}>~+])\.(product|list|mainimg|panel|gallery|thumbs?|price|sizes?|qty|empty)\b/m, 'las fichas no cambian');
  assert.doesNotMatch(css, /will-change|!important/);
});

test('performance-flow.css: el tratamiento oscuro de las secciones sólo con la capa activa; si no, el fondo estático', async () => {
  const [css, product, responsive] = await Promise.all([read('src/styles/performance-flow.css'), read('src/styles/product.css'), read('src/styles/responsive.css')]);
  const gated = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]*\.catalog-section[^{}]*\{/g) || [];
  assert.ok(gated.length >= 2);
  for (const selector of gated) assert.match(selector.trim(), /^\.performance-flow\[data-flow="dark"\] ~ \.catalog-section/, `sin la capa activa no aplica: ${selector}`);
  assert.match(css, /\.performance-flow\[data-flow="dark"\] ~ \.catalog-section\{background:none\}/);
  const plate = rule(css, '.performance-flow[data-flow="dark"] ~ .catalog-section > .heading');
  // Placa del lab, a todo el ancho de la cabecera: con el h2 en 900, «Presurizadores»
  // pasaba 220 px el tope de 880 px y quedaba #111 sobre el oscuro.
  assert.equal(plate, 'background:linear-gradient(135deg,transparent 22px,#ececec 22px,#ececec calc(100% - 22px),transparent calc(100% - 22px)) 2vw 0/calc(100% - 4vw) 100% no-repeat');
  // PRESERVE: el fondo estático de T12 sigue igual y sin fondo con contraste alto.
  assert.match(product, /\.catalog-section\{\n  background:\n    linear-gradient\(rgba\(255,255,255,\.85\),rgba\(255,255,255,\.85\)\) left calc\(2vw - 1px\) top 0 \/ 2px 100% no-repeat,/);
  assert.match(responsive, /@media\(prefers-contrast:more\)\{\n  \.catalog-section\{background:none\}\n\}/);
  assert.match(block(css, '@media (prefers-contrast:more),(forced-colors:active)'), /\.performance-flow\{display:none\}/);
});

test('performance-flow.css: mobile con menos pistas, movimiento reducido sin transiciones y acento de colección', async () => {
  const css = await read('src/styles/performance-flow.css');
  const compact = block(css, '@media (max-width:768px)');
  assert.match(compact, /\.performance-flow-stage \.f-desk,\.performance-flow-stage \.f-band--thin,\.performance-flow-stage \.f-echo\{display:none\}/);
  assert.match(compact, /\.performance-flow-stage \.f-swoosh\{margin-left:-28px\}/);
  assert.match(compact, /\.performance-flow-stage \.f-ring\{left:-104px\}/);
  assert.match(block(css, '@media (prefers-reduced-motion:reduce)'), /\.performance-flow-stage \.f-ribbons\{transition:none\}/);
  assert.match(css, /\.performance-flow-stage \[data-track="swoosh"\]\{transform:rotate\(calc\(\(\.5 - var\(--ph\)\) \* 40deg\)\);opacity:var\(--a\)\}/, 'pose estática');
  assert.match(css, /\.performance-flow-stage\[data-active-category="calzado-2026-2027"\] \.f-side--l \.f-accent path\{fill:url\(#f-grad-swoosh-red\)\}/);
  assert.match(css, /\.performance-flow-stage\[data-active-category="paletas-padel"\] \.f-ribbons\{transform:scaleY\(-1\)\}/);
  assert.match(css, /\.performance-flow-stage\[data-active-category="paletas-padel-preventa-2026"\] \.f-ribbons\{transform:scaleX\(-1\)\}/);
  assert.match(css, /\.performance-flow-stage\[data-cat-instant\] \*\{transition:none\}/);
});

test('performance-flow.css: contraste AA en las superficies nuevas (placa de cabecera y control)', async () => {
  const css = await read('src/styles/performance-flow.css');
  assert.ok(contrast('#111111', '#ececec') >= 4.5, 'h2 sobre la placa');
  const subtitle = rule(css, '.performance-flow[data-flow="dark"] ~ .catalog-section > .heading p:last-child:not(.ey)');
  const subtitleColor = subtitle.match(/^color:(#[0-9a-f]{6})$/)[1];
  assert.ok(contrast(subtitleColor, '#ececec') >= 4.5, `bajada ${subtitleColor} sobre la placa`);
  const bar = rule(css, '.performance-flow-controls');
  assert.match(bar, /background:var\(--b\)/);
  const toggle = rule(css, '.performance-flow-toggle');
  assert.match(toggle, /min-height:44px/);
  assert.match(toggle, /background:var\(--b\)/);
  assert.match(toggle, /color:var\(--w\)/);
  assert.match(toggle, /scroll-margin-top:max\(88px,calc\(var\(--header-height, 72px\) \+ 16px\)\)/, 'el header sticky no lo tapa al recibir foco');
  assert.ok(contrast('#ffffff', '#0b0b0b') >= 4.5, 'texto del control');
  assert.match(rule(css, '.performance-flow-toggle:disabled'), /color:var\(--l\)/);
  assert.ok(contrast('#d8d8d8', '#0b0b0b') >= 4.5, 'texto deshabilitado (--l)');
  assert.match(rule(css, '.performance-flow-toggle:focus-visible'), /outline:2px solid var\(--a\)/);
  assert.ok(contrast('#ff3028', '#0b0b0b') >= 3, 'foco visible');
});

// R3-002 / R4-002: montaje real con React DOM sobre un DOM mínimo de prueba. El
// componente se transpila en memoria (Vite/Oxc) a un directorio temporal; el
// import() del motor se sustituye por un contador para observar si se pide Motion.
const flowHarness = (async () => {
  const { transformWithOxc } = await import(pathToFileURL(path.join(repoRoot, 'node_modules/vite/dist/node/index.js')).href);
  const { createRequire } = await import('node:module');
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const os = await import('node:os');
  const require = createRequire(path.join(repoRoot, 'package.json'));
  const source = await read('src/components/catalog/PerformanceFlowBackground.jsx');
  const { code } = await transformWithOxc(source, 'PerformanceFlowBackground.jsx', { jsx: { runtime: 'automatic' } });
  const dynamicImports = code.match(/import\("\.\/PerformanceFlowMotion\.jsx"\)/g) || [];
  assert.equal(dynamicImports.length, 1, 'un solo import() del motor');
  const runnable = code
    .replace(/import "\.\.\/\.\.\/styles\/performance-flow\.css";/, '')
    .replace(/from "react\/jsx-runtime"/, `from ${JSON.stringify(pathToFileURL(require.resolve('react/jsx-runtime')).href)}`)
    .replace(/from "react"/, `from ${JSON.stringify(pathToFileURL(require.resolve('react')).href)}`)
    .replace(/import\("\.\/PerformanceFlowMotion\.jsx"\)/, 'globalThis.__flowImport("./PerformanceFlowMotion.jsx")');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'realstep-flow-mount-'));
  try {
    const file = path.join(dir, 'PerformanceFlowBackground.mjs');
    await writeFile(file, runnable);
    const component = (await import(pathToFileURL(file).href)).default;
    const React = await import('react');
    const { createRoot } = await import('react-dom/client');
    return { component, React, createRoot };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
})();

class FakeNode {
  constructor(nodeType, nodeName, ownerDocument) {
    Object.assign(this, { nodeType, nodeName, tagName: nodeName, ownerDocument, childNodes: [], parentNode: null, attributes: new Map(), style: {}, listeners: [], namespaceURI: 'http://www.w3.org/1999/xhtml' });
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes;
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  appendChild(child) { return this.insertBefore(child, null); }
  insertBefore(child, ref) {
    if (child.parentNode) child.parentNode.removeChild(child);
    const index = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
    this.childNodes.splice(index, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child) {
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
    return child;
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(type, listener) { this.listeners.push({ type, listener }); }
  removeEventListener(type, listener) { this.listeners = this.listeners.filter((entry) => entry.type !== type || entry.listener !== listener); }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((child) => child.textContent).join(''); }
  set textContent(text) {
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    if (text !== '') this.appendChild(this.ownerDocument.createTextNode(text));
  }
  find(predicate) {
    if (predicate(this)) return this;
    for (const child of this.childNodes) {
      const found = child.find(predicate);
      if (found) return found;
    }
    return null;
  }
}

function fakeDocument() {
  const document = new FakeNode(9, '#document', null);
  document.createElement = (tag) => new FakeNode(1, tag.toUpperCase(), document);
  document.createTextNode = (text) => Object.assign(new FakeNode(3, '#text', document), { nodeValue: String(text) });
  document.documentElement = document.appendChild(document.createElement('html'));
  document.body = document.documentElement.appendChild(document.createElement('body'));
  document.activeElement = document.body;
  document.defaultView = globalThis;
  return document;
}

// matchMedia vivo: `modern` con addEventListener, `legacy` sólo addListener (Safari < 14).
function fakeMatchMedia(api, initial) {
  const state = { ...initial };
  const lists = [];
  const matchMedia = (query) => {
    const kind = query.includes('reduced-motion') ? 'reduce' : 'contrast';
    const list = { media: query, kind, handlers: new Set(), get matches() { return Boolean(state[kind]); } };
    if (api === 'modern') {
      list.addEventListener = (type, handler) => { if (type === 'change') list.handlers.add(handler); };
      list.removeEventListener = (type, handler) => { if (type === 'change') list.handlers.delete(handler); };
    } else {
      list.addListener = (handler) => list.handlers.add(handler);
      list.removeListener = (handler) => list.handlers.delete(handler);
    }
    lists.push(list);
    return list;
  };
  const set = (kind, value) => {
    state[kind] = value;
    for (const list of lists.filter((entry) => entry.kind === kind)) for (const handler of [...list.handlers]) handler({ matches: value, media: list.media });
  };
  const subscribers = () => lists.reduce((total, list) => total + list.handlers.size, 0);
  return { matchMedia, set, subscribers };
}

async function mountFlow({ media = 'modern', reduce = false, contrast = false, observer = true, animate = true, importResult = 'ok' } = {}) {
  const { component, React, createRoot } = await flowHarness;
  const document = fakeDocument();
  const observers = [];
  const imports = [];
  const errors = [];
  const fakeMedia = media === 'none' ? null : fakeMatchMedia(media, { reduce, contrast });
  const FakeFlow = ({ paused, reduced, sectionKey }) => React.createElement('div', { 'data-fake-flow': '', 'data-paused': String(paused), 'data-reduced': String(reduced), 'data-section-key': sectionKey });
  Object.assign(globalThis, {
    window: globalThis,
    document,
    IS_REACT_ACT_ENVIRONMENT: true,
    HTMLIFrameElement: class HTMLIFrameElement {},
    Element: class Element {},
    __flowImport(specifier) {
      imports.push(specifier);
      return importResult === 'ok' ? Promise.resolve({ default: FakeFlow }) : Promise.reject(new Error('chunk caído'));
    }
  });
  if (animate) globalThis.Element.prototype.animate = () => {};
  if (fakeMedia) globalThis.matchMedia = fakeMedia.matchMedia;
  else delete globalThis.matchMedia;
  if (observer) {
    globalThis.IntersectionObserver = class IntersectionObserver {
      constructor(callback, options) { Object.assign(this, { callback, options, targets: [], disconnected: false }); observers.push(this); }
      observe(target) { this.targets.push(target); }
      disconnect() { this.disconnected = true; }
    };
  } else {
    delete globalThis.IntersectionObserver;
  }
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container, { onUncaughtError: (error) => errors.push(error), onRecoverableError: (error) => errors.push(error) });
  await React.act(async () => root.render(React.createElement(component, { sectionKey: 'calzado paletas' })));
  const layer = () => container.find((node) => node.getAttribute?.('class') === 'performance-flow');
  const button = () => container.find((node) => node.nodeName === 'BUTTON');
  return {
    errors,
    imports,
    observers,
    media: fakeMedia,
    layer,
    button,
    flow: () => container.find((node) => node.hasAttribute?.('data-fake-flow')),
    // Entrega una intersección a un observer (aunque ya esté desconectado: un
    // callback en cola puede llegar después de un cambio de preferencia).
    intersect: (io = observers.at(-1)) => React.act(async () => io.callback([{ isIntersecting: true, target: io.targets[0] }], io)),
    setPreference: (kind, value) => React.act(async () => fakeMedia.set(kind, value)),
    click: () => React.act(async () => {
      const target = button();
      const event = { type: 'click', target, bubbles: true, cancelable: true, timeStamp: 0, defaultPrevented: false, preventDefault() {}, stopPropagation() {} };
      for (const { type, listener } of [...container.listeners]) if (type === 'click') listener(event);
    }),
    unmount: () => React.act(async () => root.unmount())
  };
}

const flowState = (view) => ({
  layer: view.layer() ? { ariaHidden: view.layer().getAttribute('aria-hidden'), flow: view.layer().getAttribute('data-flow'), children: view.layer().childNodes.length } : null,
  button: view.button() ? { label: view.button().textContent, disabled: view.button().hasAttribute('disabled') } : null,
  imports: view.imports.length,
  errors: view.errors.map((error) => error.message)
});
const STATIC_DISABLED = {
  layer: { ariaHidden: 'true', flow: null, children: 0 },
  button: { label: 'Animación del fondo desactivada', disabled: true },
  imports: 0,
  errors: []
};

test('R3-002: monta sin matchMedia y queda el fondo estático, sin pedir Motion', async () => {
  const view = await mountFlow({ media: 'none' });
  assert.deepEqual(flowState(view), STATIC_DISABLED);
  assert.equal(view.observers.length, 0, 'sin soporte no observa');
  await view.unmount();
  assert.deepEqual(view.errors, []);
});

test('R3-002: monta con matchMedia sin addEventListener (addListener heredado) y sigue las preferencias en vivo', async () => {
  const view = await mountFlow({ media: 'legacy' });
  assert.deepEqual(view.errors.map((error) => error.message), []);
  assert.deepEqual(flowState(view).button, { label: 'Pausar animación del fondo', disabled: false });
  assert.ok(view.media.subscribers() >= 2, 'suscripto a movimiento reducido y contraste con addListener');
  await view.setPreference('reduce', true);
  assert.deepEqual(flowState(view).button, { label: 'Animación del fondo desactivada', disabled: true });
  await view.unmount();
  assert.equal(view.media.subscribers(), 0, 'removeListener al desmontar');
  assert.deepEqual(view.errors, []);
});

test('R4-002: con movimiento reducido no pide Motion aunque el catálogo entre en vista', async () => {
  const view = await mountFlow({ reduce: true });
  for (const io of view.observers) await view.intersect(io);
  assert.deepEqual(flowState(view), STATIC_DISABLED);
  await view.unmount();
});

test('R4-002: una intersección en cola tras activar movimiento reducido no pide Motion; al desactivarlo vuelve a observar', async () => {
  const view = await mountFlow();
  assert.equal(view.observers.length, 1);
  const [stale] = view.observers;
  await view.setPreference('reduce', true);
  assert.equal(stale.disconnected, true, 'el cambio de preferencia desconecta el observer');
  await view.intersect(stale);
  assert.deepEqual(flowState(view), STATIC_DISABLED);
  await view.setPreference('reduce', false);
  assert.equal(view.observers.length, 2, 'vuelve a observar sin movimiento reducido');
  await view.intersect();
  assert.deepEqual(view.imports, ['./PerformanceFlowMotion.jsx']);
  assert.equal(flowState(view).layer.flow, 'dark');
  await view.unmount();
});

test('PerformanceFlowBackground conserva Motion diferido, pausa y reanudación en plataformas con soporte (PRESERVE)', async () => {
  const view = await mountFlow();
  assert.deepEqual(flowState(view), { ...STATIC_DISABLED, button: { label: 'Pausar animación del fondo', disabled: false } });
  assert.deepEqual(view.observers[0].options, { rootMargin: '0px 0px 50% 0px' });
  assert.equal(view.observers[0].targets[0], view.layer());
  await view.intersect();
  assert.deepEqual(view.imports, ['./PerformanceFlowMotion.jsx']);
  assert.equal(view.observers[0].disconnected, true);
  assert.equal(view.layer().getAttribute('data-flow'), 'dark');
  assert.equal(view.flow().getAttribute('data-paused'), 'false');
  assert.equal(view.flow().getAttribute('data-section-key'), 'calzado paletas');
  await view.click();
  assert.deepEqual(flowState(view).button, { label: 'Reanudar animación del fondo', disabled: false });
  assert.equal(view.flow().getAttribute('data-paused'), 'true');
  await view.click();
  assert.deepEqual(flowState(view).button, { label: 'Pausar animación del fondo', disabled: false });
  assert.equal(view.flow().getAttribute('data-paused'), 'false');
  // Motion ya cargado: movimiento reducido pasa a la pose estática del motor, sin otra descarga.
  await view.setPreference('reduce', true);
  assert.equal(view.flow().getAttribute('data-reduced'), 'true');
  assert.deepEqual(flowState(view).button, { label: 'Animación del fondo desactivada', disabled: true });
  assert.equal(view.imports.length, 1);
  await view.unmount();
  assert.equal(view.media.subscribers(), 0);
  assert.deepEqual(view.errors, []);
});

test('PerformanceFlowBackground conserva el fondo estático con contraste alto, sin IntersectionObserver y si el chunk falla (PRESERVE)', async () => {
  const contrastMore = await mountFlow({ contrast: true });
  assert.deepEqual(flowState(contrastMore), STATIC_DISABLED);
  assert.equal(contrastMore.observers.length, 0);
  await contrastMore.unmount();
  const noObserver = await mountFlow({ observer: false });
  assert.deepEqual(flowState(noObserver), STATIC_DISABLED);
  await noObserver.unmount();
  const failing = await mountFlow({ importResult: 'fail' });
  await failing.intersect();
  assert.deepEqual(flowState(failing), { ...STATIC_DISABLED, imports: 1 });
  await failing.unmount();
});
