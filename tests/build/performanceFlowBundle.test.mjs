// head-2027-performance-flow-integration T2 (L4): la única dependencia nueva de la
// app es `motion` 15.0.3, fijada con sus dependencias exactas por sha512 (las mismas
// que la preview del lab, runtime-lock.json), y el motor llega en un chunk diferido:
// el bundle inicial no lleva Motion, no hay modulepreload del chunk ni otra copia de
// React. El build corre en memoria (write: false): no escribe dist/ ni assets.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = async (relativePath) => JSON.parse(await fs.readFile(path.join(repoRoot, relativePath), 'utf8'));

const MOTION_LOCK = {
  motion: { version: '15.0.3', integrity: 'sha512-TNEN/ALprlMM/uhPSZyTnf3volbuE383YZ2U54Vs46KMahPt6nUu6uE5/d/S3IkGgkFiF4Eo/x4bbgjP/8JBgQ==' },
  'framer-motion': { version: '15.0.3', integrity: 'sha512-JTZdDOaGU8bSoBSuZfgd6ChDjS69q3ikNblzl0BCzYAT54thl14AO3/l8vzJDZljazP1/Kf7AviquG89TkpJVA==' },
  'motion-dom': { version: '15.0.3', integrity: 'sha512-eqM+FHP/Xs49ZkeDbb6FTUeq/XETWiUgKESk5eMRhPYU2F0rg9plGEjMDw9q6+5GNSHjtl8VeOVJdCfHF5qsRQ==' },
  'motion-utils': { version: '15.0.0', integrity: 'sha512-n1UOgSR8ec3XouH9/QG9JCPYgnzzETEAYtbb1CzMHgm2n2hz+udAY30PzyecDOsSBd8Mh7ZdOq3VwyqQieAnFg==' }
};

test('package.json: motion 15.0.3 exacta es la única dependencia nueva de la app', async () => {
  const pkg = await readJson('package.json');
  assert.deepEqual(pkg.dependencies, {
    '@emailjs/browser': '^4.4.1',
    motion: '15.0.3',
    react: '^19.2.8',
    'react-dom': '^19.2.8',
    xlsx: '^0.18.5'
  });
  assert.deepEqual(pkg.devDependencies, {
    '@vitejs/plugin-react': '^6.0.4',
    exceljs: '^4.4.0',
    sharp: '^0.35.3',
    vite: '^8.1.5'
  });
});

test('package-lock.json: motion y sus dependencias exactas, del registro público y con el sha512 del lab', async () => {
  const lock = await readJson('package-lock.json');
  assert.equal(lock.packages[''].dependencies.motion, '15.0.3');
  for (const [name, { version, integrity }] of Object.entries(MOTION_LOCK)) {
    const entry = lock.packages[`node_modules/${name}`];
    assert.ok(entry, `falta node_modules/${name}`);
    assert.equal(entry.version, version, name);
    assert.equal(entry.integrity, integrity, name);
    assert.equal(entry.resolved, `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`, name);
    assert.equal(entry.license, 'MIT', name);
    assert.equal(entry.dev, undefined, `${name} es dependencia de la app`);
  }
  assert.deepEqual(lock.packages['node_modules/motion'].dependencies, { 'framer-motion': '15.0.3' });
  assert.deepEqual(lock.packages['node_modules/framer-motion'].dependencies, { 'motion-dom': '15.0.3', 'motion-utils': '15.0.0' });
  assert.deepEqual(lock.packages['node_modules/motion-dom'].dependencies, { 'motion-utils': '15.0.0' });
  assert.deepEqual(
    Object.keys(lock.packages).filter((key) => /(^|\/)(motion|framer-motion|motion-dom|motion-utils)$/.test(key)).sort(),
    Object.keys(MOTION_LOCK).map((name) => `node_modules/${name}`).sort(),
    'sin copias anidadas'
  );
});

const built = (async () => {
  const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'realstep-flow-bundle-'));
  try {
    const { build } = await import(pathToFileURL(path.join(repoRoot, 'node_modules/vite/dist/node/index.js')).href);
    const result = await build({
      root: repoRoot,
      configFile: path.join(repoRoot, 'vite.config.js'),
      configLoader: 'native',
      cacheDir,
      logLevel: 'silent',
      build: { write: false, outDir: path.join(cacheDir, 'dist'), copyPublicDir: false, reportCompressedSize: false }
    });
    return (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
  } finally {
    await fs.rm(cacheDir, { recursive: true, force: true });
  }
})();
const rel = (id) => path.relative(repoRoot, id).split(path.sep).join('/');

test('bundle: Motion sólo en el chunk diferido de PerformanceFlowMotion, sin React propio ni modulepreload', async () => {
  const output = await built;
  const chunks = output.filter((item) => item.type === 'chunk');
  const entry = chunks.find((chunk) => chunk.isEntry);
  const flow = chunks.filter((chunk) => chunk.facadeModuleId && rel(chunk.facadeModuleId) === 'src/components/catalog/PerformanceFlowMotion.jsx');
  assert.equal(flow.length, 1, 'un solo chunk del motor');
  const [motionChunk] = flow;
  assert.equal(motionChunk.isDynamicEntry, true);
  assert.ok(entry.dynamicImports.includes(motionChunk.fileName), 'la entrada lo pide con import()');
  assert.ok(!entry.imports.includes(motionChunk.fileName), 'nunca en el import estático');

  const motionModules = (chunk) => chunk.moduleIds.map(rel).filter((id) => /^node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id));
  assert.deepEqual(motionModules(entry), [], 'el bundle inicial no lleva Motion');
  for (const name of ['framer-motion', 'motion-dom', 'motion-utils']) {
    assert.ok(motionModules(motionChunk).some((id) => id.startsWith(`node_modules/${name}/`)), `${name} en el chunk diferido`);
  }
  for (const chunk of chunks.filter((c) => c !== entry)) {
    assert.deepEqual(chunk.moduleIds.map(rel).filter((id) => /^node_modules\/(react|react-dom|scheduler)\//.test(id)), [], `${chunk.fileName} sin otra copia de React`);
  }
  assert.ok(entry.moduleIds.map(rel).includes('src/components/catalog/PerformanceFlowBackground.jsx'));
  assert.ok(!entry.moduleIds.map(rel).includes('src/components/catalog/performanceFlowTracks.js'), 'los datos de pistas viajan con el motor');

  const html = output.find((item) => item.fileName === 'index.html').source.toString();
  assert.ok(!html.includes(motionChunk.fileName), 'index.html no precarga el chunk');
  assert.doesNotMatch(html, /\.mp4/);

  const entryCss = output.filter((item) => item.type === 'asset' && /\.css$/.test(item.fileName));
  assert.equal(entryCss.length, 1, 'un solo CSS, el inicial');
  const css = entryCss[0].source.toString();
  assert.match(css, /\.performance-flow\{/, 'el estilo de la capa y del control está desde el primer pintado');
  assert.match(css, /url\(#f-grad-swoosh-red\)/, 'referencias SVG intactas');
});
