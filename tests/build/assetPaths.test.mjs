// Test de regresión: previene paths incorrectos en el código fuente del frontend
// que rompan el bundling de assets. Esta regresión se introdujo en el refactor
// estructural (3 paths con un nivel de profundidad heredado del layout anterior).
//
// Verifica:
//   1. src/data/productImages.js usa el patrón import.meta.glob correcto (2 niveles)
//   2. src/components/layout/Header.jsx usa el path del logo correcto (3 niveles)
//   3. src/components/layout/heroSlides.js usa los derivados del hero (3 niveles)
//      y el derivado conserva el patrón que exige scripts/verify-build.mjs
//   3b. El material POP (head-2027-pop T2) tiene una única copia versionada en
//      assets/editorial/head-2027/pop/, idéntica byte a byte a la entregada y
//      referenciada con URLs estáticas que Vite puede versionar con hash
//   4. Los assets referenciados existen físicamente en el repo
//   5. Los assets referenciados tienen suficiente contenido para ser imágenes válidas

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');

const PRODUCT_IMAGES_FILE = path.join(repoRoot, 'src/data/productImages.js');
const HEADER_FILE = path.join(repoRoot, 'src/components/layout/Header.jsx');
const HERO_FILE = path.join(repoRoot, 'src/components/layout/Hero.jsx');
const HERO_SLIDES_FILE = path.join(repoRoot, 'src/components/layout/heroSlides.js');

const LOGO_PATH = path.join(repoRoot, 'assets/Real_Step_logo.jpeg');
const HERO_PATH = path.join(repoRoot, 'assets/2026-padel-coello-heroHeader.jpg');
const HERO_EDITORIAL_DIR = path.join(repoRoot, 'assets/editorial/head-2027');
const HERO_REFINEMENT_DIR = path.join(HERO_EDITORIAL_DIR, 'refinement');
const HERO_POP_DIR = path.join(HERO_EDITORIAL_DIR, 'pop');
const DELIVERED_POP_DIR = path.join(repoRoot, 'HEAD-2027-Material-POP/head-2027-pop');
const POP_FILES = Object.freeze({
  'balls-poster.webp': { size: 89_556, width: 738, height: 1313 },
  'balls.mp4': { size: 5_291_922 },
  'coello-collection.mp4': { size: 7_947_643 },
  'coello-poster.webp': { size: 35_232, width: 759, height: 1280 },
  'extreme-collection.webp': { size: 60_494, width: 778, height: 1280 },
  'speed-collection.mp4': { size: 6_173_971 },
  'speed-poster.webp': { size: 32_258, width: 478, height: 850 }
});
const PRODUCTS_DIR = path.join(repoRoot, 'assets/products');

