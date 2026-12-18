import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useBodyScrollLock from '../../hooks/useBodyScrollLock.js';
import useFocusTrap from '../../hooks/useFocusTrap.js';
import { startDialogVideo } from './heroPromoMedia.js';

// Reproductor modal de los videos promocionales (head-2027-pop T2). Reutiliza
// la semántica de diálogo del proyecto (Lightbox, carrito): portal, #root
// inerte sin scroll de fondo, Escape y Tab atrapado, foco al cerrar sobre el
// botón exacto que lo abrió. Controles nativos de reproducción, sonido y
// pantalla completa; el video se pide al abrir y se libera al cerrar.
function PromoVideoDialog({ video, poster, title, onClose, originRef }) {
  const rootRef = useRef(null);
  const closeRef = useRef(null);
  const videoRef = useRef(null);
  const { src, width, height } = video;

  useBodyScrollLock(true);
  useFocusTrap(rootRef, true, onClose);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    return () => originRef.current?.focus({ preventScroll: true });
  }, [originRef]);

  // Layout effect: la liberación corre en el mismo commit del cierre, así el
  // sonido se corta en el acto.
  useLayoutEffect(() => startDialogVideo(videoRef.current, { src }), [src]);

  return createPortal(
    <div
      className="promo-video"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      ref={rootRef}
      tabIndex={-1}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        className="promo-video-close"
        type="button"
        aria-label="Cerrar video"
        onClick={onClose}
        ref={closeRef}
      >
        <span aria-hidden="true">×</span>
      </button>
      <div className="promo-video-frame" style={{ '--promo-aspect': width / height }}>
        <video
          ref={videoRef}
          className="promo-video-media"
          controls
          playsInline
          preload="none"
          poster={poster}
          width={width}
          height={height}
          tabIndex={0}
          aria-label={title}
        />
      </div>
    </div>,
    document.body
  );
}

export default PromoVideoDialog;
