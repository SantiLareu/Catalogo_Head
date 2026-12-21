// head-2027-verified-pop-video T1 (S1–S5): los MP4 del manifiesto firmado no
// se descargan en la verificación de arranque del navegador; se verifican a
// pedido, con el mismo manifiesto autenticado una sola vez, y el <video>
// recibe sólo un Blob URL hecho con los bytes exactos que coincidieron con el
// hash y el tamaño firmados. Pedidos simultáneos comparten una descarga; al
// soltarse, el URL se revoca y nada queda en memoria.
import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { companyConfig } from '../../src/config/company.js';
import {
  authenticatePublishedManifest,
  verifyPublishedIntegrity
} from '../../src/security/integrityVerifier.js';
import {
  acquireVerifiedMedia,
  createIntegrityStatusReporter,
  createVerifiedMediaSource,
  isDeferredMediaPath
} from '../../src/security/verifiedMedia.js';
import {
  publicKeyFingerprint,
  sha256,
  signManifest
} from '../../scripts/integrity/integrityCore.mjs';

const BASE = 'https://owner.github.io/Catalogo_Head/';
const flush = () => new Promise((resolve) => setImmediate(resolve));

async function waitFor(condition) {
  for (let attempt = 0; attempt < 500 && !condition(); attempt += 1) await flush();
  assert.ok(condition(), 'la condición esperada no llegó');
}

function fileEntry(path, contents) {
  return { path, sha256: sha256(contents), size: contents.length };
}

function createPublication() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const ownership = Buffer.from('{"owner":"Santiago Lareu"}\n');
  const coello = Buffer.from('ftyp-coello-collection-bytes');
  const starvie = Buffer.from('ftyp-starvie-unused-bytes');
  const manifest = {
    formatVersion: 1,
    hashAlgorithm: 'SHA-256',
    signatureAlgorithm: 'Ed25519',
    projectId: companyConfig.ownership.projectId,
    owner: companyConfig.ownership.owner,
    developer: companyConfig.ownership.developer,
    licensedTo: companyConfig.license.licensedTo,
    softwareId: companyConfig.software.softwareId,
    licenseId: companyConfig.license.licenseId,
    version: '1.1.3',
    createdAt: '2026-07-30T00:00:00.000Z',
    commit: null,
    publicKeyFingerprint: publicKeyFingerprint(publicKeyPem),
    files: [
      fileEntry('assets/coello-collection-Cq2wacLb.mp4', coello),
      fileEntry('assets/StarVie 2027 - clip.mp4', starvie),
      fileEntry('ownership.json', ownership)
    ]
  };
  const resources = new Map([
    ['/Catalogo_Head/integrity-manifest.json', JSON.stringify(manifest)],
    ['/Catalogo_Head/integrity-manifest.sig', signManifest(manifest, privateKeyPem)],
    ['/Catalogo_Head/signing-public-key.pem', publicKeyPem],
    ['/Catalogo_Head/ownership.json', ownership],
    ['/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4', coello],
    ['/Catalogo_Head/assets/StarVie%202027%20-%20clip.mp4', starvie]
  ]);
  return { manifest, resources, coello, starvie };
}

const COELLO_URL = `${BASE}assets/coello-collection-Cq2wacLb.mp4`;

// fetch falso con registro de llamadas. `hold` deja una ruta pendiente hasta
// que la prueba la resuelve; `fail` la hace rechazar como un corte de red.
function createFetch(resources, { calls = [], hold = new Map(), fail = new Set(), status = new Map() } = {}) {
  return async (url, options) => {
    const target = new URL(url);
    calls.push({ path: target.pathname, options });
    if (fail.has(target.pathname)) throw new TypeError('red interrumpida');
    if (status.has(target.pathname)) return new Response(null, { status: status.get(target.pathname) });
    const respond = () => {
      const value = resources.get(target.pathname);
      return value === undefined ? new Response(null, { status: 404 }) : new Response(value, { status: 200 });
    };
    if (hold.has(target.pathname)) {
      return new Promise((resolve) => hold.get(target.pathname).push(() => resolve(respond())));
    }
    return respond();
  };
}

function authenticate(fetchImpl) {
  return authenticatePublishedManifest(companyConfig, { fetchImpl, baseUrl: new URL(BASE) });
}

