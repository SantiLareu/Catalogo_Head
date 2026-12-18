import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const headerCssUrl = new URL(
  '../../src/styles/header.css',
  import.meta.url
);
const exportCssUrl = new URL(
  '../../src/styles/export.css',
  import.meta.url
);
const searchCssUrl = new URL(
  '../../src/styles/search.css',
  import.meta.url
);
const resetCssUrl = new URL('../../src/styles/reset.css', import.meta.url);
const responsiveCssUrl = new URL(
  '../../src/styles/responsive.css',
  import.meta.url
);
const headerJsxUrl = new URL(
  '../../src/components/layout/Header.jsx',
  import.meta.url
);

const headerCss = await readFile(headerCssUrl, 'utf8');
const exportCss = await readFile(exportCssUrl, 'utf8');
const searchCss = await readFile(searchCssUrl, 'utf8');
const resetCss = await readFile(resetCssUrl, 'utf8');
const responsiveCss = await readFile(responsiveCssUrl, 'utf8');
const headerJsx = await readFile(headerJsxUrl, 'utf8');

test('la columna de marca puede encogerse en mobile sin forzar overflow', () => {
  assert.match(
    headerCss,
    /grid-template-columns:minmax\(0,1fr\) auto/,
    'la grilla mobile del header debe usar minmax(0,1fr) para que brand ceda'
  );
  assert.match(
    headerCss,
    /\.top > \*\{min-width:0\}/,
    'los items de la grilla deben poder encogerse'
  );
});

test('el texto de marca trunca con ellipsis en vez de ensanchar la página', () => {
  assert.ok(
    headerCss.includes('text-overflow:ellipsis'),
    'brand-text debe truncar con ellipsis en mobile'
  );
});

test('exportar colapsa a solo icono en mobile chico y conserva texto en desktop', () => {
  assert.match(
    exportCss,
    /@media\(max-width:480px\)/,
    'debe existir breakpoint mobile chico para el botón export'
  );
  assert.match(
    exportCss,
    /\.export-button\{\s*width:44px/,
    'en mobile chico el botón export debe ser cuadrado táctil de 44px'
  );
  assert.match(
    exportCss,
    /\.export-button-short\{\s*display:none/,
    'en mobile chico se oculta el texto corto y queda solo el icono'
  );
  assert.ok(
    headerJsx.includes('className="export-button-full"'),
    'desktop debe conservar el texto completo Exportar a Excel'
  );
  assert.ok(
    headerJsx.includes('className="export-button-short"'),
    'tablet debe conservar el texto corto Excel'
  );
});

test('el botón export icon-only conserva su nombre accesible', () => {
  assert.ok(
    headerJsx.includes('aria-label="Exportar catálogo a Excel"'),
    'sin texto visible el botón necesita aria-label'
  );
});

test('el header mobile conserva hamburguesa, pedido y buscador', () => {
  assert.ok(headerJsx.includes('menu-toggle'), 'falta botón hamburguesa');
  assert.ok(headerJsx.includes('className="cart"'), 'falta botón Pedido');
  assert.ok(headerJsx.includes('<ProductSearch'), 'falta el buscador');
});

test('el buscador ocupa la segunda fila completa en mobile', () => {
  assert.match(
    searchCss,
    /grid-column:1 \/ -1/,
    'el buscador debe extenderse a todo el ancho en la segunda fila'
  );
});

// Contenido de cada bloque `@media(<query>){…}` de header.css, con llaves balanceadas.
function headerMedia(query) {
  const opener = `@media(${query}){`;
  const blocks = [];
  let from = headerCss.indexOf(opener);
  while (from !== -1) {
    let depth = 1;
    let index = from + opener.length;
    while (depth > 0 && index < headerCss.length) {
      if (headerCss[index] === '{') depth += 1;
      if (headerCss[index] === '}') depth -= 1;
      index += 1;
    }
    blocks.push(headerCss.slice(from + opener.length, index - 1));
    from = headerCss.indexOf(opener, index);
  }
  return blocks.join('\n');
}

test('el header de B cierra con la regla roja sin cambiar su altura de escritorio', () => {
  const top = headerCss.slice(headerCss.indexOf('.top{'), headerCss.indexOf('}', headerCss.indexOf('.top{')));
  assert.match(top, /height:72px/);
  assert.match(top, /border-bottom:2px solid var\(--a\)/);
  assert.match(top, /position:sticky/);
});

test('en tablet las acciones quedan en la primera fila y el buscador ocupa la segunda', () => {
  // Antes, entre 761 y 900 px las acciones caían bajo la marca y estiraban «Pedido».
  const tablet = headerMedia('max-width:900px');
  assert.match(tablet, /\.actions\{[^}]*grid-column:2;grid-row:1/);
  assert.match(tablet, /\.top > \.product-search\{[^}]*grid-column:1 \/ -1;grid-row:2/);
  assert.match(tablet, /\.top > \.product-search\{[^}]*max-width:none/);
});

test('en 360 px la marca entra completa y en menos queda el logo sin texto cortado', () => {
  const compact = headerMedia('max-width:374px');
  assert.match(compact, /\.brand-logo\{height:40px\}/);
  assert.match(compact, /\.actions\{gap:4px\}/);
  const tiny = headerMedia('max-width:359px');
  assert.match(tiny, /\.brand-text\{display:none\}/);
  assert.doesNotMatch(tiny, /\.brand-logo\{[^}]*display:none/);
  assert.doesNotMatch(tiny, /\.(?:cart|menu-toggle|export-button|actions)\{[^}]*display:none/);
  assert.ok(
    headerJsx.includes('aria-label="Ir al inicio"'),
    'la marca conserva su nombre accesible aunque el texto no se vea'
  );
});

test('el logo reserva su caja antes de cargar para no mover el buscador', async () => {
  // Sin dimensiones, al cargar el logo la marca y el buscador se corrían (CLS 0,0009 a 1440 px).
  const sharp = (await import('sharp')).default;
  const logo = await sharp(
    new URL('../../assets/Real_Step_logo.jpeg', import.meta.url).pathname
  ).metadata();
  assert.match(headerJsx, /className="brand-logo"/);
  assert.ok(headerJsx.includes(`width="${logo.width}"`), 'width debe ser el ancho real del logo');
  assert.ok(headerJsx.includes(`height="${logo.height}"`), 'height debe ser el alto real del logo');
  assert.match(headerCss, /\.brand-logo\{[^}]*width:auto;[^}]*height:64px/);
});

test('el overflow se corrige en origen, sin ocultarlo globalmente', () => {
  assert.doesNotMatch(
    resetCss,
    /overflow-x\s*:\s*hidden/,
    'reset.css no debe ocultar overflow horizontal global'
  );
  assert.doesNotMatch(
    responsiveCss,
    /overflow-x\s*:\s*hidden/,
    'responsive.css no debe ocultar overflow horizontal global'
  );
  assert.doesNotMatch(
    exportCss,
    /overflow-x\s*:\s*hidden/,
    'export.css no debe ocultar overflow horizontal global'
  );
  const headerOverflowX = headerCss.match(/overflow-x/g) ?? [];
  assert.equal(
    headerOverflowX.length,
    1,
    'header.css solo admite el overflow-x del panel del menú de categorías'
  );
  assert.ok(
    headerCss.includes('.category-menu-panel'),
    'el único overflow-x debe pertenecer al panel del menú'
  );
});
