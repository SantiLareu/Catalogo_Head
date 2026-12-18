import { useCallback, useEffect, useRef, useState } from 'react';
import CartDrawer from '../cart/CartDrawer.jsx';
import CategoryMenu, { MenuIcon } from '../categories/CategoryMenu.jsx';
import ExportCatalogModal from '../export/ExportCatalogModal.jsx';
import CheckoutModal, {
  createEmptyCheckoutForm
} from '../checkout/CheckoutModal.jsx';
import ProductSearch from '../search/ProductSearch.jsx';
import { companyConfig } from '../../config/company.js';
import useCart from '../../hooks/useCart.js';
import { useCartBadgeAnimation } from '../../hooks/useCartBadgeAnimation.js';
import { scrollToHashTarget } from '../../utils/navigation.js';

const logoUrl = new URL('../../../assets/Real_Step_logo.jpeg', import.meta.url).href;

function Header({ categories, products }) {
  const { catalogValidation, checkCatalog, showToast, units } = useCart();
  const cartBadge = useCartBadgeAnimation();
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  // Menú de categorías: 'open', 'closing' (sale con su transición, ya sin
  // bloqueo de scroll, foco ni puntero) o 'closed' (desmontado).
  const [categoryMenu, setCategoryMenu] = useState('closed');
  const [exportOpen, setExportOpen] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState(createEmptyCheckoutForm);
  const cartButtonRef = useRef(null);
  const categoryMenuButtonRef = useRef(null);
  const exportButtonRef = useRef(null);
  const continueButtonRef = useRef(null);
  const headerRef = useRef(null);

  useEffect(() => {
    const node = headerRef.current;
    if (!node) return undefined;

    const applyHeaderHeight = () => {
      const height = node.getBoundingClientRect().height;
      document.documentElement.style.setProperty(
        '--header-height',
        `${Math.round(height)}px`
      );
    };

    applyHeaderHeight();

    let rafId = null;
    const observer = new ResizeObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyHeaderHeight();
      });
    });
    observer.observe(node);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      observer.disconnect();
    };
  }, []);
  // Estables: el menú los usa como dependencias de sus efectos.
  const closeCategoryMenu = useCallback(
    () => setCategoryMenu((state) => (state === 'open' ? 'closing' : state)),
    []
  );
  const removeCategoryMenu = useCallback(
    () => setCategoryMenu((state) => (state === 'closing' ? 'closed' : state)),
    []
  );
  const handleHomeClick = (event) => {
    event.preventDefault();
    scrollToHashTarget('#inicio');
  };
  const openCart = async () => {
    if (catalogValidation.checking) return;
    await checkCatalog();
    setCartOpen(true);
  };
  const continueToCheckout = async () => {
    if (catalogValidation.checking) return;
    const validation = await checkCatalog();
    if (!validation.valid) {
      showToast('No pudimos comprobar la disponibilidad actual. Intentá nuevamente.');
      return;
    }
    if (validation.reconciliation.checkoutBlocked) {
      showToast('Revisá los artículos señalados antes de continuar');
      return;
    }
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  return (
    <header className="top" ref={headerRef}>
      <a className="brand" href="#inicio" aria-label="Ir al inicio" onClick={handleHomeClick}>
        <img
          src={logoUrl}
          alt={companyConfig.companyName}
          className="brand-logo"
          width="1278"
          height="1280"
        />
        <span className="brand-text">
          <strong>{companyConfig.companyName.toUpperCase()}</strong>
          <small>{companyConfig.catalogName}</small>
        </span>
      </a>

      <ProductSearch categories={categories} products={products} />

      <div className="actions">
        <a className="contact-link contact-link--desktop" href="#contacto">
          Contacto
        </a>
        <button
          className="export-button"
          type="button"
          aria-label="Exportar catálogo a Excel"
          aria-haspopup="dialog"
          onClick={() => setExportOpen(true)}
          ref={exportButtonRef}
        >
          <svg className="export-button-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M8 1v9.2M4.8 7.4 8 10.6l3.2-3.2M2.5 12.5h11V15h-11z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="export-button-full">Exportar a Excel</span>
          <span className="export-button-short">Excel</span>
        </button>
        <button
          className="menu-toggle"
          type="button"
          aria-label="Abrir menú de categorías"
          aria-expanded={categoryMenu === 'open'}
          aria-controls="header-category-menu"
          onClick={() => setCategoryMenu((state) => (state === 'open' ? 'closing' : 'open'))}
          ref={categoryMenuButtonRef}
        >
          <MenuIcon />
        </button>
        <button
          className="cart"
          type="button"
          aria-label={`Abrir pedido, ${units} ${units === 1 ? 'unidad' : 'unidades'}`}
          aria-haspopup="dialog"
          disabled={catalogValidation.checking}
          onClick={openCart}
          ref={cartButtonRef}
        >
          {catalogValidation.checking ? 'Comprobando catálogo…' : 'Pedido'}
          <span
            aria-hidden="true"
            className={cartBadge.className}
            style={!cartBadge.rendered ? { display: 'none' } : undefined}
          >
            {units}
          </span>
        </button>
      </div>
      {categoryMenu !== 'closed' ? (
        <CategoryMenu
          categories={categories}
          products={products}
          open={categoryMenu === 'open'}
          onClose={closeCategoryMenu}
          onExited={removeCategoryMenu}
          openerRef={categoryMenuButtonRef}
        />
      ) : null}
      {exportOpen ? (
        <ExportCatalogModal
          categories={categories}
          products={products}
          onClose={() => setExportOpen(false)}
          openerRef={exportButtonRef}
        />
      ) : null}
      {cartOpen ? (
        <CartDrawer
          continueRef={continueButtonRef}
          onClose={() => setCartOpen(false)}
          onContinue={continueToCheckout}
          openerRef={cartButtonRef}
        />
      ) : null}
      {checkoutOpen ? (
        <CheckoutModal
          customer={checkoutForm}
          onCustomerChange={setCheckoutForm}
          onClose={() => {
            setCheckoutOpen(false);
            setCartOpen(true);
          }}
          onSuccess={() => {
            setCheckoutForm(createEmptyCheckoutForm());
            setCheckoutOpen(false);
          }}
          openerRef={continueButtonRef}
        />
      ) : null}
    </header>
  );
}

export default Header;