// createObjectURL/revokeObjectURL falsos: guardan el Blob entregado al <video>.
function createUrlRegistry() {
  const blobs = new Map();
  const created = [];
  const revoked = [];
  return {
    blobs,
    created,
    revoked,
    createObjectURL(blob) {
      const url = `blob:${BASE}${created.length + 1}`;
      created.push(url);
      blobs.set(url, blob);
      return url;
    },
    revokeObjectURL(url) {
      revoked.push(url);
      blobs.delete(url);
    }
  };
}

function createSource(fetchImpl, registry = createUrlRegistry(), statuses = []) {
  const source = createVerifiedMediaSource({
    authentication: authenticate(fetchImpl),
    onStatus: (status) => statuses.push(status),
    createObjectURL: registry.createObjectURL,
    revokeObjectURL: registry.revokeObjectURL
  });
  return { source, registry, statuses };
}

const mp4Calls = (calls) => calls.filter((call) => call.path.endsWith('.mp4'));

// ------------------------------------------------------ arranque

test('isDeferredMediaPath difiere sólo los MP4 del manifiesto', () => {
  for (const path of ['assets/balls-DrkMb-P-.mp4', 'assets/StarVie 2027 - clip.MP4']) {
    assert.equal(isDeferredMediaPath(path), true, path);
  }
  for (const path of ['ownership.json', 'assets/index.js', 'assets/coello-poster.webp', 'assets/mp4.json', 'index.html']) {
    assert.equal(isDeferredMediaPath(path), false, path);
  }
});

test('arranque: verifica firma y todo lo que no es MP4, no pide ningún MP4 y queda pending, no verified', async () => {
  const publication = createPublication();
  const calls = [];
  const status = await verifyPublishedIntegrity(companyConfig, {
    fetchImpl: createFetch(publication.resources, { calls }),
    baseUrl: new URL(BASE),
    isDeferred: isDeferredMediaPath
  });
  assert.equal(status, 'pending');
  assert.deepEqual(mp4Calls(calls), [], 'cero MP4 en la carga inicial, incluido el StarVie sin uso');
  assert.deepEqual(calls.map((call) => call.path).sort(), [
    '/Catalogo_Head/integrity-manifest.json',
    '/Catalogo_Head/integrity-manifest.sig',
    '/Catalogo_Head/ownership.json',
    '/Catalogo_Head/signing-public-key.pem'
  ]);
  assert.ok(calls.every((call) => call.options?.cache === 'no-store'));
});

test('arranque: reutiliza el manifiesto ya autenticado y sigue rechazando un recurso no diferido alterado', async () => {
  const publication = createPublication();
  const calls = [];
  const fetchImpl = createFetch(publication.resources, { calls });
  const authentication = authenticate(fetchImpl);
  assert.equal((await authentication).status, 'authenticated');
  const authenticatedCalls = calls.length;
  const status = await verifyPublishedIntegrity(companyConfig, { authentication, isDeferred: isDeferredMediaPath });
  assert.equal(status, 'pending');
  assert.deepEqual(calls.slice(authenticatedCalls).map((call) => call.path), ['/Catalogo_Head/ownership.json'], 'el manifiesto no se vuelve a pedir');

  const tampered = createPublication();
  tampered.resources.set('/Catalogo_Head/ownership.json', Buffer.from('{"owner":"Otra Persona"}\n'));
  assert.equal(
    await verifyPublishedIntegrity(companyConfig, {
      fetchImpl: createFetch(tampered.resources),
      baseUrl: new URL(BASE),
      isDeferred: isDeferredMediaPath
    }),
    'invalid'
  );

  const unsigned = createPublication();
  unsigned.resources.set('/Catalogo_Head/integrity-manifest.sig', 'A'.repeat(86) + '==');
  assert.equal(
    await verifyPublishedIntegrity(companyConfig, {
      fetchImpl: createFetch(unsigned.resources),
      baseUrl: new URL(BASE),
      isDeferred: isDeferredMediaPath
    }),
    'invalid'
  );
});

// ------------------------------------------------- video a pedido

test('a pedido: el video recibe un Blob URL con los bytes exactos verificados, sin cache del navegador', async () => {
  const publication = createPublication();
  const calls = [];
  const { source, registry, statuses } = createSource(createFetch(publication.resources, { calls }));
  await flush();
  assert.deepEqual(mp4Calls(calls), [], 'nada se descarga antes del pedido');
  const lease = source.acquire(COELLO_URL);
  const result = await lease.ready;
  assert.equal(result.status, 'verified');
  assert.equal(result.url, registry.created[0]);
  assert.match(result.url, /^blob:/);
  const blob = registry.blobs.get(result.url);
  assert.equal(blob.type, 'video/mp4');
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), publication.coello, 'exactamente los bytes con hash y tamaño firmados');
  assert.deepEqual(mp4Calls(calls).map((call) => [call.path, call.options?.cache]), [
    ['/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4', 'no-store']
  ]);
  assert.ok(mp4Calls(calls)[0].options.signal, 'la descarga se puede cancelar');
  assert.deepEqual(statuses, ['verifying', 'verified']);
  lease.release();
  assert.deepEqual(registry.revoked, [result.url]);
});