function readSource(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function resolveRelative(fromFile, relativePath) {
  const fromDir = path.dirname(fromFile);
  return path.resolve(fromDir, relativePath);
}

test('src/data/productImages.js: el glob no debe usar un nivel de más', () => {
  const source = readSource(PRODUCT_IMAGES_FILE);
  const globMatch = source.match(/import\.meta\.glob\(\s*['"]([^'"]+)['"]/);
  assert.ok(globMatch, 'debe declarar un import.meta.glob con un patrón string');

  const pattern = globMatch[1];
  // El archivo vive en src/data/. La raíz lógica es repoRoot. Para llegar a
  // assets/products/ se necesitan exactamente 2 niveles: ../../
  const upLevels = (pattern.match(/^(\.\.\/)+/g) || [''])[0].split('/').filter(Boolean).length;
  assert.equal(
    upLevels,
    2,
    `el patrón "${pattern}" usa ${upLevels} niveles hacia arriba; deben ser 2 ` +
    `(src/data/ -> src/ -> raiz/ para llegar a assets/products/). ` +
    `Un nivel de más hace que Vite no bundlee las imágenes de productos.`
  );
});

test('src/data/productImages.js: el glob resuelto apunta a assets/products/', () => {
  const source = readSource(PRODUCT_IMAGES_FILE);
  const globMatch = source.match(/import\.meta\.glob\(\s*['"]([^'"]+)['"]/);
  assert.ok(globMatch, 'debe declarar un import.meta.glob con un patrón string');
  const pattern = globMatch[1];
  const resolved = resolveRelative(PRODUCT_IMAGES_FILE, pattern.split('/**')[0]);

  assert.equal(
    path.normalize(resolved),
    path.normalize(PRODUCTS_DIR),
    `el glob resuelve a "${resolved}" pero debería resolver a "${PRODUCTS_DIR}"`
  );
});

test('src/data/productImages.js: la función resolveProductImage usa el mismo nivel de prefijo', () => {
  // Coherencia: el glob agrupa rutas con prefijo "../../" y la lookup debe usar
  // el mismo prefijo. Si cambia uno sin el otro, todas las imágenes resuelven
  // a null en runtime.
  const source = readSource(PRODUCT_IMAGES_FILE);
  const lookupMatch = source.match(/productImageUrls\[`([.\/]+)/);
  assert.ok(lookupMatch, 'la función resolveProductImage debe consultar el map con un prefijo');

  const prefix = lookupMatch[1];
  assert.ok(
    prefix.startsWith('../../') && !prefix.startsWith('../../../'),
    `el prefijo de lookup "${prefix}" debe coincidir con el prefijo del glob (../../).`
  );
});

test('src/components/layout/Header.jsx: el logo usa 3 niveles de profundidad', () => {
  const source = readSource(HEADER_FILE);
  const logoMatch = source.match(/new URL\(\s*['"]([^'"]+)['"]/);
  assert.ok(logoMatch, 'Header.jsx debe declarar una URL para el logo');

  const pattern = logoMatch[1];
  const upLevels = (pattern.match(/^(\.\.\/)+/g) || [''])[0].split('/').filter(Boolean).length;
  assert.equal(
    upLevels,
    3,
    `el path del logo "${pattern}" usa ${upLevels} niveles; deben ser 3 ` +
    `(src/components/layout/ -> src/components/ -> src/ -> raiz/ para llegar a assets/).`
  );
});

test('src/components/layout/Header.jsx: el logo resuelve al archivo real', () => {
  const source = readSource(HEADER_FILE);
  const logoMatch = source.match(/new URL\(\s*['"]([^'"]+)['"]/);
  const resolved = resolveRelative(HEADER_FILE, logoMatch[1]);

  assert.equal(
    path.normalize(resolved),
    path.normalize(LOGO_PATH),
    `el logo resuelve a "${resolved}" pero debería resolver a "${LOGO_PATH}"`
  );
});

test('src/components/layout/heroSlides.js: las fotos de la portada usan 3 niveles de profundidad', () => {
  const source = readSource(HERO_SLIDES_FILE);
  const patterns = [...source.matchAll(/new URL\(\s*['"]([^'"]+)['"]/g)].map((match) => match[1]);
  assert.ok(patterns.length >= 3, 'heroSlides.js debe declarar las URLs de las fotos de la portada');

  for (const pattern of patterns) {
    const upLevels = (pattern.match(/^(\.\.\/)+/g) || [''])[0].split('/').filter(Boolean).length;
    assert.equal(upLevels, 3, `el path "${pattern}" usa ${upLevels} niveles; deben ser 3.`);
    const resolved = resolveRelative(HERO_SLIDES_FILE, pattern);
    assert.ok(
      [HERO_EDITORIAL_DIR, HERO_POP_DIR].includes(path.dirname(resolved)),
      `"${pattern}" debe resolver dentro de assets/editorial/head-2027/ o de su carpeta pop/`
    );
    assert.ok(fs.existsSync(resolved), `"${pattern}" resuelve a un archivo inexistente: ${resolved}`);
  }
});

test('src/components/layout/heroSlides.js: la primera escena usa el derivado del hero original', () => {
  const source = readSource(HERO_SLIDES_FILE);
  const heroPatterns = [...source.matchAll(/new URL\(\s*['"]([^'"]+)['"]/g)]
    .map((match) => match[1])
    .filter((pattern) => /\/2026-padel-coello-heroHeader-[^/]+\.webp$/.test(pattern));
  assert.ok(heroPatterns.length >= 1, 'debe existir un derivado 2026-padel-coello-heroHeader-*.webp');
  assert.doesNotMatch(
    readSource(HERO_FILE),
    /2026-padel-coello-heroHeader\.jpg/,
    'Hero.jsx no debe volver a bundlear la foto original de 512 KB'
  );
});

test('los derivados del hero cumplen el patrón y el piso de tamaño de verify-build', async () => {
  // verify-build.mjs busca /^2026-padel-coello-heroHeader.*\.(jpe?g|png|webp)$/ (>= 10 000 B).
  const sharp = (await import('sharp')).default;
  const original = await sharp(HERO_PATH).metadata();
  const originalSize = fs.statSync(HERO_PATH).size;
  const derivatives = fs.readdirSync(HERO_EDITORIAL_DIR)
    .filter((name) => /^2026-padel-coello-heroHeader.*\.(jpe?g|png|webp)$/.test(name));
  assert.ok(derivatives.length >= 1, 'faltan derivados del hero en assets/editorial/head-2027/');

  for (const name of derivatives) {
    const filePath = path.join(HERO_EDITORIAL_DIR, name);
    const size = fs.statSync(filePath).size;
    const metadata = await sharp(filePath).metadata();
    assert.ok(size > 10000, `${name} debe pesar más de 10KB; pesa ${size} bytes`);
    assert.ok(size < originalSize / 4, `${name} (${size} B) debe pesar menos de un cuarto del original`);
    assert.equal(metadata.format, 'webp');
    assert.equal(
      Math.round((metadata.width / metadata.height) * 1000),
      Math.round((original.width / original.height) * 1000),
      `${name} debe conservar el encuadre 16:9 del original`
    );
  }
});

test('head-2027-pop: las escenas de T11 en refinement/ ya no se bundlean', () => {
  const source = readSource(HERO_SLIDES_FILE);
  assert.doesNotMatch(source, /\/head-2027\/refinement\//);
});

test('head-2027-pop: pop/ tiene exactamente los siete archivos entregados, sin metadatos de Windows', () => {
  assert.deepEqual(fs.readdirSync(HERO_POP_DIR).sort(), Object.keys(POP_FILES).sort());
  for (const [name, { size }] of Object.entries(POP_FILES)) {
    assert.equal(fs.statSync(path.join(HERO_POP_DIR, name)).size, size, name);
  }
});

test('head-2027-pop: cada archivo es idéntico byte a byte al material entregado', { skip: !fs.existsSync(DELIVERED_POP_DIR) && 'material entregado ausente en este checkout' }, () => {
  for (const name of Object.keys(POP_FILES)) {
    const copy = fs.readFileSync(path.join(HERO_POP_DIR, name));
    const delivered = fs.readFileSync(path.join(DELIVERED_POP_DIR, name));
    assert.ok(copy.equals(delivered), `${name} difiere del entregado`);
  }
});

test('head-2027-pop: los pósters son WebP verticales y los videos MP4, sin recodificar', async () => {
  const sharp = (await import('sharp')).default;
  for (const [name, expected] of Object.entries(POP_FILES)) {
    const filePath = path.join(HERO_POP_DIR, name);
    if (name.endsWith('.webp')) {
      const metadata = await sharp(filePath).metadata();
      assert.equal(metadata.format, 'webp', name);
      assert.deepEqual([metadata.width, metadata.height], [expected.width, expected.height], name);
    } else {
      const head = fs.readFileSync(filePath).subarray(4, 8).toString('latin1');
      assert.equal(head, 'ftyp', `${name}: contenedor MP4`);
    }
  }
});

test('head-2027-pop: una sola referencia estática por archivo, nunca a la carpeta entregada ni en public/', () => {
  const source = readSource(HERO_SLIDES_FILE);
  const popPatterns = [...source.matchAll(/new URL\(\s*'([^']+)',\s*import\.meta\.url\s*\)/g)]
    .map((match) => match[1])
    .filter((pattern) => pattern.includes('/head-2027/pop/'));
  assert.deepEqual(popPatterns.map((pattern) => path.basename(pattern)).sort(), Object.keys(POP_FILES).sort());
  assert.doesNotMatch(source, /new URL\(\s*`/, 'sin template literals: Vite debe poder resolver y versionar cada URL');
  const srcFiles = fs.readdirSync(path.join(repoRoot, 'src'), { recursive: true })
    .filter((name) => /\.(jsx?|css)$/.test(name));
  for (const name of srcFiles) {
    const text = fs.readFileSync(path.join(repoRoot, 'src', name), 'utf8');
    assert.doesNotMatch(text, /HEAD-2027-Material-POP|head-2027-pop\//, `src/${name} no debe importar el material entregado`);
    if (!name.endsWith('heroSlides.js')) {
      assert.doesNotMatch(text, /head-2027\/pop\//, `src/${name}: el material POP se referencia sólo desde heroSlides.js`);
    }
  }
  const publicDir = path.join(repoRoot, 'public');
  const publicFiles = fs.existsSync(publicDir) ? fs.readdirSync(publicDir, { recursive: true }) : [];
  for (const name of Object.keys(POP_FILES)) {
    assert.equal(publicFiles.some((file) => path.basename(String(file)) === name), false, `${name} no se duplica en public/`);
    assert.equal(fs.existsSync(path.join(PRODUCTS_DIR, name)), false, `${name} fuera del glob de productos`);
  }
});

test('assets/products/ existe y contiene imágenes', () => {
  assert.ok(fs.existsSync(PRODUCTS_DIR), `debe existir ${PRODUCTS_DIR}`);
  const files = fs.readdirSync(PRODUCTS_DIR, { recursive: true });
  const images = files.filter((name) => /\.(jpe?g|png|webp)$/i.test(name));
  assert.ok(
    images.length > 100,
    `assets/products/ debe contener más de 100 imágenes; contiene ${images.length}`
  );
});

test('el logo existe y tiene un tamaño razonable', () => {
  assert.ok(fs.existsSync(LOGO_PATH), `debe existir ${LOGO_PATH}`);
  const stat = fs.statSync(LOGO_PATH);
  assert.ok(stat.size > 1000, `el logo debe pesar más de 1KB; pesa ${stat.size} bytes`);
});

test('el hero existe y tiene un tamaño razonable', () => {
  assert.ok(fs.existsSync(HERO_PATH), `debe existir ${HERO_PATH}`);
  const stat = fs.statSync(HERO_PATH);
  assert.ok(stat.size > 10000, `el hero debe pesar más de 10KB; pesa ${stat.size} bytes`);
});
