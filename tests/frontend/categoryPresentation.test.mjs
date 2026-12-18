// T8 (HEAD 2027 — B Evolution Performance): índice de categorías, portadas y
// header pulidos sin cambiar su lógica. Las miniaturas son recortes de la
// portada editorial de la propia categoría o la foto real de un producto de
// esa categoría; nunca imágenes ajenas ni originales de tamaño completo.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import test from 'node:test';
import { categoryEditorialCovers } from '../../src/config/categoryEditorialCovers.js';
import {
  categoryIndexImages,
  getCategoryIndexImage
} from '../../src/config/categoryIndexImages.js';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const thumbnailDir = path.join(repoRoot, 'assets/editorial/head-2027/category-thumbnails');
const read = (relativePath) => readFile(path.join(repoRoot, relativePath), 'utf8');
const catalog = JSON.parse(await read('generated/catalog.json'));
const derivatives = JSON.parse(await read('generated/product-image-derivatives.json'));

// Devuelve el contenido de cada bloque `@media(<query>){…}` con llaves balanceadas.
function mediaBlocks(css, query) {
  const blocks = [];
  const opener = `@media(${query}){`;
  let from = css.indexOf(opener);
  while (from !== -1) {
    let depth = 1;
    let index = from + opener.length;
    while (depth > 0 && index < css.length) {
      if (css[index] === '{') depth += 1;
      if (css[index] === '}') depth -= 1;
      index += 1;
    }
    blocks.push(css.slice(from + opener.length, index - 1));
    from = css.indexOf(opener, index);
  }
  return blocks.join('\n');
}

// Reglas `selector{…}` de primer nivel cuyo selector coincide exactamente.
function rulesFor(css, selector) {
  const rules = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let match;
  while ((match = pattern.exec(source))) {
    const selectors = match[1].split(',').map((part) => part.trim());
    if (selectors.includes(selector)) rules.push(match[2]);
  }
  return rules.join(';');
}

function thumbnailFile(url) {
  const fileUrl = new URL(url);
  fileUrl.search = '';
  return fileURLToPath(fileUrl);
}

test('las miniaturas del índice cubren sólo categorías principales reales del catálogo', () => {
  assert.deepEqual(Object.keys(categoryIndexImages).sort(), [
    'accesorios',
    'bolsos-mochilas',
    'calzado',
    'indumentaria',
    'paletas-padel',
    'pelotas',
    'pelotas-squash',
    'pop',
    'raquetas-squash',
    'raquetas-tenis',
    'ski'
  ]);
  const topLevel = new Map(catalog.categories.map((category) => [category.id, category]));
  for (const id of Object.keys(categoryIndexImages)) {
    assert.ok(topLevel.has(id), `${id} no es una categoría principal del catálogo`);
    assert.notEqual(topLevel.get(id).enabled, false, `${id} está deshabilitada`);
  }
  const childIds = catalog.categories.flatMap((category) =>
    (category.children || []).map((child) => child.id)
  );
  for (const childId of childIds) {
    assert.equal(getCategoryIndexImage(childId, () => 'x'), null, childId);
  }
  assert.equal(getCategoryIndexImage('snowboard', () => 'x'), null);
  assert.equal(getCategoryIndexImage('no-existe', () => 'x'), null);
  assert.equal(getCategoryIndexImage('constructor', () => 'x'), null);
});

test('cada recorte sale de la portada editorial de la propia categoría y es un WebP diminuto', async () => {
  const sharp = (await import('sharp')).default;
  const covers = Object.entries(categoryIndexImages).filter(([, entry]) => entry.cover);
  assert.equal(covers.length, 7);

  for (const [id, entry] of covers) {
    const category = catalog.categories.find((item) => item.id === id);
    const ownCovers = [id, ...(category.children || []).map((child) => child.id)]
      .map((categoryId) => categoryEditorialCovers[categoryId]?.image)
      .filter(Boolean)
      .map((image) => `public/${image}`);
    assert.ok(ownCovers.includes(entry.source), `${id}: ${entry.source} no es su portada`);
    assert.ok(existsSync(path.join(repoRoot, entry.source)), `${id}: falta ${entry.source}`);

    // ?no-inline mantiene la miniatura como archivo diferido, fuera del JS inicial.
    assert.match(entry.cover, /\?no-inline$/, `${id} no debe incrustarse en el bundle`);
    const file = thumbnailFile(entry.cover);
    assert.equal(path.dirname(file), thumbnailDir, `${id} debe vivir en category-thumbnails/`);
    const { size } = await stat(file);
    const metadata = await sharp(file).metadata();
    assert.equal(metadata.format, 'webp', id);
    assert.equal(metadata.width, 112, id);
    assert.equal(metadata.height, 80, id);
    assert.ok(size < 4096, `${id} pesa ${size} B; debe quedar por debajo de 4 KB`);
    assert.equal(getCategoryIndexImage(id, () => 'producto'), entry.cover);
  }
});

