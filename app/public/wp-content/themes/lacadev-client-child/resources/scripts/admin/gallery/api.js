import apiFetch from '@wordpress/api-fetch';

export function getAdminConfig() {
	return window.giaphaAdminGallery || {};
}

let snapshotCachePromise = null;

export function fetchSnapshotForPicker() {
	if ( ! snapshotCachePromise ) {
		snapshotCachePromise = apiFetch( {
			path: '/giapha/v1/snapshot',
		} ).catch( () => ( { persons: [], relationships: [] } ) );
	}
	return snapshotCachePromise;
}

export async function listAlbums( params = {} ) {
	const sp = new URLSearchParams();
	sp.set( 'page', String( params.page || 1 ) );
	sp.set( 'per_page', String( params.perPage || 24 ) );
	sp.set( 'include_empty', '1' );
	if ( params.status ) {
		sp.set( 'status', params.status );
	}
	if ( params.category ) {
		sp.set( 'category', params.category );
	}
	if ( params.year ) {
		sp.set( 'year', String( params.year ) );
	}
	if ( params.search ) {
		sp.set( 'search', params.search );
	}
	if ( params.member ) {
		sp.set( 'member', params.member );
	}
	return apiFetch( {
		path: `/giapha/v1/gallery?${ sp.toString() }`,
	} );
}

export async function createAlbum( payload ) {
	return apiFetch( {
		path: '/giapha/v1/gallery/albums',
		method: 'POST',
		data: payload,
	} );
}

export async function updateAlbum( albumId, payload ) {
	return apiFetch( {
		path: `/giapha/v1/gallery/albums/${ encodeURIComponent( albumId ) }`,
		method: 'PATCH',
		data: payload,
	} );
}

export async function deleteAlbum( albumId ) {
	return apiFetch( {
		path: `/giapha/v1/gallery/albums/${ encodeURIComponent( albumId ) }`,
		method: 'DELETE',
	} );
}

export async function uploadPhotoToAlbum(
	file,
	{ albumId, title, description, category, eventDate }
) {
	const cfg = getAdminConfig();
	const fd = new FormData();
	fd.append( 'file', file );
	fd.append( 'album_id', albumId );
	const baseName = file.name.replace( /\.[^/.]+$/, '' ).slice( 0, 120 );
	fd.append( 'title', ( title || baseName || 'Ảnh dòng họ' ).trim() );
	if ( description ) {
		fd.append( 'description', description );
	}
	if ( category ) {
		fd.append( 'category', category );
	}
	if ( eventDate ) {
		fd.append( 'event_date', eventDate );
	}

	const res = await fetch( `${ cfg.restRoot }/gallery`, {
		method: 'POST',
		credentials: 'same-origin',
		headers: cfg.nonce ? { 'X-WP-Nonce': cfg.nonce } : {},
		body: fd,
	} );

	const data = await res.json().catch( () => ( {} ) );
	if ( ! res.ok ) {
		throw new Error( data.message || `HTTP ${ res.status }` );
	}
	return data;
}

export async function updatePhoto( photoId, payload ) {
	return apiFetch( {
		path: `/giapha/v1/gallery/${ encodeURIComponent( photoId ) }`,
		method: 'PATCH',
		data: payload,
	} );
}

export async function deletePhoto( photoId ) {
	return apiFetch( {
		path: `/giapha/v1/gallery/${ encodeURIComponent( photoId ) }`,
		method: 'DELETE',
	} );
}

export async function listPendingAlbums( page = 1 ) {
	return apiFetch( {
		path: `/giapha/v1/gallery/pending?page=${ page }&per_page=24`,
	} );
}

export async function moderateAlbum( payload ) {
	return apiFetch( {
		path: '/giapha/v1/gallery/moderate',
		method: 'POST',
		data: payload,
	} );
}

export async function saveCategories( categories ) {
	return apiFetch( {
		path: '/giapha/v1/settings/options',
		method: 'PUT',
		data: { gallery_categories: categories },
	} );
}

export function updateSidebarPendingBadge( count ) {
	const badges = document.querySelectorAll(
		'#toplevel_page_giapha-gallery .awaiting-mod'
	);
	badges.forEach( ( badge ) => {
		if ( count <= 0 ) {
			badge.remove();
		} else {
			badge.className = `awaiting-mod count-${ count }`;
			const num = badge.querySelector( '.pending-count' );
			if ( num ) {
				num.textContent = String( count );
			}
		}
	} );
}