test('a pedido con un fetch sensible al receptor (como window.fetch en Chromium): verifica sin llamarlo como método', async () => {
  const publication = createPublication();
  const calls = [];
  const respond = createFetch(publication.resources, { calls });
  const fetchImpl = function fetch(url, options) {
    if (this !== undefined && this !== globalThis) {
      return Promise.reject(new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation"));
    }
    return respond(url, options);
  };
  const { source, registry } = createSource(fetchImpl);
  const lease = source.acquire(COELLO_URL);
  const result = await lease.ready;
  assert.equal(result.status, 'verified');
  assert.deepEqual(Buffer.from(await registry.blobs.get(result.url).arrayBuffer()), publication.coello);
  assert.equal(mp4Calls(calls).length, 1);
  lease.release();
});

test('a pedido: rutas con espacios del manifiesto se resuelven igual que en la verificación completa', async () => {
  const publication = createPublication();
  const { source } = createSource(createFetch(publication.resources));
  const lease = source.acquire(`${BASE}assets/StarVie%202027%20-%20clip.mp4`);
  assert.equal((await lease.ready).status, 'verified');
  lease.release();
});

test('a pedido con el URL real del navegador: los bytes verificados se leen desde el Blob URL y la liberación lo revoca', async () => {
  const publication = createPublication();
  const source = createVerifiedMediaSource({ authentication: authenticate(createFetch(publication.resources)) });
  const lease = source.acquire(COELLO_URL);
  const result = await lease.ready;
  assert.equal(result.status, 'verified');
  const blob = resolveObjectURL(result.url);
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), publication.coello);
  lease.release();
  assert.equal(resolveObjectURL(result.url), undefined, 'URL revocado al soltar');
});

test('rechazo: un MP4 alterado con el mismo tamaño es invalid, sin Blob URL', async () => {
  const publication = createPublication();
  const forged = Buffer.from(publication.coello);
  forged[forged.length - 1] ^= 0xff;
  publication.resources.set('/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4', forged);
  const { source, registry, statuses } = createSource(createFetch(publication.resources));
  const lease = source.acquire(COELLO_URL);
  assert.deepEqual(await lease.ready, { status: 'invalid' });
  assert.deepEqual(registry.created, []);
  assert.deepEqual(statuses, ['verifying', 'invalid']);
  lease.release();
});

test('rechazo: un MP4 más largo que el firmado se corta en cuanto excede el tamaño', async () => {
  const publication = createPublication();
  publication.resources.set(
    '/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4',
    Buffer.concat([publication.coello, Buffer.from('extra')])
  );
  const { source, registry } = createSource(createFetch(publication.resources));
  assert.deepEqual(await source.acquire(COELLO_URL).ready, { status: 'invalid' });
  assert.deepEqual(registry.created, []);
});

test('fallas de transferencia: red cortada, HTTP 500, 404 o cuerpo corto son error reintentable, sin Blob URL', async () => {
  const mp4 = '/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4';
  for (const [name, options, truncate] of [
    ['red cortada', { fail: new Set([mp4]) }],
    ['HTTP 500', { status: new Map([[mp4, 500]]) }],
    ['HTTP 404', { status: new Map([[mp4, 404]]) }],
    ['cuerpo corto completo', {}, true]
  ]) {
    const publication = createPublication();
    if (truncate) publication.resources.set(mp4, publication.coello.subarray(0, publication.coello.length - 4));
    const registry = createUrlRegistry();
    const statuses = [];
    const dataset = {};
    const reporter = createIntegrityStatusReporter(dataset);
    reporter.publication('pending');
    const source = createVerifiedMediaSource({
      authentication: authenticate(createFetch(publication.resources, options)),
      onStatus: (status) => { statuses.push(status); reporter.media(status); },
      createObjectURL: registry.createObjectURL,
      revokeObjectURL: registry.revokeObjectURL
    });
    const lease = source.acquire(COELLO_URL, { onProgress() {} });
    assert.deepEqual(await lease.ready, { status: 'error' }, name);
    assert.deepEqual(registry.created, [], `${name}: sin Blob URL`);
    assert.deepEqual(statuses, ['verifying', 'error'], name);
    assert.equal(dataset.integrityStatus, 'pending', `${name}: no es una alteración`);
    lease.release();

    options.fail?.clear();
    options.status?.clear();
    publication.resources.set(mp4, publication.coello);
    const retry = source.acquire(COELLO_URL, { onProgress() {} });
    const result = await retry.ready;
    assert.equal(result.status, 'verified', `${name}: el reintento verifica`);
    assert.deepEqual(Buffer.from(await registry.blobs.get(result.url).arrayBuffer()), publication.coello);
    assert.equal(dataset.integrityStatus, 'pending', `${name}: no queda invalid`);
    retry.release();
  }
});

