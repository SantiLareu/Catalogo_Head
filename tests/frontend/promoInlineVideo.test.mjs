// head-2027-pop-refinement T1 (S7, S8): en las escenas de Coello y Balls el
// póster original queda fijo y, a su lado, un hueco reservado con la medida
// del video ofrece «Ver campaña»/«Ver video». Al tocarlo, el mismo hueco monta
// el video con controles nativos; nada se pide antes. Pedido posterior: el
// video arranca solo y silenciado al entrar a la escena, con un botón de
// sonido propio («Activar sonido»/«Silenciar video») en el hueco y, en
// Speed, en la banda. Contrato en el código fuente (componente, integración
// en Hero.jsx y CSS del emparejado).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relativePath) => readFile(path.join(repoRoot, relativePath), 'utf8');

test('PromoInlineVideo: hueco con la medida del video; antes del pedido sólo un botón de reproducción con el texto de la campaña', async () => {
  const source = await read('src/components/layout/PromoInlineVideo.jsx');
  assert.match(source, /export default PromoInlineVideo/);
  assert.match(source, /export function PlayIcon\(/);
  assert.match(source, /className="hero-pair-video"/);
  assert.match(source, /style=\{\{ '--pair-video-ratio': width \/ height \}\}/, 'reserva la proporción real: sin salto al reproducir');
  const button = source.slice(source.indexOf('<button'), source.indexOf('</button>'));
  for (const attribute of [/type="button"/, /className="hero-pair-play"/, /data-scene-action=""/, /<PlayIcon \/>/, /\{label\}/]) {
    assert.match(button, attribute);
  }
  assert.match(source, /\{mounted \? \(\s*<video/, 'el video existe sólo con su montaje');
  assert.match(source, /const offerPlay = !mounted \|\| showPlay/, 'sin montar o bloqueado, el hueco ofrece reproducir');
  assert.match(source, /\{offerPlay \? \(\s*<button/);
});

test('PromoInlineVideo: botón de sonido propio sobre el video montado, con nombre que dice lo que hace y sin duplicarse con reproducir', async () => {
  const source = await read('src/components/layout/PromoInlineVideo.jsx');
  assert.match(source, /export function SoundToggle\(\{ on, onToggle, className \}\)/);
  assert.match(source, /const label = on \? 'Silenciar video' : 'Activar sonido'/);
  const toggle = source.slice(source.indexOf('export function SoundToggle'));
  const button = toggle.slice(toggle.indexOf('<button'), toggle.indexOf('</button>'));
  for (const attribute of [/type="button"/, /aria-label=\{label\}/, /onClick=\{onToggle\}/, /hero-sound/, /<SoundIcon on=\{on\} \/>/]) {
    assert.match(button, attribute);
  }
  assert.doesNotMatch(button, /aria-pressed|data-scene-action/, 'el nombre cambia; no es la acción de la escena');
  assert.match(source, /function SoundIcon\(\{ on \}\)[\s\S]*aria-hidden="true" focusable="false"/, 'SVG como el resto de los iconos');
  assert.match(
    source,
    /\{mounted && !offerPlay \? \(\s*<SoundToggle className="hero-sound--pair" on=\{sound\} onToggle=\{onToggleSound\} \/>/,
    'sólo con el video montado y usable'
  );
  assert.doesNotMatch(source, /\.muted\s*=|volume\s*=/, 'el sonido lo cambia Hero.jsx con setVideoSound');
});

test('PromoInlineVideo: el video pedido trae controles nativos, sin fuente en el HTML, sin póster duplicado ni bucle', async () => {
  const source = await read('src/components/layout/PromoInlineVideo.jsx');
  const video = source.slice(source.indexOf('<video'), source.indexOf('/>', source.indexOf('<video')));
  for (const attribute of [/key=\{session\}/, /ref=\{videoRef\}/, /\bcontrols\b/, /\bplaysInline\b/, /preload="none"/, /width=\{width\}/, /height=\{height\}/, /aria-label=\{title\}/]) {
    assert.match(video, attribute);
  }
  assert.doesNotMatch(video, /\bsrc=|\bposter=|autoPlay|\bmuted\b|\bloop\b|controlsList|aria-hidden/);
  assert.doesNotMatch(source, /new URL\(|\.mp4|dangerouslySetInnerHTML|https?:\/\//, 'la fuente llega por props desde heroSlides.js');
});

test('PromoInlineVideo: el foco sólo pasa al video cuando lo tenía su propio botón, que el video reemplaza', async () => {
  const source = await read('src/components/layout/PromoInlineVideo.jsx');
  assert.match(source, /focusVideoRef\.current = document\.activeElement === event\.currentTarget/);
  assert.match(source, /videoRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(source, /if \(!mounted \|\| offerPlay \|\| !focusVideoRef\.current\) return;/, 'también al reproducir en el mismo elemento');
  assert.match(source, /\[mounted, offerPlay, session, videoRef\]/);
  assert.equal((source.match(/\.focus\(/g) || []).length, 1, 'ningún otro movimiento de foco');
  assert.doesNotMatch(source, /scrollIntoView|scrollTo\(/);
});

test('Hero: Coello y Balls muestran póster y video lado a lado sólo en sus escenas; Speed conserva su miniatura', async () => {
  const hero = await read('src/components/layout/Hero.jsx');
  assert.match(hero, /const isPaired = slide\.video\?\.kind === 'paired'/);
  assert.match(hero, /hero-media--pair/);
  assert.match(hero, /className="hero-pair"/);
  assert.match(hero, /'--pair-poster-ratio': slide\.image\.width \/ slide\.image\.height/);
  const pair = hero.slice(hero.indexOf('<PromoInlineVideo'), hero.indexOf('/>', hero.indexOf('<PromoInlineVideo')));
  assert.match(pair, /mounted=\{isActive && videoPlan\.mount\}/);
  assert.match(pair, /showPlay=\{isActive && videoPlan\.showPlay\}/);
  assert.match(pair, /sound=\{isActive && videoPlan\.sound\}/);
  assert.match(pair, /videoRef=\{isActive \? inlineVideoRef : undefined\}/);
  assert.match(pair, /onRequest=\{playInline\}/, 'mismo arranque que Speed: en el mismo elemento si se bloqueó');
  assert.match(pair, /onToggleSound=\{toggleSound\}/);
  assert.doesNotMatch(hero, /requestVideo/);
});

test('Hero: el sonido cambia sólo el elemento activo; Speed suma su botón de sonido en la banda, junto a «Pausar video»', async () => {
  const hero = await read('src/components/layout/Hero.jsx');
  assert.match(hero, /import PromoInlineVideo, \{ PlayIcon, SoundToggle \} from '\.\/PromoInlineVideo\.jsx'/);
  assert.match(hero, /const toggleSound = \(\) => setVideoSound\(inlineVideoRef\.current, !videoPlan\.sound\)/);
  assert.match(hero, /import \{ playVideo, setVideoSound, startInlineVideo \} from '\.\/heroPromoMedia\.js'/);
  assert.match(
    hero,
    /activeSlide\.video\?\.kind === 'inline' && videoPlan\.soundControl \? \(\s*<SoundToggle on=\{videoPlan\.sound\} onToggle=\{toggleSound\} \/>/
  );
  assert.match(hero, /className="hero-scene-actions"/);
  assert.equal((hero.match(/<SoundToggle/g) || []).length, 1, 'un solo botón de sonido por escena');
  assert.equal((hero.match(/type: 'video-sound'/g) || []).length, 1, 'el rótulo sigue al volumechange del elemento, no al clic');
});

test('CSS: el emparejado entra entero en el marco de la escena, sin recortar ni estirar, con alto fijo entre escenas', async () => {
  const css = await read('src/styles/hero.css');
  assert.match(css, /\.hero-media--pair\{[^}]*container-type:size/, 'medidas del marco para el cálculo');
  const pair = css.slice(css.indexOf('@supports (width:1cqw)'));
  assert.match(pair, /--pair-poster-w:min\(/);
  assert.match(pair, /--pair-video-w:min\(/);
  assert.match(pair, /grid-template-columns:var\(--pair-poster-w\) var\(--pair-video-w\)/);
  assert.match(css, /\.hero-pair-poster\{[^}]*object-fit:contain/);
  assert.match(css, /\.hero-pair-frame\{[^}]*aspect-ratio:var\(--pair-video-ratio/);
  assert.match(css, /\.hero-pair-media\{[^}]*object-fit:contain/);
  assert.doesNotMatch(css.slice(css.indexOf('.hero-media--pair{'), css.indexOf('.hero-copy{')), /object-fit:cover|object-fit:fill/, 'sin recorte ni estiramiento');
  assert.match(css, /\.hero-pair-play\{[^}]*position:absolute/, 'el botón ocupa el hueco del video, no el póster');
});

test('CSS: el botón de sonido tiene 44 px de toque, foco visible y va en la esquina superior del video, lejos de los controles nativos', async () => {
  const css = await read('src/styles/hero.css');
  const base = css.match(/\.hero-sound\{([^}]*)\}/);
  assert.ok(base, 'regla .hero-sound');
  assert.match(base[1], /width:44px/);
  assert.match(base[1], /height:44px/);
  const pair = css.match(/\.hero-sound--pair\{([^}]*)\}/);
  assert.ok(pair, 'regla .hero-sound--pair');
  assert.match(pair[1], /position:absolute/);
  assert.match(pair[1], /top:/);
  assert.match(pair[1], /right:/);
  assert.match(css, /\.hero-scene-actions\{[^}]*display:flex/);
});
