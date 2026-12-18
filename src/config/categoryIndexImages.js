// Miniaturas del índice de categorías (T8, preview B — Evolution Performance).
// Sólo categorías principales. Cada imagen es un recorte de 112×80 (2× de la
// caja de 56×40) de la portada editorial de la propia categoría, o la foto real
// de un producto de esa categoría servida por el derivado de 200 px. Así el
// índice nunca pide las portadas ni los originales de tamaño completo.
// `?no-inline` deja cada recorte como archivo diferido en vez de base64 en el
// JS inicial. `source` documenta el original del que sale el recorte.
const calzado = new URL(
  '../../assets/editorial/head-2027/category-thumbnails/calzado-112x80.webp?no-inline',
  import.meta.url
).href;
const indumentaria = new URL(
  '../../assets/editorial/head-2027/category-thumbnails/indumentaria-112x80.webp?no-inline',
  import.meta.url
).href;
const accesorios = new URL(
  '../../assets/editorial/head-2027/category-thumbnails/accesorios-112x80.webp?no-inline',
  import.meta.url
).href;
const raquetasTenis = new URL(
  '../../assets/editorial/head-2027/category-thumbnails/raquetas-tenis-112x80.webp?no-inline',
  import.meta.url
).href;
const bolsosMochilas = new URL(
  '../../assets/editorial/head-2027/category-thumbnails/bolsos-mochilas-112x80.webp?no-inline',
  import.meta.url
).href;
const pelotas = new URL(
  '../../assets/editorial/head-2027/category-thumbnails/pelotas-112x80.webp?no-inline',
  import.meta.url
).href;
const paletasPadel = new URL(
  '../../assets/editorial/head-2027/category-thumbnails/paletas-padel-112x80.webp?no-inline',
  import.meta.url
).href;

export const categoryIndexImages = Object.freeze({
  calzado: {
    cover: calzado,
    source: 'public/editorial/zapatilla-head-motion-pro-padel-273614-7.jpg'
  },
  indumentaria: { cover: indumentaria, source: 'public/editorial/indumentaria-hombre.jpeg' },
  accesorios: { cover: accesorios, source: 'public/editorial/portada-accesorios.webp' },
  'raquetas-squash': {
    productImage:
      'assets/products/raqueta-squash/Presentation-210044_Radical_135_SB_2024_2_1776448469.jpg'
  },
  'raquetas-tenis': { cover: raquetasTenis, source: 'public/editorial/portada-tenis.webp' },
  'bolsos-mochilas': { cover: bolsosMochilas, source: 'public/editorial/portada-bolsos.webp' },
  pelotas: { cover: pelotas, source: 'public/editorial/portada-pelotas.webp' },
  'pelotas-squash': { productImage: 'assets/products/raqueta-squash/327791_1773839444.jpg' },
  ski: { productImage: 'assets/products/ski/jrs-4-5-gw-ca.webp' },
  pop: { productImage: 'assets/products/pop/287582 head ball tube_1778592280.jpg' },
  'paletas-padel': { cover: paletasPadel, source: 'public/editorial/portada-paletas.webp' }
});

// `resolveProductThumbnail(imagePath)` devuelve la URL del derivado chico de una
// foto de producto, o null; sin imagen, el índice muestra una caja vacía.
export function getCategoryIndexImage(categoryId, resolveProductThumbnail) {
  const entry = Object.hasOwn(categoryIndexImages, categoryId)
    ? categoryIndexImages[categoryId]
    : null;
  if (!entry) return null;
  if (entry.cover) return entry.cover;
  return resolveProductThumbnail(entry.productImage) || null;
}
