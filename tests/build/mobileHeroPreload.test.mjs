// Preload de la foto inicial de la portada en móvil, desde index.html.
//
// La foto de la primera escena (heroSlides.js) se precarga con un
// <link rel="preload" as="image"> nativo justo después del meta viewport:
//   - sólo en móvil (media con el mismo corte que HERO_IMAGE_SIZES), para que
//     desktop no la descargue por el preload;
//   - con los mismos candidatos 960w/1600w y los mismos sizes que usa React,
//     para que un móvil de DPR alto elija la misma URL que el <img> y no haya
//     descarga duplicada;
//   - sin href: un navegador sin imagesrcset no precarga un 960 que luego no
//     usaría.
// El build corre en memoria (write: false): no escribe dist/ ni assets; se
// comprueba que Vite versiona imagesrcset con los mismos archivos que el
// bundle y que ambas URLs coinciden servidas desde una subruta.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relativePath) => fs.readFile(path.join(repoRoot, relativePath), 'utf8');
const rel = (absolutePath) => path.relative(repoRoot, absolutePath).split(path.sep).join('/');

const MOBILE_MEDIA = '(max-width: 768px)';

function parseAttributes(tag) {
  const attributes = {};
  for (const match of tag.matchAll(/([\w:-]+)(?:\s*=\s*"([^"]*)")?/g)) {
    if (match[1] === 'link' || match[1] === 'meta') continue;
    attributes[match[1].toLowerCase()] = match[2] ?? '';
  }
  return attributes;
}

function preloadLinks(html) {
  return [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((match) => ({ tag: match[0], index: match.index, attributes: parseAttributes(match[0]) }))
    .filter((link) => link.attributes.rel?.toLowerCase().split(/\s+/).includes('preload'));
}

const parseSrcset = (value) => value.split(',').map((candidate) => {
  const [url, descriptor] = candidate.trim().split(/\s+/);
  return { url, descriptor };
});

// Fuente de verdad: lo que React usa para la primera escena.
async function heroContract() {
  const heroSource = await read('src/components/layout/Hero.jsx');
  const sizes = heroSource.match(/const HERO_IMAGE_SIZES = '([^']+)';/)?.[1];
  assert.ok(sizes, 'Hero.jsx declara HERO_IMAGE_SIZES');
  assert.ok(sizes.startsWith(`${MOBILE_MEDIA} `), `HERO_IMAGE_SIZES empieza con el corte móvil ${MOBILE_MEDIA}`);

  const slidesFile = path.join(repoRoot, 'src/components/layout/heroSlides.js');
  const slidesSource = await fs.readFile(slidesFile, 'utf8');
  const urlOf = (name) => {
    const pattern = slidesSource.match(new RegExp(`const ${name} = new URL\\(\\s*'([^']+)'`))?.[1];
    assert.ok(pattern, `heroSlides.js declara ${name}`);
    return rel(path.resolve(path.dirname(slidesFile), pattern));
  };
  assert.match(slidesSource, /srcSet: `\$\{coello960\} 960w, \$\{coello1600\} 1600w`/, 'la primera escena usa 960w y 1600w');
  return {
    sizes,
    candidates: [
      { source: urlOf('coello960'), descriptor: '960w' },
      { source: urlOf('coello1600'), descriptor: '1600w' }
    ]
  };
}

test('index.html: un único preload, de la foto inicial móvil, justo después del meta viewport', async () => {
  const html = await read('index.html');
  const { sizes, candidates } = await heroContract();
  const links = preloadLinks(html);
  assert.equal(links.length, 1, 'un solo preload en index.html');
  const [{ tag, index, attributes }] = links;

  const viewport = html.match(/<meta\s+name="viewport"[^>]*>\s*/);
  assert.ok(viewport, 'index.html tiene meta viewport');
  assert.equal(index, viewport.index + viewport[0].length, 'el preload va inmediatamente después del meta viewport');

  assert.deepEqual(Object.keys(attributes).sort(), ['as', 'fetchpriority', 'imagesizes', 'imagesrcset', 'media', 'rel'].sort(), tag);
  assert.equal(attributes.rel, 'preload');
  assert.equal(attributes.as, 'image');
  assert.equal(attributes.fetchpriority, 'high');
  assert.equal(attributes.media, MOBILE_MEDIA, 'desktop no precarga la portada');
  assert.equal(attributes.imagesizes, sizes, 'los mismos sizes que el <img> de React');
  assert.equal(attributes.href, undefined, 'sin href: no hay un 960 de reserva que duplique la descarga');
  assert.deepEqual(
    parseSrcset(attributes.imagesrcset),
    candidates.map(({ source, descriptor }) => ({ url: `./${source}`, descriptor })),
    'los mismos candidatos y en el mismo orden que heroSlides.js'
  );
  assert.doesNotMatch(html, /\.mp4/, 'ningún video en el HTML inicial');
});

