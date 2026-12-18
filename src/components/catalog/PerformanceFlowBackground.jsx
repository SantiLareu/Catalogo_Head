import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import '../../styles/performance-flow.css';

function mediaStore(query) {
  return {
    subscribe(onChange) {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    read: () => window.matchMedia(query).matches
  };
}
const reducedMotion = mediaStore('(prefers-reduced-motion: reduce)');
const highContrast = mediaStore('(prefers-contrast: more), (forced-colors: active)');
const serverSnapshot = () => false;

function supportsFlow() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && 'IntersectionObserver' in window
    && typeof Element.prototype.animate === 'function';
}

// Performance Flow oscuro detrás de las fichas (head-2027-performance-flow-integration
// T2). La capa es decorativa (aria-hidden, sin eventos) y vive dentro de
// #catalog-sections; el motor con Motion llega en un chunk aparte recién cuando el
// catálogo está a medio viewport de entrar. Sin soporte, con contraste alto o si
// el chunk falla, la capa queda vacía y sigue el fondo estático de product.css.
// El control pausa y reanuda sólo la animación del fondo.
function PerformanceFlowBackground({ sectionKey }) {
  const layerRef = useRef(null);
  const [Flow, setFlow] = useState(null);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const reduced = useSyncExternalStore(reducedMotion.subscribe, reducedMotion.read, serverSnapshot);
  const contrastMore = useSyncExternalStore(highContrast.subscribe, highContrast.read, serverSnapshot);
  const supported = supportsFlow();
  const allowed = supported && !contrastMore && !failed;
  const active = Boolean(Flow) && allowed;
  const canPause = allowed && !reduced;
  let label = 'Pausar animación del fondo';
  if (!canPause) label = 'Animación del fondo desactivada';
  else if (paused) label = 'Reanudar animación del fondo';

  useEffect(() => {
    if (!allowed || Flow) return undefined;
    let cancelled = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      import('./PerformanceFlowMotion.jsx').then(
        (module) => {
          if (!cancelled) setFlow(() => module.default);
        },
        () => {
          if (!cancelled) setFailed(true);
        }
      );
    }, { rootMargin: '0px 0px 50% 0px' });
    observer.observe(layerRef.current);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [allowed, Flow]);

  return (
    <>
      <div className="performance-flow" aria-hidden="true" data-flow={active ? 'dark' : undefined} ref={layerRef}>
        {active ? <Flow paused={paused} reduced={reduced} sectionKey={sectionKey} /> : null}
      </div>
      <div className="performance-flow-controls">
        <button className="performance-flow-toggle" disabled={!canPause} onClick={() => setPaused((value) => !value)} type="button">
          {label}
        </button>
      </div>
    </>
  );
}

export default PerformanceFlowBackground;
