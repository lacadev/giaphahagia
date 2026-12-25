/**
 * Child theme custom scripts — Laca Theme (site gia phả).
 * Parent theme core JS đã được enqueue trước qua handle `theme-js-bundle`.
 */
import './components/sticky-header.js';
import './components/floating-contact.js';
import './components/share-popup.js';
import { initSearchPopup } from './components/search-popup.js';
import { initOverlayA11y } from './components/overlay-a11y.js';

const initChildUi = () => {
	initSearchPopup();
	initOverlayA11y();
};

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', initChildUi );
} else {
	initChildUi();
}
