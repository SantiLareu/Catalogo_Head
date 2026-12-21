import { useCallback, useEffect, useRef, useState } from 'react';
import {
  bootImpactFrameIntro,
  collectIntroNodes,
  getIntroBlocker,
  playImpactFrameIntro,
  readIntroEnvironment,
  releaseIntroCover
} from './heroIntro.js';

// Capa de la intro Impact Frame. La portada real ya está montada y usable
// debajo: la capa no recibe punteros, no atrapa el foco y se corta con
// cualquier input. Reutiliza la foto ya cargada de la portada.
// Si la intro puede reproducirse, el primer render pinta además un telón negro
// (su primer cuadro) sobre el catálogo, que sigue cargando debajo; se suelta al
// declinar, si no arranca o al terminar, y nunca vuelve.
function ImpactFrameIntro({ heroRef, titleRef, onActiveChange }) {
  const overlayRef = useRef(null);
  const coverRef = useRef(null);
  const skipRef = useRef(null);
  const stopRef = useRef(null);
  const [active, setActive] = useState(false);
  const [covered] = useState(() => getIntroBlocker(readIntroEnvironment()) === null);

  const play = useCallback(() => {
    let stop = null;
    try {
      const nodes = collectIntroNodes(overlayRef.current, heroRef.current, coverRef.current);
      stop = playImpactFrameIntro({
        nodes,
        onEnd: (reason) => {
          stopRef.current = null;
          if (reason === 'skip' && document.activeElement === skipRef.current) {
            titleRef.current?.focus({ preventScroll: true });
          }
          setActive(false);
          onActiveChange(false);
        }
      });
    } catch {
      stop = null;
    }
    if (stop) {
      stopRef.current = stop;
      setActive(true);
      onActiveChange(true);
    } else {
      releaseIntroCover(coverRef.current);
      onActiveChange(false);
    }
  }, [heroRef, titleRef, onActiveChange]);

  useEffect(() => {
    const img = heroRef.current?.querySelector('[data-intro-media] img');
    const cancelBoot = bootImpactFrameIntro({
      img,
      hash: window.location.hash,
      start: play,
      onDecline: () => {
        releaseIntroCover(coverRef.current);
        onActiveChange(false);
      }
    });
    return () => {
      cancelBoot();
      stopRef.current?.('unmount');
    };
  }, [heroRef, play, onActiveChange]);

  return (
    <>
      <div className="impact-intro-cover" ref={coverRef} aria-hidden="true" hidden={!covered} />
      <div className="impact-intro" ref={overlayRef} aria-hidden="true">
        <div className="impact-intro-bg" />
        <div className="impact-intro-frame">
          <img alt="" decoding="async" />
          <span className="impact-intro-light" />
        </div>
        <span className="impact-intro-shutter" data-shutter="top" />
        <span className="impact-intro-shutter" data-shutter="bottom" />
        <span className="impact-intro-shutter" data-shutter="left" />
        <span className="impact-intro-shutter" data-shutter="right" />
        <span className="impact-intro-runway" />
        <div className="impact-intro-stack">
          <span className="impact-intro-meta">Temporada 2027</span>
          <span className="impact-intro-type">
            <span>H</span>
            <span>E</span>
            <span>A</span>
            <span>D</span>
          </span>
          <span className="impact-intro-rule" />
        </div>
      </div>
      <button
        ref={skipRef}
        className="impact-intro-skip"
        type="button"
        data-intro-skip=""
        hidden={!active}
        onClick={() => stopRef.current?.('skip')}
      >
        Saltar intro <kbd aria-hidden="true">Esc</kbd>
      </button>
    </>
  );
}

export default ImpactFrameIntro;