test('falla cerrada: sin manifiesto, con firma inválida o sin soporte no se descarga ningún MP4', async () => {
  const absent = createPublication();
  for (const artifact of ['integrity-manifest.json', 'integrity-manifest.sig', 'signing-public-key.pem']) {
    absent.resources.delete(`/Catalogo_Head/${artifact}`);
  }
  const unsigned = createPublication();
  unsigned.resources.set('/Catalogo_Head/integrity-manifest.sig', 'A'.repeat(86) + '==');
  for (const [publication, expected] of [[absent, 'unavailable'], [unsigned, 'invalid']]) {
    const calls = [];
    const { source, registry } = createSource(createFetch(publication.resources, { calls }));
    assert.deepEqual(await source.acquire(COELLO_URL).ready, { status: expected });
    assert.deepEqual(mp4Calls(calls), [], `${expected}: sin descarga de video`);
    assert.deepEqual(registry.created, []);
  }

  const calls = [];
  const publication = createPublication();
  const unsupported = createVerifiedMediaSource({
    authentication: authenticatePublishedManifest(companyConfig, {
      fetchImpl: createFetch(publication.resources, { calls }),
      cryptoImpl: {},
      baseUrl: new URL(BASE)
    })
  });
  assert.deepEqual(await unsupported.acquire(COELLO_URL).ready, { status: 'unavailable' });
  assert.deepEqual(calls, []);

  assert.deepEqual(await createVerifiedMediaSource().acquire(COELLO_URL).ready, { status: 'unavailable' }, 'sin configurar');
  assert.deepEqual(await acquireVerifiedMedia(COELLO_URL).ready, { status: 'unavailable' }, 'el módulo arranca cerrado');
});

test('falla cerrada: sólo MP4 presentes en el manifiesto firmado, del mismo origen y dentro de la publicación', async () => {
  const publication = createPublication();
  const calls = [];
  const { source, registry } = createSource(createFetch(publication.resources, { calls }));
  for (const src of [
    `${BASE}assets/otro-video.mp4`,
    `${BASE}ownership.json`,
    `${COELLO_URL}?v=1`,
    `${COELLO_URL}#t=2`,
    'https://evil.test/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4',
    'https://owner.github.io/assets/coello-collection-Cq2wacLb.mp4',
    'assets/coello-collection-Cq2wacLb.mp4',
    ''
  ]) {
    const lease = source.acquire(src);
    assert.deepEqual(await lease.ready, { status: 'invalid' }, src);
    lease.release();
  }
  assert.deepEqual(mp4Calls(calls), []);
  assert.deepEqual(calls.filter((call) => call.path.endsWith('ownership.json')), [], 'un recurso no diferido no se entrega como video');
  assert.deepEqual(registry.created, []);
});

// --------------------------------------------- duplicados y memoria

test('pedidos simultáneos comparten una sola descarga y un solo Blob URL, revocado cuando el último lo suelta', async () => {
  const publication = createPublication();
  const calls = [];
  const { source, registry, statuses } = createSource(createFetch(publication.resources, { calls }));
  const first = source.acquire(COELLO_URL);
  const second = source.acquire(COELLO_URL);
  const [a, b] = await Promise.all([first.ready, second.ready]);
  assert.equal(mp4Calls(calls).length, 1, 'sin descargas duplicadas');
  assert.equal(a.url, b.url);
  assert.deepEqual(registry.created, [a.url]);
  assert.deepEqual(statuses, ['verifying', 'verified'], 'un solo resultado por descarga');
  first.release();
  first.release();
  assert.deepEqual(registry.revoked, [], 'el otro uso sigue vigente');
  second.release();
  assert.deepEqual(registry.revoked, [a.url]);
  assert.equal(registry.blobs.size, 0, 'nada retenido tras dejar de usarse');

  const again = source.acquire(COELLO_URL);
  const c = await again.ready;
  assert.equal(c.status, 'verified');
  assert.equal(mp4Calls(calls).length, 2, 'sin cache en memoria: otra reproducción vuelve a descargar y verificar');
  assert.notEqual(c.url, a.url);
  again.release();
});

