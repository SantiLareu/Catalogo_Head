import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { companyConfig } from '../../config/company.js';
import useCart from '../../hooks/useCart.js';
import { getCatalogTargetIds, scrollToHashTarget } from '../../utils/navigation.js';
import ImpactFrameIntro from './ImpactFrameIntro.jsx';
import PromoInlineVideo, { PlayIcon, SoundToggle } from './PromoInlineVideo.jsx';
import { getIntroBlocker, readIntroEnvironment } from './heroIntro.js';
import { playVideo, setVideoSound, startInlineVideo } from './heroPromoMedia.js';
import {
  HERO_VIDEO_AUTOSTART_MS,
  carouselReducer,
  createCarouselState,
  getAutoplayDelay,
  getInlineVideoPlan,
  getSlideHref,
  heroSlides,
  scheduleAutoplay
} from './heroSlides.js';

// Mobile: la foto ocupa el ancho; desktop: la columna derecha (7/12) con
// recorte cover sobre un recuadro más alto que 16:9.
const HERO_IMAGE_SIZES = '(max-width: 768px) 100vw, 70vw';
const SWIPE_MIN_PX = 48;

// Ahorro de datos del navegador (Network Information API, donde exista): con
// él los videos de la portada esperan el pedido del usuario.
function readSaveData() {
  return typeof navigator !== 'undefined' && navigator.connection?.saveData === true;
}

function initCarousel(slides) {
  const environment = readIntroEnvironment(window, document);
  return createCarouselState({
    titles: slides.map((slide) => slide.title),
    reducedMotion: environment.reducedMotion,
    saveData: readSaveData(),
    // Mientras la intro de carga pueda reproducirse, el carrusel espera.
    introActive: getIntroBlocker(environment) === null,
    videoKinds: slides.map((slide) => slide.video?.kind ?? null)
  });
}

function PauseIcon() {
  return (
    <svg className="hero-play-icon" viewBox="0 0 10 12" width="10" height="12" aria-hidden="true" focusable="false">
      <path d="M0 0H3.5V12H0ZM6.5 0H10V12H6.5Z" fill="currentColor" />
    </svg>
  );
}

