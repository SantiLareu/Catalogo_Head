import { useEffect, useRef } from 'react';
import { useAnimate } from 'motion/react';
import {
  FLOW_BANDS,
  FLOW_SIDE_PATHS,
  FLOW_TRACES,
  FLOW_TRACKS,
  flowKeyframes,
  flowTrackOptions
} from './performanceFlowTracks.js';

const COMPACT = '(max-width: 768px)';
const REDUCE = '(prefers-reduced-motion: reduce)';

function FlowSide({ side }) {
  return (
    <div className={`f-side f-side--${side}`}>
      <svg className="f-paths" width="100%" height="100%" aria-hidden="true" focusable="false">
        {FLOW_SIDE_PATHS[side].map((path) => (
          <circle className={path.className} cx={path.cx} cy={path.cy} key={`${path.cx}`} r={path.r} />
        ))}
      </svg>
      {FLOW_TRACKS.filter((track) => track.side === side).map((track) => (track.track === 'swoosh' ? (
        <div
          className={track.className}
          data-track="swoosh"
          key={`${track.dur}-${track.ph}`}
          style={{
            '--ph': track.ph,
            '--a': track.a,
            left: track.left,
            top: track.top,
            width: track.width,
            height: track.height,
            transformOrigin: track.origin
          }}
        >
          <svg viewBox={`0 0 ${track.width} ${track.height}`} aria-hidden="true" focusable="false">
            <path d={track.path} />
          </svg>
        </div>
      ) : (
        <div className={track.className} data-track="ring" key={`ring-${track.ph}`} style={{ '--ph': track.ph, top: track.top }}>
          <svg viewBox="0 0 220 220" aria-hidden="true" focusable="false">
            <circle cx="110" cy="110" r="30" />
            <circle cx="110" cy="110" r="62" />
            <circle className="f-ring-outer" cx="110" cy="110" r="100" />
          </svg>
        </div>
      )))}
    </div>
  );
}

// Marcado del artboard, creado una sola vez: los cambios de pausa, vista o
// preferencia no vuelven a renderizar el SVG.
const FLOW_LAYER = (
  <>
    <svg className="f-ribbons" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="f-grad-ribbon" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".45" stopColor="#fff" stopOpacity=".95" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="f-grad-ribbon-shade" x1="0" y1="1" x2="1" y2="0">
          <stop className="f-shade" offset="0" stopOpacity="0" />
          <stop className="f-shade" offset=".5" />
          <stop className="f-shade" offset="1" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="f-grad-swoosh" x1="0" y1="0" x2="0" y2="1">
          <stop className="f-ink" offset="0" />
          <stop className="f-ink f-ink--end" offset="1" />
        </linearGradient>
        <linearGradient id="f-grad-swoosh-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff3028" />
          <stop offset="1" stopColor="#ff3028" stopOpacity="0" />
        </linearGradient>
      </defs>
      {FLOW_BANDS.map((band) => <path className={band.className} d={band.d} key={band.d} />)}
      {FLOW_TRACES.map((d) => <path className="f-trace" d={d} key={d} />)}
    </svg>
    <FlowSide side="l" />
    <FlowSide side="r" />
  </>
);

// Motor de Performance Flow (chunk diferido). React pinta el marcado una vez;
// useAnimate de Motion for React anima cada [data-track] con animaciones WAAPI
// nativas de transform/opacity, compuestas por el navegador. No hay bucle por
// frame ni estado de React: pausa, vista, pestaña oculta y movimiento reducido
// sólo pausan, reanudan o cancelan esas animaciones.
function PerformanceFlowMotion({ paused, reduced, sectionKey }) {
  const [scope, animate] = useAnimate();
  const engine = useRef(null);

  useEffect(() => {
    const stage = scope.current;
    const layer = stage.parentElement;
    const compact = window.matchMedia(COMPACT);
    const state = { paused: false, reduced: true, inView: false };
    let controls = [];

    function startTracks() {
      if (controls.length) return;
      const nodes = stage.querySelectorAll('[data-track]');
      if (nodes.length !== FLOW_TRACKS.length) return;
      for (let index = 0; index < nodes.length; index++) {
        const node = nodes[index];
        if (!node.getClientRects().length) continue; // oculta en este breakpoint
        const track = FLOW_TRACKS[index];
        const options = flowTrackOptions(track);
        const control = animate(node, flowKeyframes(track), options);
        control.time = track.ph * options.duration; // misma fase que la pose estática
        controls.push(control);
      }
    }
    function stopTracks() {
      for (const control of controls) {
        control.cancel(); // sin estilos en línea: vuelve la pose estática de CSS
        const index = scope.animations.indexOf(control);
        if (index >= 0) scope.animations.splice(index, 1);
      }
      controls = [];
    }
    // Un solo lugar decide si algo se mueve.
    function sync() {
      if (state.reduced) stopTracks();
      else startTracks();
      const live = !state.reduced && !state.paused && state.inView && !document.hidden;
      for (const control of controls) (live ? control.play() : control.pause());
      stage.dataset.playing = String(live);
      stage.dataset.motionPref = state.reduced ? 'reduce' : 'full';
    }

    const viewObserver = new IntersectionObserver((entries) => {
      state.inView = entries[entries.length - 1].isIntersecting;
      sync();
    });
    viewObserver.observe(layer);
    const onCompact = () => {
      // Sólo al cruzar el breakpoint: cambia el conjunto de pistas visibles.
      if (!controls.length) return;
      stopTracks();
      sync();
    };
    compact.addEventListener('change', onCompact);
    document.addEventListener('visibilitychange', sync);
    engine.current = {
      update(next) {
        Object.assign(state, next);
        sync();
      }
    };

    return () => {
      viewObserver.disconnect();
      compact.removeEventListener('change', onCompact);
      document.removeEventListener('visibilitychange', sync);
      stopTracks();
      engine.current = null;
    };
  }, [animate, scope]);

  useEffect(() => {
    engine.current.update({ paused, reduced });
  }, [paused, reduced]);

  // Acento de colección: la sección que cruza el centro de la vista. El primer
  // cambio y los de movimiento reducido son instantáneos.
  useEffect(() => {
    const stage = scope.current;
    const sections = stage.closest('#catalog-sections')
      .querySelectorAll(':scope > section.catalog-section[data-catalog-category]');
    let changes = 0;
    const setCategory = (category) => {
      if (!category || category === stage.dataset.activeCategory) return;
      const instant = changes === 0 || window.matchMedia(REDUCE).matches;
      changes++;
      if (instant) stage.dataset.catInstant = '';
      stage.dataset.activeCategory = category;
      if (instant) {
        void getComputedStyle(stage).opacity; // fija la identidad nueva sin transición
        delete stage.dataset.catInstant;
      }
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) setCategory(entry.target.dataset.catalogCategory);
      }
    }, { rootMargin: '-50% 0px -50% 0px' });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [scope, sectionKey]);

  return (
    <div className="performance-flow-stage" ref={scope}>
      {FLOW_LAYER}
    </div>
  );
}

export default PerformanceFlowMotion;