test('las fotos de producto son de esa categoría y se sirven por el derivado de 200 px', () => {
  const photos = Object.entries(categoryIndexImages).filter(([, entry]) => entry.productImage);
  assert.equal(photos.length, 4);

  for (const [id, entry] of photos) {
    const category = catalog.categories.find((item) => item.id === id);
    const owner = catalog.products.find((product) =>
      product.enabled !== false &&
      product.category === category.filter.category &&
      [...(product.images || []), ...(product.variants || []).flatMap((variant) => variant.images || [])]
        .includes(entry.productImage)
    );
    assert.ok(owner, `${id}: ${entry.productImage} no pertenece a un producto activo de la categoría`);
    assert.ok(existsSync(path.join(repoRoot, entry.productImage)), entry.productImage);
    assert.ok(
      derivatives.images[entry.productImage]?.width > 200,
      `${id}: sin derivado de 200 px el índice pediría el original`
    );
    const requested = [];
    const url = getCategoryIndexImage(id, (imagePath) => {
      requested.push(imagePath);
      return `thumb:${imagePath}`;
    });
    assert.deepEqual(requested, [entry.productImage]);
    assert.equal(url, `thumb:${entry.productImage}`);
  }
  assert.equal(getCategoryIndexImage('ski', () => null), null, 'sin derivado no hay imagen rota');
});

