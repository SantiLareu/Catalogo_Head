// head-2027-pop-refinement T2 (S5, S6): transiciones de la navegación por
// categorías y del menú hamburguesa. La llegada sigue siendo instantánea (sin
// recorrer la página, sin scroll suave y con el mismo hash e historial); el
// destino marca la llegada con un acento breve de transform/opacity en su
// encabezado. El menú entra y sale con transform del panel y opacidad del
// fondo; al cerrar libera de inmediato el bloqueo de scroll, el foco y el
// puntero, y se desmonta al terminar la transición o por un plazo de respaldo.
// Contrato en el código fuente: no hay DOM en estas pruebas; el comportamiento
// real se verifica en Chromium (odd/tasks/head-2027-pop-refinement.md, L3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relativePath) => readFile(path.join(repoRoot, relativePath), 'utf8');

const [header, menu, link, headerCss, variablesCss] = await Promise.all([
  read('src/components/layout/Header.jsx'),
  read('src/components/categories/CategoryMenu.jsx'),
  read('src/components/categories/CategoryLink.jsx'),
  read('src/styles/header.css'),
  read('src/styles/variables.css')
]);

const token = (name) => {
  const match = variablesCss.match(new RegExp(`--${name}:\\s*([^;]+);`));
  assert.ok(match, `falta el token --${name}`);
  return match[1].trim();
};
const ms = (value) => Number.parseFloat(value);
const compact = (value) => value.replace(/\s+/g, '');

// Cuerpo de la primera regla `selector{…}` de header.css.
function rule(selector) {
  const start = headerCss.indexOf(`${selector}{`);
  assert.notEqual(start, -1, `falta la regla ${selector}`);
  return headerCss.slice(start + selector.length + 1, headerCss.indexOf('}', start));
}

// Bloque `@at{…}` con llaves balanceadas.
function block(opener, from = 0) {
  const start = headerCss.indexOf(opener, from);
  if (start === -1) return null;
  let depth = 0;
  for (let index = headerCss.indexOf('{', start); index < headerCss.length; index += 1) {
    if (headerCss[index] === '{') depth += 1;
    if (headerCss[index] === '}') depth -= 1;
    if (depth === 0) return headerCss.slice(start, index + 1);
  }
  return null;
}

