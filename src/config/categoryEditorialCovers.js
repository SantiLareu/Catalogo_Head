const validCoverModes = new Set(['replace', 'prepend']);
const validCoverImageFits = new Set(['cover', 'contain']);

export const categoryEditorialCovers = {
  'paletas-padel': {
    title: 'Paletas',
    subtitle: null,
    image: 'editorial/portada-paletas.webp',
    imageWidth: 1828,
    imageHeight: 860,
    imageAlt: '',
    mode: 'replace'
  },

  'paletas-padel-preventa-2026': {
    title: 'Preventa 2026',
    subtitle: null,
    image: 'editorial/ChatGPT Image 18 sept 2026, 05_00_36 p.m.png',
    imageWidth: 1536,
    imageHeight: 1024,
    imageAlt: '',
    mode: 'replace'
  },

  calzado: {
    title: 'Calzado',
    subtitle: null,
    image: 'editorial/zapatilla-head-motion-pro-padel-273614-7.jpg',
    imageWidth: 1000,
    imageHeight: 1000,
    imageAlt: '',
    mode: 'replace'
  },
  // Panorámicas entregadas (sin texto): fondo de extremo a extremo a su altura
  // natural; `contain` las muestra enteras, sin recortar productos.
  'calzado-2026-2027': {
    title: 'Calzado-2026/2027',
    subtitle: null,
    image: 'editorial/head-2027-calzado-cover.webp',
    imageWidth: 2098,
    imageHeight: 749,
    imageFit: 'contain',
    imageAlt: 'Cuatro zapatillas HEAD en exhibición sobre una cancha oscura',
    mode: 'replace'
  },
  'indumentaria-hombre': {
    title: 'Indumentaria Hombre',
    subtitle: null,
    image: 'editorial/indumentaria-hombre.jpeg',
    imageWidth: 1084,
    imageHeight: 916,
    imageAlt: '',
    mode: 'replace'
  },
  'indumentaria-dama': {
    title: 'Indumentaria Dama',
    subtitle: null,
    image: 'editorial/Screenshot 2026-08-05 110753.webp',
    imageWidth: 1007,
    imageHeight: 862,
    imageAlt: '',
    mode: 'replace'
  },
  'raquetas-squash': {
    title: 'Raquetas Squash',
    subtitle: null,
    image: null,
    imageAlt: '',
    mode: 'replace'
  },
  'raquetas-tenis': {
    title: 'Raquetas Tenis',
    subtitle: null,
    image: 'editorial/portada-tenis.webp',
    imageWidth: 1679,
    imageHeight: 937,
    imageAlt: '',
    mode: 'replace'
  },
  'bolsos-mochilas': {
    title: 'Bolsos',
    subtitle: null,
    image: 'editorial/portada-bolsos.webp',
    imageWidth: 1672,
    imageHeight: 941,
    imageAlt: '',
    mode: 'replace'
  },
  pelotas: {
    title: 'Pelotas',
    subtitle: null,
    image: 'editorial/portada-pelotas.webp',
    imageWidth: 1774,
    imageHeight: 887,
    imageAlt: '',
    mode: 'replace'
  },
  'pelotas-squash': {
    title: 'Pelotas Squash',
    subtitle: null,
    image: 'editorial/head-2027-squash-ball-cover.webp',
    imageWidth: 2032,
    imageHeight: 774,
    imageFit: 'contain',
    imageAlt: 'Pelota de squash HEAD Prime junto a su caja y su exhibidor',
    mode: 'replace'
  },
  ski: {
    title: 'Ski',
    subtitle: null,
    image: null,
    imageAlt: '',
    mode: 'replace'
  },
  pop: {
    title: 'Pop',
    subtitle: null,
    image: 'editorial/head-2027-pop-cover.webp',
    imageWidth: 2120,
    imageHeight: 742,
    imageFit: 'contain',
    imageAlt: 'Red, carro de pelotas, conos, discos y alfombra HEAD para la cancha',
    mode: 'replace'
  },
  snowboard: {
    title: 'Snowboard',
    subtitle: null,
    image: null,
    imageAlt: '',
    mode: 'replace'
  },
  'accesorios-medias': {
    title: 'Accesorios',
    subtitle: null,
    image: 'editorial/portada-accesorios.webp',
    imageWidth: 1959,
    imageHeight: 803,
    imageAlt: '',
    mode: 'prepend'
  }
};

export function resolveEditorialImageUrl(image, baseUrl = document.baseURI) {
  if (image == null) return null;
  if (typeof image !== 'string' || image.trim() === '') {
    throw new TypeError('La imagen editorial debe ser una ruta pública relativa.');
  }
  if (/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(image)) {
    throw new TypeError('La imagen editorial debe ser relativa a la base de publicación.');
  }
  return new URL(image, baseUrl).href;
}

export function assertEditorialCoverMode(mode, categoryId = 'desconocida') {
  if (!validCoverModes.has(mode)) {
    throw new TypeError(
      `Modo de portada editorial inválido para "${categoryId}": ${mode}`
    );
  }
  return mode;
}

export function assertEditorialCoverImageFit(fit, categoryId = 'desconocida') {
  if (fit == null) return fit;
  if (!validCoverImageFits.has(fit)) {
    throw new TypeError(
      `Ajuste de imagen editorial inválido para "${categoryId}": ${fit}`
    );
  }
  return fit;
}

export function getCategoryEditorialCover(categoryId, baseUrl) {
  const cover = categoryEditorialCovers[categoryId] || null;
  if (!cover) return null;
  assertEditorialCoverMode(cover.mode, categoryId);
  assertEditorialCoverImageFit(cover.imageFit, categoryId);
  return {
    ...cover,
    image: resolveEditorialImageUrl(cover.image, baseUrl)
  };
}