test('las filas conservan botones, destinos, orden, acordeón y «Próximamente»', async () => {
  const [index, group, link] = await Promise.all([
    read('src/components/categories/CategoryIndex.jsx'),
    read('src/components/categories/CategoryGroup.jsx'),
    read('src/components/categories/CategoryLink.jsx')
  ]);

  assert.match(index, /categories\.map\(\(category\) =>/);
  assert.doesNotMatch(index, /categories\.(?:sort|filter|slice)\(/);
  assert.match(index, /children\.length > 0 \? \(\s*<CategoryGroup/);
  assert.match(index, /aria-label="Categorías"/);
  assert.match(index, /id = 'category-index'/);

  assert.match(group, /aria-expanded=\{isOpen\}/);
  assert.match(group, /aria-controls=\{submenuId\}/);
  assert.match(group, /onClick=\{\(\) => onToggle\(category\.id\)\}/);
  assert.match(group, /aria-hidden=\{!isOpen\}/);
  assert.match(group, /tabIndex=\{isOpen && child\.enabled !== false \? 0 : -1\}/);
  assert.match(group, /<CategoryIndexThumb category=\{category\} \/>/);

  assert.match(link, /<button\s+type="button"/);
  assert.match(link, /data-category-target=\{category\.target\}/);
  assert.match(link, /disabled=\{!isEnabled\}/);
  assert.match(link, /scrollToHashTarget\(`#\$\{category\.target\}`\)/);
  assert.match(link, /<span className="category-index-status">Próximamente<\/span>/);
  assert.doesNotMatch(link, /href=/);
  // La miniatura sólo acompaña a las categorías principales, no a las subcategorías.
  assert.match(link, /\{isChild \? null : <CategoryIndexThumb category=\{category\} \/>\}/);
});

test('la miniatura es decorativa, diferida, de baja prioridad y con caja estable', async () => {
  const link = await read('src/components/categories/CategoryLink.jsx');
  const thumb = link.slice(link.indexOf('function CategoryIndexThumb'), link.indexOf('function CategoryLink'));

  assert.match(thumb, /getCategoryIndexImage\(category\.id, resolveProductThumbnail\)/);
  assert.match(thumb, /alt=""/);
  assert.match(thumb, /loading="lazy"/);
  assert.match(thumb, /decoding="async"/);
  assert.match(thumb, /fetchPriority="low"/);
  assert.match(thumb, /width="56"/);
  assert.match(thumb, /height="40"/);
  assert.match(thumb, /category-index-thumb--empty/);
  assert.match(thumb, /aria-hidden="true"/);
  assert.match(link, /resolveProductImageSources\(imagePath\)\?\.thumbnail/);
});

test('el índice de la página es negro y rojo; el menú lateral conserva su superficie clara', async () => {
  const css = await read('src/styles/category-index.css');
  const page = rulesFor(css, '.category-index-section--page');

  assert.match(page, /background:var\(--b\)/);
  assert.match(page, /color:var\(--w\)/);
  assert.match(rulesFor(css, '.category-index-section--page .category-index-arrow'), /color:var\(--a\)/);
  assert.match(rulesFor(css, '.category-index-title'), /color:var\(--a\)/);
  assert.doesNotMatch(
    rulesFor(css, '.category-index-section--menu'),
    /background:var\(--b\)/,
    'el drawer no recibe el fondo negro de la página'
  );
  assert.match(rulesFor(css, '.category-index-thumb'), /width:56px/);
  assert.match(rulesFor(css, '.category-index-thumb'), /height:40px/);
  assert.match(rulesFor(css, '.category-index-thumb'), /object-fit:cover/);
});

test('hover y foco del índice no desplazan filas ni cambian su tamaño', async () => {
  const css = await read('src/styles/category-index.css');
  const interactive = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => /:hover|:focus-visible|aria-expanded/.test(selector));

  assert.ok(interactive.length >= 4);
  for (const [, selector, body] of interactive) {
    assert.doesNotMatch(body, /padding|margin|width|height|font-size|border-width/, selector.trim());
  }
  assert.match(css, /outline:2px solid var\(--w\)/, 'foco visible sobre negro');
  assert.match(css, /outline:2px solid #111/, 'foco visible sobre el drawer claro');
});

test('en mobile chico la portada con foto no suma bandas negras arriba y abajo', async () => {
  const css = await read('src/styles/responsive.css');
  const small = mediaBlocks(css, 'max-width:480px');

  assert.doesNotMatch(
    rulesFor(small, '.category-editorial-cover'),
    /padding-(?:top|bottom)/,
    'el padding de las portadas sin foto no debe alcanzar a las portadas con foto'
  );
  assert.match(rulesFor(small, '.category-editorial-cover--without-image'), /padding-top/);
});

test('en mobile el título de la portada va debajo de la foto, sobre negro y con la regla roja', async () => {
  const css = await read('src/styles/responsive.css');
  const tablet = mediaBlocks(css, 'max-width:768px');

  assert.match(
    rulesFor(tablet, '.category-editorial-cover--with-image .category-editorial-cover-copy'),
    /grid-area:2 \/ 1/
  );
  assert.match(
    rulesFor(tablet, '.category-editorial-cover--with-image .category-editorial-cover-media'),
    /border-bottom:6px solid var\(--a\)/
  );
});

test('la portada usa la regla roja, el sombreado legible y la tipografía de B', async () => {
  const css = await read('src/styles/category-editorial-cover.css');

  assert.match(rulesFor(css, '.category-editorial-cover'), /border-bottom:6px solid var\(--a\)/);
  assert.match(rulesFor(css, '.category-editorial-cover--with-image::after'), /linear-gradient\(/);
  assert.match(rulesFor(css, '.category-editorial-cover h2'), /font-weight:900/);
  assert.match(rulesFor(css, '.category-editorial-cover .ey'), /background:var\(--a\)/);
  assert.match(rulesFor(css, '.category-editorial-cover .ey'), /color:var\(--b\)/);
  assert.match(rulesFor(css, '.category-editorial-cover--without-image'), /background:var\(--b\)/);
});

// Resuelve un scroll-margin-top con la altura medida del header (--header-height).
// Sólo admite px, var(--header-height, Npx), calc(a + b) y max(a, b).
function resolveMargin(value, headerHeight) {
  const expression = value
    .replace(/var\(--header-height,\s*\d+px\)/g, String(headerHeight))
    .replace(/(\d+(?:\.\d+)?)px/g, '$1')
    .replace(/max\(/g, 'Math.max(')
    .replace(/calc\(/g, '(');
  assert.match(expression, /^[\d\s+().,Mathmax]+$/, `valor no soportado: ${value}`);
  return Function(`return ${expression}`)();
}

function scrollMargin(css, selector) {
  const value = rulesFor(css, selector).match(/scroll-margin-top:([^;]+)/)?.[1];
  assert.ok(value, `${selector} debe declarar scroll-margin-top`);
  return value.trim();
}

test('secciones y productos aterrizan bajo el header sticky medido en cada ancho', async () => {
  // Alturas medidas del header en Chromium (T8): 72 px desktop, 132 px entre
  // 681 y 900 px, 122 px entre 481 y 680 px y 112 px en mobile chico. Antes,
  // a 768 px la sección quedaba 60 px tapada (scroll-margin fijo de 72 px).
  const [product, responsive] = await Promise.all([
    read('src/styles/product.css'),
    read('src/styles/responsive.css')
  ]);
  const mobile = mediaBlocks(responsive, 'max-width:680px');
  const cases = [
    { width: 1440, header: 72, css: product, section: 72, product: 88 },
    { width: 768, header: 132, css: product },
    { width: 600, header: 122, css: mobile },
    { width: 390, header: 112, css: mobile, section: 120, product: 120 }
  ];

  for (const item of cases) {
    const section = resolveMargin(scrollMargin(item.css, '.catalog-section'), item.header);
    const card = resolveMargin(scrollMargin(item.css, '.product'), item.header);
    assert.ok(section >= item.header, `${item.width}px: sección ${section} < header ${item.header}`);
    assert.ok(card >= item.header, `${item.width}px: producto ${card} < header ${item.header}`);
    // Se conserva el aire deliberado donde el header ya cabía.
    if (item.section) assert.equal(section, item.section, `${item.width}px: sección`);
    if (item.product) assert.equal(card, item.product, `${item.width}px: producto`);
  }
  // Sin header medido, el fallback reproduce los valores de escritorio.
  assert.equal(resolveMargin(scrollMargin(product, '.catalog-section'), 72), 72);
});

test('el panel de producto adopta la regla roja de B sólo con CSS', async () => {
  const css = await read('src/styles/product.css');
  assert.match(rulesFor(css, '.panel'), /border-top:6px solid var\(--a\)/);
  assert.match(rulesFor(css, '.panel h2'), /font-weight:900/);
});

// Quita los bloques `@media(…){…}` para leer sólo las reglas base.
function withoutMedia(css) {
  let result = css;
  let from = result.indexOf('@media');
  while (from !== -1) {
    let index = result.indexOf('{', from) + 1;
    let depth = 1;
    while (depth > 0 && index < result.length) {
      if (result[index] === '{') depth += 1;
      if (result[index] === '}') depth -= 1;
      index += 1;
    }
    result = result.slice(0, from) + result.slice(index);
    from = result.indexOf('@media');
  }
  return result;
}

// T12 (S79–S82): fondo del recorrido estático y sólo CSS. Líneas de cancha
// blancas en los márgenes laterales de cada sección (desde 769 px) y una luz
// suave arriba; nada se mueve, nada se descarga y las superficies de producto
// no cambian.
test('el fondo del recorrido es CSS estático, sin pedidos ni movimiento', async () => {
  const [product, responsive, reset] = await Promise.all([
    read('src/styles/product.css'),
    read('src/styles/responsive.css'),
    read('src/styles/reset.css')
  ]);
  const base = rulesFor(withoutMedia(product), '.catalog-section');
  const background = base.match(/background:([^;]+)/)?.[1] ?? '';

  assert.match(background, /linear-gradient\(/, 'líneas de cancha en los márgenes');
  assert.match(background, /radial-gradient\(/, 'luz suave arriba de la sección');
  assert.match(background, /no-repeat/);
  for (const forbidden of [/url\(/, /fixed/, /animation/, /transition/, /filter/, /blend-mode/, /will-change/, /image-set\(/]) {
    assert.doesNotMatch(base, forbidden, `.catalog-section no debe usar ${forbidden}`);
  }

  // En tablet y mobile las cards ocupan casi todo el ancho: sin líneas, sólo la luz.
  const tablet = rulesFor(mediaBlocks(responsive, 'max-width:768px'), '.catalog-section');
  assert.match(tablet, /background:radial-gradient\(/);
  assert.doesNotMatch(tablet, /linear-gradient\(|url\(/);

  // Con contraste alto el fondo decorativo desaparece; va al final de
  // responsive.css para ganarle también al ajuste de tablet y mobile.
  assert.ok(responsive.lastIndexOf('@media(prefers-contrast:more)') > responsive.lastIndexOf('@media(max-width'));
  assert.match(
    rulesFor(mediaBlocks(responsive, 'prefers-contrast:more'), '.catalog-section'),
    /background:none/
  );

  // Superficies de producto, rótulos y fondo de la página sin cambios.
  assert.match(rulesFor(product, '.product'), /background:#fff/);
  assert.match(rulesFor(product, '.empty'), /background:var\(--w\)/);
  assert.match(rulesFor(reset, 'body'), /background:#ececec/);
  assert.match(rulesFor(product, '.catalog-section > .heading::before'), /border-top:1px solid var\(--l\)/);
});