test('Header: el menú tiene tres estados y cada transición es idempotente', () => {
  assert.match(header, /const \[categoryMenu, setCategoryMenu\] = useState\('closed'\)/);
  assert.match(
    header,
    /setCategoryMenu\(\(state\) => \(state === 'open' \? 'closing' : 'open'\)\)/,
    'la hamburguesa abre, y también reabre durante la salida'
  );
  assert.match(
    header,
    /setCategoryMenu\(\(state\) => \(state === 'open' \? 'closing' : state\)\)/,
    'cerrar sólo actúa sobre un menú abierto (Escape o clic repetidos no hacen nada)'
  );
  assert.match(
    header,
    /setCategoryMenu\(\(state\) => \(state === 'closing' \? 'closed' : state\)\)/,
    'el fin de la salida no desmonta un menú reabierto'
  );
  assert.match(header, /aria-expanded=\{categoryMenu === 'open'\}/);
  assert.match(header, /\{categoryMenu !== 'closed' \? \(\s*<CategoryMenu/);
  const element = header.slice(header.indexOf('<CategoryMenu'), header.indexOf('/>', header.indexOf('<CategoryMenu')));
  for (const prop of [/open=\{categoryMenu === 'open'\}/, /onClose=\{closeCategoryMenu\}/, /onExited=\{removeCategoryMenu\}/, /openerRef=\{categoryMenuButtonRef\}/]) {
    assert.match(element, prop);
  }
  assert.match(header, /const closeCategoryMenu = useCallback\(/, 'callbacks estables: los efectos del menú no se reinician en cada render del header');
  assert.match(header, /const removeCategoryMenu = useCallback\(/);
  assert.doesNotMatch(header, /categoryMenuOpen/);
});

test('CategoryMenu: al cerrar libera bloqueo, trampa de foco, foco y puntero en el acto', () => {
  assert.match(menu, /useBodyScrollLock\(open, \{ inertRoot: false \}\)/, 'el scroll se libera antes de navegar: sin rebote');
  assert.match(menu, /useFocusTrap\(menuRef, open, close\)/);
  assert.match(menu, /inert=\{!open\}/, 'el menú que sale no recibe foco ni puntero');
  assert.match(menu, /className=\{open \? 'category-menu' : 'category-menu category-menu--closing'\}/);
  assert.match(menu, /role="dialog"/);
  assert.match(menu, /aria-modal="true"/);
});

test('CategoryMenu: el foco va al botón de cierre al abrir y vuelve a la hamburguesa con Escape, el botón de cierre o el fondo', () => {
  const effect = menu.slice(menu.indexOf('useEffect(() => {\n    if (!open) return undefined;'));
  assert.match(effect, /^useEffect\(\(\) => \{\n {4}if \(!open\) return undefined;\n {4}returnFocusRef\.current = true;\n {4}closeRef\.current\?\.focus\(\{ preventScroll: true \}\);/);
  assert.match(effect, /return \(\) => \{\n {6}if \(returnFocusRef\.current\) openerRef\.current\?\.focus\(\{ preventScroll: true \}\);\n {4}\};\n {2}\}, \[open, openerRef\]\);/);
  assert.match(menu, /className="category-menu-overlay"[\s\S]*?onClick=\{close\}/);
  assert.match(menu, /className="menu-toggle menu-toggle--close"[\s\S]*?onClick=\{close\}/);
});

test('CategoryMenu: elegir una categoría existente deja el foco final al destino, no a la hamburguesa', () => {
  assert.match(
    menu,
    /const navigate = useCallback\(\s*\(category\) => \{\s*if \(document\.getElementById\(category\.target\)\) returnFocusRef\.current = false;\s*onClose\(\);\s*\},\s*\[onClose\]\s*\);/,
    'sin destino en la página, el foco vuelve a la hamburguesa como antes'
  );
  assert.match(menu, /onNavigate=\{navigate\}/);
  assert.match(menu, /<a className="category-menu-contact" href="#contacto" onClick=\{close\}>/, 'Contacto conserva su ancla nativa y el foco de retorno');
});

test('CategoryMenu: se desmonta con el fin real de la salida del panel, con respaldo y sin esperas con movimiento reducido', () => {
  const effect = menu.slice(menu.indexOf('useEffect(() => {\n    if (open) return undefined;'));
  assert.ok(effect.length > 0, 'falta el efecto de salida');
  const body = effect.slice(0, effect.indexOf('}, [open, onExited]);'));
  assert.ok(body.length > 0, 'el efecto de salida depende sólo de open y onExited');
  assert.match(body, /if \(!panel \|\| prefersReducedMotion\(\)\) \{\s*onExited\(\);\s*return undefined;\s*\}/, 'movimiento reducido: sin retención');
  assert.match(body, /event\.target === panel && event\.propertyName === 'transform'/, 'ignora las transiciones de los hijos del panel');
  assert.match(body, /panel\.addEventListener\('transitionend', handleEnd\)/);
  assert.match(body, /window\.setTimeout\(onExited, MENU_EXIT_FALLBACK_MS\)/);
  assert.match(body, /window\.clearTimeout\(fallback\);/, 'reabrir o desmontar cancela el respaldo');
  assert.match(body, /panel\.removeEventListener\('transitionend', handleEnd\);/);
  assert.match(menu, /ref=\{panelRef\}/);
  const fallback = Number(menu.match(/const MENU_EXIT_FALLBACK_MS = (\d+);/)?.[1]);
  const exit = ms(token('motion-duration-fast'));
  assert.ok(fallback > exit && fallback <= exit + 200, `respaldo ${fallback} ms: apenas mayor que la salida de ${exit} ms`);
  assert.match(menu, /window\.matchMedia\?\.\('\(prefers-reduced-motion: reduce\)'\)\.matches === true/);
});

test('CSS: el panel entra y sale con transform y el fondo con opacidad, usando los tokens de movimiento', () => {
  assert.doesNotMatch(headerCss, /category-menu-in/, 'la animación de entrada sin salida se reemplaza');
  const panel = rule('.category-menu-panel');
  const overlay = rule('.category-menu-overlay');
  assert.match(panel, /transition:transform var\(--motion-duration-normal\) var\(--motion-ease-enter\)/);
  assert.match(overlay, /transition:opacity var\(--motion-duration-normal\) var\(--motion-ease-standard\)/);
  assert.doesNotMatch(panel + overlay, /animation|will-change/);

  const starting = block('@starting-style');
  assert.ok(starting, 'la entrada parte de @starting-style');
  assert.match(starting, /\.category-menu-overlay\{opacity:0\}/);
  assert.match(starting, /\.category-menu-panel\{transform:translateX\(calc\(100% \+ 56px\)\)\}/);

  assert.match(rule('.category-menu--closing'), /^pointer-events:none$/);
  const closingOverlay = rule('.category-menu--closing .category-menu-overlay');
  const closingPanel = rule('.category-menu--closing .category-menu-panel');
  assert.match(closingOverlay, /opacity:0/);
  assert.match(closingPanel, /transform:translateX\(calc\(100% \+ 56px\)\)/);
  for (const exit of [closingOverlay, closingPanel]) {
    assert.match(exit, /transition-duration:var\(--motion-duration-fast\)/);
    assert.match(exit, /transition-timing-function:var\(--motion-ease-exit\)/);
  }
  const animated = [panel, overlay, starting, closingOverlay, closingPanel].join('\n');
  assert.doesNotMatch(animated.replace(/overflow-[xy]:\w+;?/g, ''), /transition:[^;]*(width|height|left|right|top|margin|padding)/, 'nada de propiedades de layout');
});

test('CSS: con movimiento reducido el menú aparece y desaparece sin transición', () => {
  const reduced = [];
  let from = 0;
  for (;;) {
    const found = block('@media(prefers-reduced-motion:reduce)', from);
    if (!found) break;
    reduced.push(found);
    from = headerCss.indexOf(found, from) + found.length;
  }
  assert.ok(
    reduced.some((media) => /\.category-menu-overlay,\s*\.category-menu-panel\{transition:none\}/.test(media)),
    'falta transition:none para el panel y el fondo'
  );
});

test('CategoryLink: la llegada sigue instantánea y el encabezado del destino recibe un acento breve sólo de transform/opacity', () => {
  assert.doesNotMatch(link, /smooth|scrollIntoView|scrollTo\(|scroll-behavior/, 'el recorrido no se anima');
  assert.equal((link.match(/scrollToHashTarget\(/g) || []).length, 2, 'un único salto por camino (página o menú)');
  assert.doesNotMatch(link, /scrollToHashTarget\([^)]*,\s*false/, 'cada activación registra el hash como antes');

  const keyframes = link.match(/const ARRIVAL_KEYFRAMES = (\[[\s\S]*?\]);/)?.[1];
  assert.ok(keyframes, 'faltan los keyframes de llegada');
  const properties = new Set([...keyframes.matchAll(/(\w+):/g)].map((match) => match[1]));
  assert.deepEqual([...properties].sort(), ['opacity', 'transform']);

  const timing = link.match(/const ARRIVAL_TIMING = \{([^}]*)\};/)?.[1];
  assert.ok(timing, 'falta la temporización de llegada');
  const duration = Number(timing.match(/duration: (\d+)/)?.[1]);
  assert.equal(duration, ms(token('motion-duration-normal')));
  assert.ok(duration >= 160 && duration <= 220);
  assert.equal(compact(timing.match(/easing: '([^']+)'/)?.[1] ?? ''), compact(token('motion-ease-enter')));

  assert.match(
    link,
    /querySelector\(\s*':scope > \.category-editorial-cover \.category-editorial-cover-copy, :scope > \.heading'\s*\)/,
    'sólo el encabezado (portada o rótulo), nunca la lista de productos'
  );
  assert.doesNotMatch(link, /\.list|\.product\b/);
});

test('CategoryLink: el acento se reinicia en llegadas repetidas, respeta el movimiento reducido y no deja temporizadores', () => {
  assert.match(link, /if \(prefersReducedMotion\(\)\) return;/);
  assert.match(link, /window\.matchMedia\?\.\('\(prefers-reduced-motion: reduce\)'\)\.matches === true/);
  assert.match(link, /animation\.id === ARRIVAL_ANIMATION_ID\) animation\.cancel\(\)/, 'misma categoría dos veces: reinicia, no apila');
  assert.match(link, /heading\.animate\(ARRIVAL_KEYFRAMES, \{ \.\.\.ARRIVAL_TIMING, id: ARRIVAL_ANIMATION_ID \}\)/);
  assert.doesNotMatch(link, /setTimeout|setInterval|classList|addEventListener/);
});

test('CategoryLink: desde el menú navega en el cuadro siguiente al cierre y enfoca el destino; desde la página no mueve el foco', () => {
  const handler = link.slice(link.indexOf('const handleClick = () => {'), link.indexOf('return (', link.indexOf('const handleClick')));
  assert.match(
    handler,
    /if \(onNavigate\) \{\s*onNavigate\(category\);\s*window\.requestAnimationFrame\(\(\) => \{\s*if \(scrollToHashTarget\(`#\$\{category\.target\}`\)\) \{\s*markCategoryArrival\(category\.target, \{ focus: true \}\);\s*\}\s*\}\);\s*\} else if \(scrollToHashTarget\(`#\$\{category\.target\}`\)\) \{\s*markCategoryArrival\(category\.target\);\s*\}/
  );
  assert.match(link, /section\.focus\(\{ preventScroll: true \}\)/);
  assert.equal((link.match(/\.focus\(/g) || []).length, 1, 'ningún otro movimiento de foco');
});
