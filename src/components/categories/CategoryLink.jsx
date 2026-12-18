import { getCategoryIndexImage } from '../../config/categoryIndexImages.js';
import { resolveProductImageSources } from '../../data/productImages.js';
import { scrollToHashTarget } from '../../utils/navigation.js';

const resolveProductThumbnail = (imagePath) => resolveProductImageSources(imagePath)?.thumbnail;

// S5: la llegada sigue instantánea (no se anima el recorrido ni cambia el hash
// o el historial). En el destino, el encabezado de la sección —el texto de su
// portada o su rótulo— se asienta con un acento breve de transform/opacity,
// sin layout. Duración y curva: --motion-duration-normal y --motion-ease-enter.
const ARRIVAL_ANIMATION_ID = 'category-arrival';
const ARRIVAL_KEYFRAMES = [
  { opacity: 0.45, transform: 'translateY(14px)' },
  { opacity: 1, transform: 'none' }
];
const ARRIVAL_TIMING = { duration: 220, easing: 'cubic-bezier(0, 0, .2, 1)' };

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

function markCategoryArrival(targetId, { focus = false } = {}) {
  const section = document.getElementById(targetId);
  if (!section) return;
  if (focus) section.focus({ preventScroll: true });
  if (prefersReducedMotion()) return;

  const heading = section.querySelector(
    ':scope > .category-editorial-cover .category-editorial-cover-copy, :scope > .heading'
  );
  if (typeof heading?.animate !== 'function') return;
  // La misma categoría dos veces seguidas reinicia el acento, no lo apila.
  heading.getAnimations().forEach((animation) => {
    if (animation.id === ARRIVAL_ANIMATION_ID) animation.cancel();
  });
  heading.animate(ARRIVAL_KEYFRAMES, { ...ARRIVAL_TIMING, id: ARRIVAL_ANIMATION_ID });
}

// Miniatura decorativa de las categorías principales (B). Sin imagen deja una
// caja vacía del mismo tamaño para que los nombres sigan alineados.
function CategoryIndexThumb({ category }) {
  const image = getCategoryIndexImage(category.id, resolveProductThumbnail);

  return image ? (
    <img
      className="category-index-thumb"
      src={image}
      alt=""
      width="56"
      height="40"
      loading="lazy"
      decoding="async"
      fetchPriority="low"
    />
  ) : (
    <span className="category-index-thumb category-index-thumb--empty" aria-hidden="true" />
  );
}

function CategoryLink({ category, isChild = false, onNavigate, tabIndex }) {
  const isEnabled = category.enabled !== false;
  const className = `${isChild ? 'category-index-subitem' : 'category-index-item'} ${
    isEnabled ? 'enabled' : 'disabled'
  }`;

  const handleClick = () => {
    if (!isEnabled) return;

    // Desde el menú: navega en el cuadro siguiente, ya liberado el bloqueo de
    // scroll del menú que sale, y deja el foco en la sección de destino.
    if (onNavigate) {
      onNavigate(category);
      window.requestAnimationFrame(() => {
        if (scrollToHashTarget(`#${category.target}`)) {
          markCategoryArrival(category.target, { focus: true });
        }
      });
    } else if (scrollToHashTarget(`#${category.target}`)) {
      markCategoryArrival(category.target);
    }
  };

  return (
    <button
      type="button"
      className={className}
      data-category-id={category.id}
      data-category-target={category.target}
      disabled={!isEnabled}
      tabIndex={tabIndex}
      onClick={handleClick}
    >
      {isChild ? null : <CategoryIndexThumb category={category} />}
      <span className="category-index-label">{category.label}</span>
      {isEnabled ? (
        <span className="category-index-arrow" aria-hidden="true">
          ›
        </span>
      ) : (
        <span className="category-index-status">Próximamente</span>
      )}
    </button>
  );
}

export { CategoryIndexThumb };
export default CategoryLink;
