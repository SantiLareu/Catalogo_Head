import { resolveProtectedUrl, verifyProtectedEntry } from './integrityVerifier.js';

// Videos de la portada verificados a pedido (head-2027-verified-pop-video).
// La verificación de arranque difiere los MP4 del manifiesto firmado: ninguno
// se descarga al cargar. Cuando el usuario pide un video, se descarga entero
// una vez, se compara con el hash y el tamaño firmados del mismo manifiesto
// autenticado al arrancar y el <video> recibe sólo un Blob URL hecho con esos
// bytes exactos. Pedidos simultáneos comparten la descarga; cuando el último
// uso lo suelta, la descarga se aborta o el URL se revoca, y nada queda en
// memoria: una reproducción posterior vuelve a descargar y verificar.

const DEFERRED_MEDIA_PATTERN = /\.mp4$/i;
const ABORTED = Object.freeze({ status: 'aborted' });
const FAILURE_STATUSES = new Set(['invalid', 'error', 'unavailable']);

export function isDeferredMediaPath(path) {
  return typeof path === 'string' && DEFERRED_MEDIA_PATTERN.test(path);
}

// `authentication`: promesa de authenticatePublishedManifest. Sin ella, o si
// falla, todo pedido falla cerrado. `onStatus` recibe `verifying` y luego el
// resultado (`verified`, `invalid`, `error` o `unavailable`) de cada descarga
// real; un pedido abandonado no informa resultado.
export function createVerifiedMediaSource({
  authentication,
  onStatus,
  createObjectURL = globalThis.URL?.createObjectURL?.bind(globalThis.URL),
  revokeObjectURL = globalThis.URL?.revokeObjectURL?.bind(globalThis.URL)
} = {}) {
  const records = new Map();

  const finish = (status) => {
    const result = FAILURE_STATUSES.has(status) ? status : 'error';
    onStatus?.(result);
    return Object.freeze({ status: result });
  };

  async function verify(record) {
    const published = await authentication;
    if (record.disposed) return ABORTED;
    if (published?.status !== 'authenticated') {
      return finish(published?.status === 'invalid' || published?.status === 'error' ? published.status : 'unavailable');
    }
    const entry = findDeferredEntry(published, record.key);
    if (!entry) return finish('invalid');
    if (typeof createObjectURL !== 'function' || typeof Blob !== 'function') return finish('unavailable');
    onStatus?.('verifying');
    const result = await verifyProtectedEntry(published, entry, {
      signal: record.controller?.signal,
      onProgress: () => record.listeners.forEach((listener) => listener()),
      // Un 404 o una descarga corta no prueban alteración: `error`, reintentable.
      incompleteTransferIsError: true
    });
    // Soltado mientras tanto: los bytes tardíos se descartan sin crear URL.
    if (record.disposed) return ABORTED;
    if (result.status !== 'verified') return finish(result.status);
    record.url = createObjectURL(new Blob([result.bytes], { type: 'video/mp4' }));
    onStatus?.('verified');
    return Object.freeze({ status: 'verified', url: record.url });
  }

  function dispose(record) {
    record.disposed = true;
    if (records.get(record.key) === record) records.delete(record.key);
    record.listeners.clear();
    record.controller?.abort();
    if (record.url) {
      revokeObjectURL?.(record.url);
      record.url = null;
    }
  }

  function acquire(src, { onProgress } = {}) {
    const key = toAbsoluteHref(src);
    if (!key) {
      return { ready: Promise.resolve(Object.freeze({ status: 'invalid' })), release() {} };
    }
    let record = records.get(key);
    if (!record) {
      record = {
        key,
        refs: 0,
        url: null,
        disposed: false,
        listeners: new Set(),
        controller: typeof AbortController === 'function' ? new AbortController() : null
      };
      records.set(key, record);
      const current = record;
      current.ready = verify(current).catch(() => (current.disposed ? ABORTED : finish('error')));
    }
    const owner = record;
    owner.refs += 1;
    const listener = onProgress ? () => onProgress() : null;
    if (listener) owner.listeners.add(listener);
    let released = false;
    return {
      ready: owner.ready.then((result) => (released ? ABORTED : result)),
      release() {
        if (released) return;
        released = true;
        if (listener) owner.listeners.delete(listener);
        owner.refs -= 1;
        if (owner.refs === 0) dispose(owner);
      }
    };
  }

  return { acquire };
}

// Sólo un MP4 diferido del manifiesto firmado cuyo URL protegido (mismo
// origen, dentro de la publicación) coincide exactamente con el pedido.
function findDeferredEntry(published, href) {
  for (const file of published.manifest.files) {
    if (!isDeferredMediaPath(file.path)) continue;
    let url;
    try {
      url = resolveProtectedUrl(file.path, published.publicationBase);
    } catch {
      continue;
    }
    if (url.href === href) return file;
  }
  return null;
}

function toAbsoluteHref(src) {
  if (typeof src !== 'string' || !src) return null;
  try {
    return new URL(src).href;
  } catch {
    return null;
  }
}

// Fuente usada por la portada. Arranca cerrada: hasta que main.jsx la
// configure con el manifiesto autenticado, todo pedido es `unavailable`.
let defaultSource = createVerifiedMediaSource();

export function configureVerifiedMedia(options) {
  defaultSource = createVerifiedMediaSource(options);
  return defaultSource;
}

export function acquireVerifiedMedia(src, options) {
  return defaultSource.acquire(src, options);
}

// Estado observable en el nodo raíz. `integrityStatus`: el resultado del
// arranque (`pending` mientras queden MP4 sin verificar); un MP4 alterado lo
// vuelve `invalid` para siempre. `mediaIntegrityStatus`: la última
// verificación a pedido (`verifying`, `verified`, `invalid`, `error`,
// `unavailable`).
export function createIntegrityStatusReporter(dataset) {
  let publicationStatus = 'unavailable';
  let tampered = false;
  const write = () => {
    dataset.integrityStatus = tampered ? 'invalid' : publicationStatus;
  };
  write();
  return {
    publication(status) {
      publicationStatus = status;
      write();
    },
    media(status) {
      dataset.mediaIntegrityStatus = status;
      if (status === 'invalid') tampered = true;
      write();
    }
  };
}
