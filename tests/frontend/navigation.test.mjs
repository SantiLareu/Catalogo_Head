import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCatalogTargetIds,
  getProductTargetId,
  prioritizeCatalogTargetImages,
  resolveCatalogHash,
  scrollToHashTarget
} from '../../src/utils/navigation.js';

const categories = [
  {
    id: 'indumentaria',
    target: 'categoria-indumentaria',
    children: [{
      id: 'hombre',
      target: 'categoria-indumentaria-hombre'
    }]
  },
  {
    id: 'calzado',
    target: 'categoria-calzado',
    children: []
  }
];

const targets = getCatalogTargetIds(categories);

test('acceso sin hash se normaliza a inicio', () => {
  assert.equal(resolveCatalogHash('', targets), '#inicio');
});

test('hash válido se conserva literalmente', () => {
  assert.equal(resolveCatalogHash('#categoria-calzado', targets), '#categoria-calzado');
  assert.equal(
    resolveCatalogHash('#categoria-indumentaria-hombre', targets),
    '#categoria-indumentaria-hombre'
  );
  assert.equal(resolveCatalogHash('#contacto', targets), '#contacto');
});

test('productos se incorporan como destinos sin modificar sus IDs originales', () => {
  const productId = 'Vibe 2025 ';
  const target = getProductTargetId(productId);
  const productTargets = getCatalogTargetIds(categories, [{ id: productId }]);
  assert.equal(target, 'producto-Vibe_202025_20');
  assert.ok(productTargets.has(target));
  assert.equal(resolveCatalogHash(`#${target}`, productTargets), `#${target}`);
  assert.equal(productId, 'Vibe 2025 ');
});

test('hash inválido o corrupto vuelve a inicio', () => {
  assert.equal(resolveCatalogHash('#no-existe', targets), '#inicio');
  assert.equal(resolveCatalogHash('#%E0%A4%A', targets), '#inicio');
});

function createEditorialSection() {
  const cover = { loading: 'lazy', fetchPriority: 'auto' };
  const firstProduct = { loading: 'lazy', fetchPriority: 'auto' };
  const section = {
    querySelector(selector) {
      if (selector === '.category-editorial-cover-media img') return cover;
      if (selector === '.list .product:first-child .gallery-image--current') {
        return firstProduct;
      }
      return null;
    }
  };

  return { cover, firstProduct, section };
}

test('una categoría editorial prioriza sólo su portada y la primera ProductCard', () => {
  const { cover, firstProduct, section } = createEditorialSection();
  const documentTarget = { getElementById: () => section };

  assert.equal(
    prioritizeCatalogTargetImages('categoria-raquetas-tenis', documentTarget),
    2
  );
  assert.deepEqual(cover, { loading: 'eager', fetchPriority: 'high' });
  assert.deepEqual(firstProduct, { loading: 'eager', fetchPriority: 'high' });
});

test('Paletas conserva la misma prioridad selectiva del piloto', () => {
  const { cover, firstProduct, section } = createEditorialSection();
  const documentTarget = { getElementById: () => section };

  assert.equal(
    prioritizeCatalogTargetImages('categoria-paletas-padel', documentTarget),
    2
  );
  assert.equal(cover.loading, 'eager');
  assert.equal(firstProduct.fetchPriority, 'high');
});

function withNavigationDom({ hash = '#inicio', targets = {} } = {}, run) {
  const calls = { pushState: [], scrollIntoView: [] };
  const elements = new Map(
    Object.entries(targets).map(([id, querySelector]) => [id, {
      querySelector,
      scrollIntoView(options) {
        calls.scrollIntoView.push({ id, options });
      }
    }])
  );
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const location = { hash };

  globalThis.document = { getElementById: (id) => elements.get(id) ?? null };
  globalThis.window = {
    location,
    history: {
      pushState(_state, _title, url) {
        calls.pushState.push(url);
        location.hash = url;
      }
    }
  };

  try {
    return run(calls, location);
  } finally {
    for (const [name, descriptor] of [
      ['document', previousDocument],
      ['window', previousWindow]
    ]) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

test('la navegación interna salta al destino sin animación y registra el hash una vez', () => {
  const { cover, firstProduct, section } = createEditorialSection();

  withNavigationDom({
    targets: { 'categoria-paletas-padel': section.querySelector }
  }, (calls, location) => {
    assert.equal(scrollToHashTarget('#categoria-paletas-padel'), true);
    assert.deepEqual(calls.pushState, ['#categoria-paletas-padel']);
    assert.equal(location.hash, '#categoria-paletas-padel');
    assert.deepEqual(calls.scrollIntoView, [{
      id: 'categoria-paletas-padel',
      options: { behavior: 'instant' }
    }]);
  });

  assert.deepEqual(cover, { loading: 'eager', fetchPriority: 'high' });
  assert.deepEqual(firstProduct, { loading: 'eager', fetchPriority: 'high' });
});

test('un resultado de producto legacy salta al instante con su ID literal', () => {
  const target = getProductTargetId('Vibe 2025 ');

  withNavigationDom({ targets: { [target]: () => null } }, (calls) => {
    assert.equal(scrollToHashTarget(`#${target}`), true);
    assert.deepEqual(calls.pushState, ['#producto-Vibe_202025_20']);
    assert.deepEqual(calls.scrollIntoView, [{
      id: 'producto-Vibe_202025_20',
      options: { behavior: 'instant' }
    }]);
  });
});

test('hashchange y destino ya activo no duplican historial', () => {
  withNavigationDom({
    hash: '#contacto',
    targets: { contacto: () => null, inicio: () => null }
  }, (calls) => {
    assert.equal(scrollToHashTarget('#contacto'), true);
    assert.equal(scrollToHashTarget('#inicio', false), true);
    assert.deepEqual(calls.pushState, []);
    assert.deepEqual(calls.scrollIntoView, [
      { id: 'contacto', options: { behavior: 'instant' } },
      { id: 'inicio', options: { behavior: 'instant' } }
    ]);
  });
});

test('un comportamiento explícito y un destino inexistente conservan su contrato', () => {
  withNavigationDom({ targets: { inicio: () => null } }, (calls) => {
    assert.equal(scrollToHashTarget('#inicio', false, 'instant'), true);
    assert.equal(scrollToHashTarget('#no-existe'), false);
    assert.equal(scrollToHashTarget(''), false);
    assert.deepEqual(calls.pushState, []);
    assert.deepEqual(calls.scrollIntoView, [
      { id: 'inicio', options: { behavior: 'instant' } }
    ]);
  });
});

test('un destino sin portada conserva sus imágenes lazy', () => {
  const firstProduct = { loading: 'lazy', fetchPriority: 'auto' };
  const documentTarget = {
    getElementById: () => ({
      querySelector(selector) {
        return selector.includes('category-editorial-cover') ? null : firstProduct;
      }
    })
  };

  assert.equal(
    prioritizeCatalogTargetImages('categoria-raquetas-squash', documentTarget),
    0
  );
  assert.deepEqual(firstProduct, { loading: 'lazy', fetchPriority: 'auto' });
});
