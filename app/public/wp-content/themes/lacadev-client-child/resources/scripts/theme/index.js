/**
 * Child theme custom scripts — Laca Theme (site gia phả).
 * Parent theme core JS đã được enqueue trước qua handle `theme-js-bundle`.
 */
import './components/sticky-header.js';
import './components/floating-contact.js';
import './components/share-popup.js';
import { initSearchPopup } from './components/search-popup.js';
import { initOverlayA11y } from './components/overlay-a11y.js';
import {
	initA11yControls,
	initPublicGalleryBlocks,
	initReminderSignupBlocks,
} from './components/gp-public-blocks.js';
import { initAdminNotifications } from './components/gp-admin-notifications.js';

const initChildUi = () => {
	initSearchPopup();
	initOverlayA11y();
	initPublicGalleryBlocks();
	initReminderSignupBlocks();
	initA11yControls();
	initAdminNotifications();
};

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', initChildUi );
} else {
	initChildUi();
}