function Hero() {
  const { activeCatalog } = useCart();
  const validTargetIds = getCatalogTargetIds(
    Array.isArray(activeCatalog.categories) ? activeCatalog.categories : [],
    Array.isArray(activeCatalog.products) ? activeCatalog.products : []
  );
  const [carousel, dispatch] = useReducer(carouselReducer, heroSlides, initCarousel);
  const sectionRef = useRef(null);
  const titleRef = useRef(null);
  const firstImageRef = useRef(null);
  const swipeRef = useRef(null);
  const inlineVideoRef = useRef(null);
  const inlineControlRef = useRef(null);
  const autoplayDelay = getAutoplayDelay(carousel);
  const videoPlan = getInlineVideoPlan(carousel);
  const slideCount = heroSlides.length;
  const activeSlide = heroSlides[carousel.index];
  const activeHref = getSlideHref(activeSlide, validTargetIds);
  const activeVideoSrc = activeSlide.video?.src ?? null;

  // Un único temporizador por escena: se reinicia con cada cambio de escena o
  // de plazo (por ejemplo, al pausarse o trabarse un video) y se cancela
  // mientras la rotación espera.
  useEffect(() => {
    if (autoplayDelay == null) return undefined;
    dispatch({ type: 'preload' });
    return scheduleAutoplay(autoplayDelay, () => dispatch({ type: 'auto' }));
  }, [autoplayDelay, carousel.index]);

  // Video de la escena activa (Coello, Balls y Speed, siempre silenciados al
  // arrancar; solos al entrar a su escena o a pedido del usuario): fuente
  // verificada (Blob URL de verifiedMedia.js) asignada sólo mientras el plan
  // lo monta; al desmontarse (escena, vista, pestaña, plazo, error, fin) se
  // libera en el mismo commit y se suelta la descarga o el URL. El sonido no
  // es dependencia: cambiarlo nunca reinicia ni vuelve a pedir. Un montaje
  // automático lleva el único plazo absoluto de 6 s, que vive en el
  // controlador (reloj monótono, comprobado también antes de asignar la
  // fuente); `autoPending` se lee sólo al montar: tomarlo a mano no remonta.
  useLayoutEffect(() => {
    if (!videoPlan.mount) return undefined;
    const session = videoPlan.session;
    const control = startInlineVideo(inlineVideoRef.current, {
      src: activeVideoSrc,
      autoStartMs: videoPlan.autoPending ? HERO_VIDEO_AUTOSTART_MS : null,
      onPlaying: () => dispatch({ type: 'video-playing', session }),
      onPaused: () => dispatch({ type: 'video-paused', session }),
      onBlocked: () => dispatch({ type: 'video-blocked', session }),
      onError: () => dispatch({ type: 'video-error', session }),
      onEnded: () => dispatch({ type: 'video-ended', session }),
      onStalled: () => dispatch({ type: 'video-stalled', session }),
      onExpired: () => dispatch({ type: 'video-timeout', session }),
      onSoundChange: (value) => dispatch({ type: 'video-sound', session, value })
    });
    inlineControlRef.current = control;
    return () => {
      inlineControlRef.current = null;
      control();
    };
  }, [videoPlan.mount, videoPlan.session, activeVideoSrc]);

  useEffect(() => {
    const section = sectionRef.current;
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
        ([entry]) => dispatch({ type: 'in-view', value: entry.intersectionRatio >= 0.5 }),
        { threshold: [0, 0.5, 1] }
      )
      : null;
    if (section) observer?.observe(section);

    const onVisibility = () =>
      dispatch({ type: 'page-visible', value: document.visibilityState !== 'hidden' });
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMotion = (event) => dispatch({ type: 'reduced-motion', value: event.matches });
    motionQuery?.addEventListener?.('change', onMotion);

    const connection = typeof navigator !== 'undefined' ? navigator.connection : null;
    const onConnection = () => dispatch({ type: 'save-data', value: readSaveData() });
    connection?.addEventListener?.('change', onConnection);

    if (firstImageRef.current?.complete) dispatch({ type: 'hero-ready' });

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery?.removeEventListener?.('change', onMotion);
      connection?.removeEventListener?.('change', onConnection);
    };
  }, []);

  const handleIntroActive = useCallback((value) => {
    dispatch({ type: 'intro', value });
  }, []);

  const navigate = (event, href) => {
    event.preventDefault();
    scrollToHashTarget(href);
  };

  // «Reproducir video» de Speed y el botón del hueco de Coello y Balls: si el
  // autoplay se bloqueó o el usuario lo pausó, reproduce el mismo elemento
  // dentro del gesto; durante el arranque automático toma ese mismo montaje
  // (sin volver a descargar) y cancela su plazo ya, en el gesto, para que no
  // venza antes del pedido; si no (sin montar, terminado o con error), el
  // pedido monta un elemento nuevo y lo inicia, también silenciado.
  const playInline = () => {
    const video = inlineVideoRef.current;
    const { session } = videoPlan;
    const inPlace = videoPlan.mount && (carousel.videoStatus === 'blocked' || carousel.videoStatus === 'paused');
    inlineControlRef.current?.cancelAutoStart();
    dispatch({ type: 'video-request' });
    if (inPlace && video) {
      playVideo(video).catch(() => dispatch({ type: 'video-blocked', session }));
    }
  };

  // «Activar sonido»/«Silenciar video»: cambia sólo el silencio del elemento
  // activo, dentro del gesto; el rótulo sigue a su volumechange real.
  const toggleSound = () => setVideoSound(inlineVideoRef.current, !videoPlan.sound);

  // Foco de teclado en la acción propia de la escena: la escena espera
  // mientras dure, para que el destino no cambie bajo la tecla. El foco de un
  // toque o clic, el de las flechas o «Ver categorías» no retienen nada.
  const handleFocus = (event) => {
    let keyboard = false;
    if (event.target.closest('[data-scene-action]')) {
      try {
        keyboard = event.target.matches(':focus-visible');
      } catch {
        keyboard = false;
      }
    }
    dispatch({ type: 'action-focus', value: keyboard });
  };

  const handleBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      dispatch({ type: 'action-focus', value: false });
    }
  };

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' || event.target.closest('a, button, video')) return;
    swipeRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
      dispatch({ type: dx < 0 ? 'next' : 'prev', source: 'user' });
    }
  };

  // Acción de la escena, en la banda: enlace o el video de Speed (un único
  // botón que alterna, para no perder el foco). La `key` por escena hace que
  // un toque empezado en una escena nunca active la acción de la siguiente.
  // Coello y Balls ofrecen su video en el hueco junto al póster.
  let sceneAction = null;
  if (activeHref) {
    sceneAction = (
      <a
        key={activeSlide.id}
        className="hero-slide-link"
        href={activeHref}
        data-scene-action=""
        onClick={(event) => navigate(event, activeHref)}
      >
        {activeSlide.link.label} <span aria-hidden="true">→</span>
      </a>
    );
  } else if (activeSlide.video?.kind === 'inline') {
    sceneAction = (
      <button
        key={activeSlide.id}
        type="button"
        className="hero-slide-link"
        data-scene-action=""
        onClick={videoPlan.showPlay ? playInline : () => inlineVideoRef.current?.pause()}
      >
        {videoPlan.showPlay ? <PlayIcon /> : <PauseIcon />}{' '}
        {videoPlan.showPlay ? activeSlide.video.label : 'Pausar video'}
      </button>
    );
  }

  return (
    <>
      <ImpactFrameIntro
        heroRef={sectionRef}
        titleRef={titleRef}
        onActiveChange={handleIntroActive}
      />
      <section className="hero" id="inicio" ref={sectionRef}>
        <div
          className="hero-carousel"
          role="region"
          aria-roledescription="carrusel"
          aria-label="Portada: escenas con avance automático"
          onFocus={handleFocus}
          onBlur={handleBlur}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            swipeRef.current = null;
          }}
        >
          {/* Zona de foto: una foto por escena (o el video de Speed), sin nada
              encima; Coello y Balls suman su video al lado del póster. */}
          <div className="hero-stage">
            {heroSlides.map((slide, index) => {
              const isActive = index === carousel.index;
              const isFirst = index === 0;
              const isContain = slide.image.fit === 'contain';
              const isInline = slide.video?.kind === 'inline';
              const isPaired = slide.video?.kind === 'paired';
              const shouldLoad = carousel.loaded.includes(index);
              let mediaClass = isContain ? 'hero-media hero-media--contain' : 'hero-media';
              if (isPaired) mediaClass += ' hero-media--pair';
              const image = (
                <img
                  ref={isFirst ? firstImageRef : undefined}
                  className={isPaired ? 'hero-pair-poster' : undefined}
                  src={shouldLoad ? slide.image.src : undefined}
                  srcSet={shouldLoad ? slide.image.srcSet : undefined}
                  sizes={HERO_IMAGE_SIZES}
                  width={slide.image.width}
                  height={slide.image.height}
                  alt={slide.image.alt}
                  loading={isFirst ? 'eager' : 'lazy'}
                  fetchPriority={isFirst ? 'high' : 'low'}
                  decoding="async"
                  style={{
                    '--hero-position': slide.image.position,
                    '--hero-position-mobile': slide.image.mobilePosition
                  }}
                  onLoad={isFirst ? () => dispatch({ type: 'hero-ready' }) : undefined}
                  onError={isFirst ? () => dispatch({ type: 'hero-ready' }) : undefined}
                />
              );
              return (
                <div
                  key={slide.id}
                  className={`hero-slide${isActive ? ' is-active' : ''}`}
                  role="group"
                  aria-roledescription="diapositiva"
                  aria-label={`${index + 1} de ${slideCount}: ${slide.title}`}
                  aria-hidden={isActive ? undefined : 'true'}
                  inert={!isActive}
                >
                  <figure
                    className={mediaClass}
                    data-intro-media={isFirst ? '' : undefined}
                    data-focal={slide.focal ? slide.focal.join(',') : undefined}
                    style={isContain ? { '--hero-mat': slide.image.mat } : undefined}
                  >
                    {isPaired ? (
                      <div
                        className="hero-pair"
                        style={{
                          '--pair-poster-ratio': slide.image.width / slide.image.height,
                          '--pair-video-ratio': slide.video.width / slide.video.height
                        }}
                      >
                        {image}
                        <PromoInlineVideo
                          video={slide.video}
                          mounted={isActive && videoPlan.mount}
                          showPlay={isActive && videoPlan.showPlay}
                          session={videoPlan.session}
                          sound={isActive && videoPlan.sound}
                          videoRef={isActive ? inlineVideoRef : undefined}
                          onRequest={playInline}
                          onToggleSound={toggleSound}
                        />
                      </div>
                    ) : image}
                    {isInline && isActive && videoPlan.mount ? (
                      <video
                        key={videoPlan.session}
                        ref={inlineVideoRef}
                        className={videoPlan.started ? 'hero-video is-started' : 'hero-video'}
                        width={slide.video.width}
                        height={slide.video.height}
                        muted
                        playsInline
                        preload="metadata"
                        aria-hidden="true"
                        tabIndex={-1}
                      />
                    ) : null}
                  </figure>
                </div>
              );
            })}
          </div>

          {/* Banda editorial estable: título, escena actual, flechas y CTA. */}
          <div className="hero-copy">
            <p className="ey hero-ey" data-intro-fade="">
              {companyConfig.companyName.toUpperCase()} PRESENTA
            </p>
            <h1 ref={titleRef} tabIndex={-1}>
              <span className="sr-only">HEAD</span>
              <span className="hero-title" data-intro-title="" aria-hidden="true">
                <span>H</span>
                <span>E</span>
                <span>A</span>
                <span>D</span>
              </span>
            </h1>
            <span className="hero-runway" data-intro-runway="" aria-hidden="true" />
            <p className="hero-line" data-intro-fade="">Catálogo mayorista · Temporada 2027</p>
            <p className="hero-scene" data-intro-fade="">
              <span className="hero-tag">{activeSlide.credit}</span>
              <span className="hero-scene-actions">
                {sceneAction}
                {activeSlide.video?.kind === 'inline' && videoPlan.soundControl ? (
                  <SoundToggle on={videoPlan.sound} onToggle={toggleSound} />
                ) : null}
              </span>
            </p>
            <div className="hero-bar" data-intro-fade="">
              <div className="hero-controls">
                <button
                  type="button"
                  aria-label="Escena anterior"
                  aria-describedby="hero-autoplay-note"
                  onClick={() => dispatch({ type: 'prev', source: 'user' })}
                >
                  <span aria-hidden="true">‹</span>
                </button>
                <span className="hero-count" aria-hidden="true">
                  {carousel.index + 1} / {slideCount}
                </span>
                <button
                  type="button"
                  aria-label="Escena siguiente"
                  aria-describedby="hero-autoplay-note"
                  onClick={() => dispatch({ type: 'next', source: 'user' })}
                >
                  <span aria-hidden="true">›</span>
                </button>
              </div>
              <a
                className="hero-cta"
                href="#category-index"
                onClick={(event) => navigate(event, '#category-index')}
              >
                Ver categorías <span aria-hidden="true">↓</span>
              </a>
            </div>
            <p className="sr-only" id="hero-autoplay-note">
              Las escenas avanzan solas cada 3 segundos; mientras se reproduce un video, su escena espera a que termine. Los videos arrancan sin sonido; «Activar sonido» lo enciende sólo para ese video.
            </p>
            <p className="sr-only" aria-live="polite">{carousel.announcement}</p>
          </div>
        </div>
      </section>
    </>
  );
}

export default Hero;