async function buildWith(overrides = {}) {
  const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'realstep-hero-preload-'));
  try {
    const { build } = await import(pathToFileURL(path.join(repoRoot, 'node_modules/vite/dist/node/index.js')).href);
    const result = await build({
      root: repoRoot,
      configFile: path.join(repoRoot, 'vite.config.js'),
      configLoader: 'native',
      cacheDir,
      logLevel: 'silent',
      ...overrides,
      build: { write: false, outDir: path.join(cacheDir, 'dist'), copyPublicDir: false, reportCompressedSize: false }
    });
    return (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
  } finally {
    await fs.rm(cacheDir, { recursive: true, force: true });
  }
}

// Servido desde https://example.test/subpath/: la URL de imagesrcset y la que
// arma el bundle con import.meta.url deben ser idénticas (una sola descarga).
async function assertBuiltPreload(output) {
  const { sizes, candidates } = await heroContract();
  const html = output.find((item) => item.fileName === 'index.html').source.toString();
  const entry = output.find((item) => item.type === 'chunk' && item.isEntry);

  const links = preloadLinks(html);
  assert.equal(links.length, 1, 'un solo preload en el HTML publicado (sin modulepreload ni otros)');
  const [{ index, attributes }] = links;
  const moduleScript = html.search(/<script\s+type="module"/);
  assert.ok(moduleScript > index, 'el preload sale antes que el script de la app');
  assert.equal(attributes.as, 'image');
  assert.equal(attributes.fetchpriority, 'high');
  assert.equal(attributes.media, MOBILE_MEDIA);
  assert.equal(attributes.imagesizes, sizes);
  assert.equal(attributes.href, undefined);

  const srcset = parseSrcset(attributes.imagesrcset);
  assert.deepEqual(srcset.map(({ descriptor }) => descriptor), ['960w', '1600w']);

  const documentUrl = 'https://example.test/subpath/';
  const chunkUrl = new URL(entry.fileName, documentUrl).href;
  candidates.forEach(({ source }, position) => {
    const asset = output.find((item) => item.type === 'asset' && (item.originalFileNames ?? []).includes(source));
    assert.ok(asset, `Vite emite ${source}`);
    assert.match(asset.fileName, /^assets\/2026-padel-coello-heroHeader-(960|1600)-[\w-]+\.webp$/, 'archivo versionado con hash, no inline');

    const fromHtml = new URL(srcset[position].url, documentUrl).href;
    assert.equal(fromHtml, `https://example.test/subpath/${asset.fileName}`, `imagesrcset apunta al archivo versionado de ${source}`);

    const basename = path.posix.basename(asset.fileName);
    const jsReference = entry.code.match(new RegExp(`new URL\\(\\s*["'\`]([^"'\`]*${basename.replace(/[.$]/g, '\\$&')})["'\`]\\s*,\\s*(?:\`\`\\+)?import\\.meta\\.url\\s*\\)`))?.[1];
    assert.ok(jsReference, `el bundle referencia ${basename} con import.meta.url`);
    assert.equal(new URL(jsReference, chunkUrl).href, fromHtml, 'misma URL que el <img>: una sola descarga');
  });

  assert.doesNotMatch(html, /\.mp4/, 'ningún video en el HTML publicado');
  return srcset;
}

test('build: Vite versiona imagesrcset con los mismos archivos que pide React (base relativa del proyecto)', async () => {
  const srcset = await assertBuiltPreload(await buildWith());
  for (const { url } of srcset) assert.ok(url.startsWith('./assets/'), `${url} relativa al documento`);
});

test('build: con base /subpath/ el preload y el bundle conservan la misma subruta', async () => {
  const srcset = await assertBuiltPreload(await buildWith({ base: '/subpath/' }));
  for (const { url } of srcset) assert.ok(url.startsWith('/subpath/assets/'), `${url} bajo /subpath/`);
});
