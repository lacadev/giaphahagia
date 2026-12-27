import { createRoot, render } from '@wordpress/element';
import '../../../styles/admin/gallery.scss';
import AlbumsManager from './AlbumsManager';
import PendingModerator from './PendingModerator';
import { getAdminConfig } from './api';

function App() {
	const cfg = getAdminConfig();
	return cfg.mode === 'pending' ? <PendingModerator /> : <AlbumsManager />;
}

function mount() {
	const container = document.getElementById( 'giapha-admin-gallery-root' );
	if ( ! container ) {
		return;
	}
	if ( typeof createRoot === 'function' ) {
		createRoot( container ).render( <App /> );
	} else if ( typeof render === 'function' ) {
		render( <App />, container );
	}
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', mount );
} else {
	mount();
}
