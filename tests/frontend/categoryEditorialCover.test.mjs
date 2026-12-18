// Portadas de Calzado 2026/2027, POP y Pelotas Squash: fotos panorámicas
// entregadas, de extremo a extremo y a su altura natural, enteras con
// `contain` para no recortar productos. El resto de las portadas queda igual.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import test from 'node:test';
import {
  categoryEditorialCovers,
  getCategoryEditorialCover
} from '../../src/config/categoryEditorialCovers.js';
import { buildCatalogSections } from '../../src/data/catalogSelectors.js';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const baseUrl = 'https://catalog.example/realstep/';
const catalog = JSON.parse(await readFile(path.join(repoRoot, 'generated/catalog.json'), 'utf8'));

const posterCovers = {
  'calzado-2026-2027': {
    title: 'Calzado-2026/2027',
    subtitle: null,
    image: 'editorial/head-2027-calzado-cover.webp',
    imageWidth: 2098,
    imageHeight: 749,
    imageFit: 'contain',
    imageAlt: 'Cuatro zapatillas HEAD en exhibición sobre una cancha oscura',
    mode: 'replace'
  },
  pop: {
    title: 'Pop',
    subtitle: null,
    image: 'editorial/head-2027-pop-cover.webp',
    imageWidth: 2120,
    imageHeight: 742,
    imageFit: 'contain',
    imageAlt: 'Red, carro de pelotas, conos, discos y alfombra HEAD para la cancha',
    mode: 'replace'
  },
  'pelotas-squash': {
    title: 'Pelotas Squash',
    subtitle: null,
    image: 'editorial/head-2027-squash-ball-cover.webp',
    imageWidth: 2032,
    imageHeight: 774,
    imageFit: 'contain',
    imageAlt: 'Pelota de squash HEAD Prime junto a su caja y su exhibidor',
    mode: 'replace'
  }
};

// Copia literal de las portadas previas: ninguna cambia de ruta, tamaño ni modo.
const previousCovers = {
  'paletas-padel': {
    title: 'Paletas', subtitle: null, image: 'editorial/portada-paletas.webp',
    imageWidth: 1828, imageHeight: 860, imageAlt: '', mode: 'replace'
  },
  'paletas-padel-preventa-2026': {
    title: 'Preventa 2026', subtitle: null,
    image: 'editorial/ChatGPT Image 18 sept 2026, 05_00_36 p.m.png',
    imageWidth: 1536, imageHeight: 1024, imageAlt: '', mode: 'replace'
  },
  calzado: {
    title: 'Calzado', subtitle: null,
    image: 'editorial/zapatilla-head-motion-pro-padel-273614-7.jpg',
    imageWidth: 1000, imageHeight: 1000, imageAlt: '', mode: 'replace'
  },
  'indumentaria-hombre': {
    title: 'Indumentaria Hombre', subtitle: null, image: 'editorial/indumentaria-hombre.jpeg',
    imageWidth: 1084, imageHeight: 916, imageAlt: '', mode: 'replace'
  },
  'indumentaria-dama': {
    title: 'Indumentaria Dama', subtitle: null, image: 'editorial/Screenshot 2026-08-05 110753.webp',
    imageWidth: 1007, imageHeight: 862, imageAlt: '', mode: 'replace'
  },
  'raquetas-squash': {
    title: 'Raquetas Squash', subtitle: null, image: null, imageAlt: '', mode: 'replace'
  },
  'raquetas-tenis': {
    title: 'Raquetas Tenis', subtitle: null, image: 'editorial/portada-tenis.webp',
    imageWidth: 1679, imageHeight: 937, imageAlt: '', mode: 'replace'
  },
  'bolsos-mochilas': {
    title: 'Bolsos', subtitle: null, image: 'editorial/portada-bolsos.webp',
    imageWidth: 1672, imageHeight: 941, imageAlt: '', mode: 'replace'
  },
  pelotas: {
    title: 'Pelotas', subtitle: null, image: 'editorial/portada-pelotas.webp',
    imageWidth: 1774, imageHeight: 887, imageAlt: '', mode: 'replace'
  },
  ski: { title: 'Ski', subtitle: null, image: null, imageAlt: '', mode: 'replace' },
  snowboard: { title: 'Snowboard', subtitle: null, image: null, imageAlt: '', mode: 'replace' },
  'accesorios-medias': {
    title: 'Accesorios', subtitle: null, image: 'editorial/portada-accesorios.webp',
    imageWidth: 1959, imageHeight: 803, imageAlt: '', mode: 'prepend'
  }
};

test('Calzado 2026/2027, POP y Pelotas Squash usan su póster entero, sin recorte', () => {
  for (const [id, expected] of Object.entries(posterCovers)) {
    assert.deepEqual(categoryEditorialCovers[id], expected, id);
    const resolved = getCategoryEditorialCover(id, baseUrl);
    assert.equal(resolved.image, `${baseUrl}${expected.image}`, id);
    assert.equal(resolved.imageFit, 'contain', id);
    assert.equal(resolved.mode, 'replace', id);
  }
});

