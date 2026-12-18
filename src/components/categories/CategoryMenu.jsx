import { useCallback, useEffect, useRef } from 'react';
import CategoryIndex from './CategoryIndex.jsx';
import useBodyScrollLock from '../../hooks/useBodyScrollLock.js';
import useFocusTrap from '../../hooks/useFocusTrap.js';

// Respaldo por si la salida del panel no emite `transitionend` (pestaña oculta,
// transición interrumpida): apenas más que `--motion-duration-fast` (160 ms).
const MENU_EXIT_FALLBACK_MS = 300;

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

function MenuIcon() {
  return (
    <span className="menu-icon" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

// S6: el panel entra y sale deslizándose y el fondo se funde (header.css). Al
// cerrar (`open` en false) el menú libera en el acto el bloqueo de scroll, la
// trampa de foco, el foco y el puntero (`inert`); sólo queda visible durante su
// salida y se desmonta con `onExited`.
function CategoryMenu({ categories, products = [], open, onClose, onExited, openerRef }) {
  const menuRef = useRef(null);
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const returnFocusRef = useRef(true);
  const close = useCallback(() => onClose(), [onClose]);
  // Elegir una categoría: el foco final lo toma su sección (CategoryLink).
  const navigate = useCallback(
    (category) => {
      if (document.getElementById(category.target)) returnFocusRef.current = false;
      onClose();
    },
    [onClose]
  );

  useBodyScrollLock(open, { inertRoot: false });
  useFocusTrap(menuRef, open, close);

  useEffect(() => {
    if (!open) return undefined;
    returnFocusRef.current = true;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (returnFocusRef.current) openerRef.current?.focus({ preventScroll: true });
    };
  }, [open, openerRef]);

  useEffect(() => {
    if (open) return undefined;
    const panel = panelRef.current;
    if (!panel || prefersReducedMotion()) {
      onExited();
      return undefined;
    }
    const handleEnd = (event) => {
      if (event.target === panel && event.propertyName === 'transform') onExited();
    };
    panel.addEventListener('transitionend', handleEnd);
    const fallback = window.setTimeout(onExited, MENU_EXIT_FALLBACK_MS);
    return () => {
      window.clearTimeout(fallback);
      panel.removeEventListener('transitionend', handleEnd);
    };
  }, [open, onExited]);

  return (
    <div
      className={open ? 'category-menu' : 'category-menu category-menu--closing'}
      role="dialog"
      aria-modal="true"
      aria-label="Menú de categorías"
      inert={!open}
      ref={menuRef}
      tabIndex="-1"
    >
      <button
        className="category-menu-overlay"
        type="button"
        aria-label="Cerrar menú de categorías"
        tabIndex="-1"
        onClick={close}
      />
      <aside className="category-menu-panel" id="header-category-menu" ref={panelRef}>
        <div className="category-menu-heading">
          <p>CATEGORÍAS</p>
          <button
            className="menu-toggle menu-toggle--close"
            type="button"
            aria-label="Cerrar menú de categorías"
            aria-expanded="true"
            aria-controls="header-category-menu"
            onClick={close}
            ref={closeRef}
          >
            <MenuIcon />
          </button>
        </div>
        <CategoryIndex
          categories={categories}
          products={products}
          id="header-category-index"
          idPrefix="header-menu"
          onNavigate={navigate}
          variant="menu"
        />
        <a className="category-menu-contact" href="#contacto" onClick={close}>
          Contacto
        </a>
      </aside>
    </div>
  );
}

export { MenuIcon };
export default CategoryMenu;