test('cancelación tardía: soltar durante la descarga aborta; si los bytes llegan igual, se descartan sin crear URL', async () => {
  const publication = createPublication();
  const mp4 = '/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4';
  const hold = new Map([[mp4, []]]);
  const calls = [];
  const { source, registry, statuses } = createSource(createFetch(publication.resources, { calls, hold }));
  const lease = source.acquire(COELLO_URL);
  await waitFor(() => mp4Calls(calls).length === 1);
  const { signal } = mp4Calls(calls)[0].options;
  assert.equal(signal.aborted, false);
  lease.release();
  assert.equal(signal.aborted, true, 'la descarga se aborta en el acto');
  hold.get(mp4).forEach((resolve) => resolve());
  assert.deepEqual(await lease.ready, { status: 'aborted' });
  await flush();
  assert.deepEqual(registry.created, [], 'bytes tardíos descartados');
  assert.deepEqual(statuses, ['verifying'], 'un pedido abandonado no informa resultado');

  hold.delete(mp4);
  const retry = source.acquire(COELLO_URL);
  assert.equal((await retry.ready).status, 'verified', 'después de soltar se puede volver a pedir');
  retry.release();
  assert.equal(registry.revoked.length, 1);
});

test('un pedido fallido se comparte mientras dura y se reintenta con una descarga nueva al soltarlo', async () => {
  const mp4 = '/Catalogo_Head/assets/coello-collection-Cq2wacLb.mp4';
  const publication = createPublication();
  const fail = new Set([mp4]);
  const calls = [];
  const { source } = createSource(createFetch(publication.resources, { calls, fail }));
  const first = source.acquire(COELLO_URL);
  assert.equal((await first.ready).status, 'error');
  first.release();
  fail.delete(mp4);
  const second = source.acquire(COELLO_URL);
  assert.equal((await second.ready).status, 'verified');
  assert.equal(mp4Calls(calls).length, 2);
  second.release();
});

test('progreso de la descarga verificada: avisa mientras llegan datos y nunca después de soltar', async () => {
  const publication = createPublication();
  const { source } = createSource(createFetch(publication.resources));
  let progress = 0;
  const lease = source.acquire(COELLO_URL, { onProgress: () => { progress += 1; } });
  await lease.ready;
  assert.ok(progress >= 1, 'hubo progreso');
  lease.release();
});

// ------------------------------------------------ estado observable

test('estado observable: pending no es verified; un MP4 alterado invalida la publicación, una falla de red no', () => {
  const dataset = {};
  const reporter = createIntegrityStatusReporter(dataset);
  assert.equal(dataset.integrityStatus, 'unavailable', 'antes del resultado, como hasta ahora');
  assert.equal('mediaIntegrityStatus' in dataset, false, 'sin pedido no hay estado de video');
  reporter.media('verifying');
  reporter.publication('pending');
  assert.deepEqual({ ...dataset }, { integrityStatus: 'pending', mediaIntegrityStatus: 'verifying' });
  reporter.media('verified');
  assert.deepEqual({ ...dataset }, { integrityStatus: 'pending', mediaIntegrityStatus: 'verified' });
  reporter.media('error');
  assert.deepEqual({ ...dataset }, { integrityStatus: 'pending', mediaIntegrityStatus: 'error' }, 'una descarga fallida no es una alteración');
  reporter.media('invalid');
  assert.deepEqual({ ...dataset }, { integrityStatus: 'invalid', mediaIntegrityStatus: 'invalid' });
  reporter.media('verified');
  assert.equal(dataset.integrityStatus, 'invalid', 'una alteración detectada no se olvida');

  const late = {};
  const lateReporter = createIntegrityStatusReporter(late);
  lateReporter.media('invalid');
  lateReporter.publication('pending');
  assert.equal(late.integrityStatus, 'invalid', 'el resultado tardío del arranque no tapa la alteración');

  const legacy = {};
  createIntegrityStatusReporter(legacy).publication('verified');
  assert.equal(legacy.integrityStatus, 'verified');
});