test('cada póster es un WebP con el lienzo completo del original y un peso acotado', async () => {
  const sharp = (await import('sharp')).default;
  for (const [id, { image, imageWidth, imageHeight }] of Object.entries(posterCovers)) {
    const file = path.join(repoRoot, 'public', image);
    const metadata = await sharp(file).metadata();
    assert.equal(metadata.format, 'webp', id);
    assert.deepEqual([metadata.width, metadata.height], [imageWidth, imageHeight], id);
    const { size } = await stat(file);
    assert.ok(size > 50_000 && size < 300_000, `${id} pesa ${size} B`);
  }
});

test('las tres portadas nuevas corresponden a secciones reales del catálogo', () => {
  const sections = new Map(
    buildCatalogSections(catalog.categories, catalog.products)
      .map(({ category }) => [category.id, category.target])
  );
  assert.equal(sections.get('calzado-2026-2027'), 'categoria-calzado-2026-2027');
  assert.equal(sections.get('pop'), 'categoria-pop');
  assert.equal(sections.get('pelotas-squash'), 'categoria-pelotas-squash');
  assert.equal(sections.get('calzado'), 'categoria-calzado', 'Calzado principal conserva su sección');
});

// Reglas `selector{…}` de primer nivel dentro de un bloque, sin comentarios.
function rulesOf(css) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    body
  }));
}

function mediaBlock(css, query) {
  const opener = `@media(${query}){`;
  const from = css.indexOf(opener);
  if (from === -1) return '';
  let depth = 1;
  let index = from + opener.length;
  while (depth > 0 && index < css.length) {
    if (css[index] === '{') depth += 1;
    if (css[index] === '}') depth -= 1;
    index += 1;
  }
  return css.slice(from + opener.length, index - 1);
}

// Quita los bloques `@media(…){…}` para leer sólo las reglas de todos los anchos.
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

test('las tres panorámicas cubren la portada a su altura natural, con el título a la izquierda', async () => {
  const css = await readFile(path.join(repoRoot, 'src/styles/category-editorial-cover.css'), 'utf8');
  const scope =
    ':is(#categoria-calzado-2026-2027,#categoria-pop,#categoria-pelotas-squash) > .category-editorial-cover--with-image';
  const rules = rulesOf(withoutMedia(css));
  const body = (selector) => rules.find((rule) => rule.selector === selector)?.body ?? '';

  // Mismo bloque en desktop y mobile: sin altura fija ni filas extra, la foto marca el alto.
  assert.match(body(scope), /height:auto/);
  assert.match(body(scope), /grid-template-rows:auto/);
  assert.match(body(scope), /container-type:inline-size/);
  assert.match(body(`${scope}::after`), /display:none/, 'sin sombreado sobre los productos');
  assert.match(body(`${scope} .category-editorial-cover-media`), /height:auto/);
  assert.match(body(`${scope} .category-editorial-cover-media img`), /height:auto/);
  assert.match(body(`${scope} .category-editorial-cover-media img`), /max-height:none/);
  // Título y rótulo superpuestos en el sector izquierdo, escalados con el ancho de la portada.
  assert.match(body(`${scope} .category-editorial-cover-copy`), /grid-area:1 \/ 1/);
  assert.match(body(`${scope} .category-editorial-cover-copy`), /align-self:center/);
  assert.match(body(`${scope} h2`), /font-size:clamp\(16px,5\.4cqi,86px\)/);
  // Ya no hay columna lateral para el póster vertical.
  assert.equal(mediaBlock(css, 'min-width:769px'), '');

  // Sólo esas tres secciones: ninguna otra portada cambia su capa ni su sombreado.
  const ids = [...css.matchAll(/#categoria-[\w-]+/g)].map(([id]) => id);
  assert.deepEqual([...new Set(ids)].sort(), [
    '#categoria-calzado-2026-2027',
    '#categoria-pelotas-squash',
    '#categoria-pop'
  ]);
  assert.match(
    rulesOf(css).find((rule) => rule.selector === '.category-editorial-cover--with-image::after').body,
    /linear-gradient\(/
  );
});

test('las demás portadas y su conjunto de IDs no cambian', () => {
  assert.deepEqual(
    Object.keys(categoryEditorialCovers).sort(),
    [...Object.keys(previousCovers), ...Object.keys(posterCovers)].sort()
  );
  for (const [id, expected] of Object.entries(previousCovers)) {
    assert.deepEqual(categoryEditorialCovers[id], expected, id);
    assert.equal(getCategoryEditorialCover(id, baseUrl).imageFit, undefined, id);
  }
});
