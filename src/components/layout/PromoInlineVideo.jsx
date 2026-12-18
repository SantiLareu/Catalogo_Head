import { useLayoutEffect, useRef } from 'react';

// SVG y no el glifo de reproducción, que iOS puede pintar como emoji.
export function PlayIcon() {
  return (
    <svg className="hero-play-icon" viewBox="0 0 10 12" width="10" height="12" aria-hidden="true" focusable="false">
      <path d="M0 0L10 6L0 12Z" fill="currentColor" />
    </svg>
  );
}

// Hueco del video de Coello y Balls, al lado de su póster (head-2027-pop-
// refinement T1). Reserva la proporción real del video desde el principio, así
// reproducir no mueve nada. Con la escena activa a la vista, el hueco monta el
// video con controles nativos y arranca solo, silenciado (la fuente la asigna
// Hero.jsx con startInlineVideo). Sin montar (movimiento reducido, fuera de
// vista, error) o con el autoplay bloqueado, ofrece «Ver campaña»/«Ver video»;
// si ese botón tenía el foco, el foco pasa al video que lo reemplaza. Con el
// video usable, «Activar sonido»/«Silenciar video» va en su esquina superior.
function PromoInlineVideo({ video, mounted, showPlay, session, sound, videoRef, onRequest, onToggleSound }) {
  const focusVideoRef = useRef(false);
  const { width, height, label, title } = video;
  const offerPlay = !mounted || showPlay;

  useLayoutEffect(() => {
    if (!mounted || offerPlay || !focusVideoRef.current) return;
    focusVideoRef.current = false;
    videoRef.current?.focus({ preventScroll: true });
  }, [mounted, offerPlay, session, videoRef]);

  return (
    <div className="hero-pair-video">
      <div className="hero-pair-frame" style={{ '--pair-video-ratio': width / height }}>
        {mounted ? (
          <video
            key={session}
            ref={videoRef}
            className="hero-pair-media"
            controls
            playsInline
            preload="none"
            width={width}
            height={height}
            aria-label={title}
          />
        ) : null}
        {mounted && !offerPlay ? (
          <SoundToggle className="hero-sound--pair" on={sound} onToggle={onToggleSound} />
        ) : null}
        {offerPlay ? (
          <button
            type="button"
            className="hero-pair-play"
            data-scene-action=""
            onClick={(event) => {
              focusVideoRef.current = document.activeElement === event.currentTarget;
              onRequest();
            }}
          >
            <span className="hero-pair-icon" aria-hidden="true">
              <PlayIcon />
            </span>
            <span>{label}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

function SoundIcon({ on }) {
  return (
    <svg className="hero-sound-icon" viewBox="0 0 18 16" width="18" height="16" aria-hidden="true" focusable="false">
      <path d="M1 5.5H4.5L9 1.5V14.5L4.5 10.5H1Z" fill="currentColor" />
      {on ? (
        <path d="M11.5 5.5A3.5 3.5 0 0 1 11.5 10.5M14 3A7 7 0 0 1 14 13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      ) : (
        <path d="M11.5 5.5L16.5 10.5M16.5 5.5L11.5 10.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      )}
    </svg>
  );
}

// «Activar sonido»/«Silenciar video» del video montado de la escena (Coello y
// Balls en su hueco, Speed en la banda). El nombre dice lo que hace el próximo
// toque; el ícono muestra el estado. El sonido lo cambia Hero.jsx sobre el
// mismo elemento, sin recargarlo, y el rótulo sigue al volumechange real.
export function SoundToggle({ on, onToggle, className }) {
  const label = on ? 'Silenciar video' : 'Activar sonido';
  return (
    <button
      type="button"
      className={className ? `hero-sound ${className}` : 'hero-sound'}
      aria-label={label}
      onClick={onToggle}
    >
      <SoundIcon on={on} />
    </button>
  );
}

export default PromoInlineVideo;
