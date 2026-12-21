// Ciclo de vida de los videos promocionales (head-2027-pop T2). La fuente se
// asigna recién al reproducir y se quita al liberar: así ningún MP4 se pide en
// la carga inicial y salir de la escena, ocultar la pestaña o cerrar el modal
// libera decodificador y red en el acto.
// head-2027-verified-pop-video: en la portada la fuente nunca es la URL del
// MP4: es el Blob URL de los bytes verificados contra el manifiesto firmado
// (verifiedMedia.js). Si la verificación o la descarga fallan, avisa error y
// queda la portada estática.
import { acquireVerifiedMedia } from '../../security/verifiedMedia.js';

const NOOP = () => {};
// Control vacío del video de la portada (sin elemento o sin fuente).
const IDLE_INLINE_CONTROL = Object.assign(() => {}, { cancelAutoStart: NOOP });

// Sin reproducción ni datos nuevos durante este plazo, el arranque (o un
// trabón a mitad del video) se da por trabado: la escena vuelve a durar 3 s y
// un medio inalcanzable no cuelga la rotación. Mientras lleguen datos
// (`progress`), un arranque lento no se corta.
export const HERO_VIDEO_STALL_MS = 8000;

export function playVideo(video) {
  try {
    return Promise.resolve(video.play());
  } catch (error) {
    return Promise.reject(error);
  }
}

// pause + quitar src + load(): detiene el sonido y aborta la descarga.
export function releaseVideo(video) {
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

// Suena sólo sin silencio y con volumen: así el rótulo del botón coincide
// también con lo que el usuario cambie en los controles nativos.
export function isVideoAudible(video) {
  return Boolean(video) && !video.muted && video.volume > 0;
}

// «Activar sonido»/«Silenciar video»: cambia sólo el silencio del mismo
// elemento, dentro del gesto del usuario; no toca la fuente, no recarga ni
// reproduce. Con el volumen nativo en 0, activar el sonido lo devuelve.
export function setVideoSound(video, on) {
  if (!video) return;
  if (on && video.volume === 0) video.volume = 1;
  video.muted = !on;
}

// Video dentro del carrusel (Coello, Balls y Speed): silenciado e inline
// antes de asignar la fuente (requisito de autoplay); el sonido es una
// elección posterior del usuario para ese montaje (`onSoundChange`, con cada
// `volumechange`). Avisa con los eventos reales del elemento y nunca
// después de liberarlo, para que un video viejo no mueva una escena nueva.
// Distingue el rechazo de play() por política del navegador (`onBlocked`: el
// mismo elemento puede reproducir en un gesto) del fallo del archivo
// (`onError`: hace falta un elemento nuevo para reintentar). La pausa que
// acompaña al final no cuenta como pausa del usuario. `src` identifica el
// video; `acquire` (verifiedMedia.js) entrega el Blob URL verificado y la
// vigilancia de arranque cubre también su descarga, rearmada con su progreso.
// Arranque automático (`autoStartMs`): un único plazo absoluto sobre el reloj
// monótono (`now`, performance.now()), fijado al montar; el progreso no lo
// extiende. Se comprueba antes de asignar el Blob URL (y de play()) y ante un
// `playing` tardío, además de con su temporizador, porque el navegador puede
// demorar los callbacks. Vencido, suelta elemento y fuente y avisa
// `onExpired` una sola vez. Arrancar, bloquearse o fallar antes del plazo lo
// cierran; `cancelAutoStart()` (pedido del usuario) lo cancela sin remontar.
export function startInlineVideo(
  video,
  {
    src,
    acquire = acquireVerifiedMedia,
    onPlaying,
    onPaused,
    onBlocked,
    onError,
    onEnded,
    onStalled,
    onExpired,
    onSoundChange,
    autoStartMs = null,
    now = () => globalThis.performance.now(),
    stallMs = HERO_VIDEO_STALL_MS,
    timers = globalThis
  } = {}
) {
  if (!video || !src) return IDLE_INLINE_CONTROL;
  let live = true;
  let watchdog = null;
  let deadlineAt = autoStartMs == null ? null : now() + autoStartMs;
  let deadlineTimer = null;
  const closeAutoStart = () => {
    deadlineAt = null;
    if (deadlineTimer != null) timers.clearTimeout(deadlineTimer);
    deadlineTimer = null;
  };
  const autoStartExpired = () => deadlineAt != null && now() >= deadlineAt;
  const disarm = () => {
    if (watchdog != null) timers.clearTimeout(watchdog);
    watchdog = null;
  };
  const arm = () => {
    disarm();
    watchdog = timers.setTimeout(() => {
      watchdog = null;
      if (live) onStalled?.();
    }, stallMs);
  };
  const handlers = {
    play: arm,
    waiting: arm,
    progress: () => {
      if (watchdog != null) arm();
    },
    playing: () => {
      if (autoStartExpired()) {
        expire();
        return;
      }
      closeAutoStart();
      disarm();
      if (live) onPlaying?.();
    },
    pause: () => {
      disarm();
      if (live && !video.ended) onPaused?.();
    },
    ended: () => {
      disarm();
      if (live) onEnded?.();
    },
    error: () => {
      closeAutoStart();
      disarm();
      if (live) onError?.();
    },
    volumechange: () => {
      if (live) onSoundChange?.(isVideoAudible(video));
    }
  };
  Object.entries(handlers).forEach(([type, handler]) => video.addEventListener(type, handler));

  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  arm();
  const lease = acquire(src, {
    onProgress: () => {
      if (live && watchdog != null) arm();
    }
  });

  // Primero se quita el Blob URL del elemento; después se suelta la fuente,
  // que aborta la descarga o revoca el URL si ya nadie lo usa (una vez).
  let leaseHeld = true;
  const stop = () => {
    live = false;
    closeAutoStart();
    disarm();
    Object.entries(handlers).forEach(([type, handler]) => video.removeEventListener(type, handler));
    releaseVideo(video);
    if (leaseHeld) {
      leaseHeld = false;
      lease?.release?.();
    }
  };
  // Plazo vencido (temporizador o comprobación): el mismo cierre, una vez.
  function expire() {
    if (!live) return;
    stop();
    onExpired?.();
  }
  if (deadlineAt != null) {
    deadlineTimer = timers.setTimeout(() => {
      deadlineTimer = null;
      if (deadlineAt != null) expire();
    }, Math.max(0, deadlineAt - now()));
  }

  Promise.resolve(lease?.ready).then((result) => {
    if (!live) return;
    if (result?.status !== 'verified' || !result.url) {
      closeAutoStart();
      disarm();
      onError?.();
      return;
    }
    if (autoStartExpired()) {
      expire();
      return;
    }
    video.src = result.url;
    arm();
    playVideo(video).catch(() => {
      if (!live) return;
      closeAutoStart();
      disarm();
      (video.error ? onError : onBlocked)?.();
    });
  }, () => {
    if (!live) return;
    closeAutoStart();
    disarm();
    onError?.();
  });

  stop.cancelAutoStart = closeAutoStart;
  return stop;
}

// Video del modal: lo pidió el usuario, así que intenta reproducir con sonido.
// Si el navegador no lo permite, quedan los controles nativos.
export function startDialogVideo(video, { src } = {}) {
  if (!video || !src) return NOOP;
  video.src = src;
  playVideo(video).catch(NOOP);
  return () => releaseVideo(video);
}
