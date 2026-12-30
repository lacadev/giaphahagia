/**
 * Chuông thông báo cho quản trị viên trên header trang công khai (GP-23).
 * Chỉ chạy khi markup `[data-gp-notif]` tồn tại (chỉ in cho user có CAP_MANAGE).
 */

const POLL_INTERVAL_MS = 60000;
const STALE_AFTER_MS = 30000;

function formatBadgeCount( total ) {
	const n = Number( total ) || 0;
	if ( n <= 0 ) {
		return '';
	}
	return n > 99 ? '99+' : String( n );
}

function formatTemplate( tpl, value ) {
	return String( tpl || '' ).replace( '%d', String( value ) );
}

function formatRelativeTime( isoString, locale ) {
	if ( ! isoString ) {
		return '';
	}
	const date = new Date( isoString );
	if ( Number.isNaN( date.getTime() ) ) {
		return '';
	}
	const diffSec = Math.round( ( date.getTime() - Date.now() ) / 1000 );
	const absSec = Math.abs( diffSec );

	if ( typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ) {
		try {
			const rtf = new Intl.RelativeTimeFormat( locale || undefined, {
				numeric: 'auto',
			} );
			if ( absSec < 60 ) {
				return rtf.format( diffSec, 'second' );
			}
			const diffMin = Math.round( diffSec / 60 );
			if ( Math.abs( diffMin ) < 60 ) {
				return rtf.format( diffMin, 'minute' );
			}
			const diffHour = Math.round( diffMin / 60 );
			if ( Math.abs( diffHour ) < 24 ) {
				return rtf.format( diffHour, 'hour' );
			}
			const diffDay = Math.round( diffHour / 24 );
			if ( Math.abs( diffDay ) < 30 ) {
				return rtf.format( diffDay, 'day' );
			}
			const diffMonth = Math.round( diffDay / 30 );
			if ( Math.abs( diffMonth ) < 12 ) {
				return rtf.format( diffMonth, 'month' );
			}
			return rtf.format( Math.round( diffDay / 365 ), 'year' );
		} catch ( e ) {
			// Fallback to localized date below.
		}
	}

	try {
		return date.toLocaleString( locale || undefined );
	} catch ( e ) {
		return date.toISOString();
	}
}

function sanitizeHref( rawUrl ) {
	const s = String( rawUrl || '' ).trim();
	if (
		s.startsWith( '/' ) ||
		s.startsWith( 'http://' ) ||
		s.startsWith( 'https://' )
	) {
		return s;
	}
	return '#';
}

function createIconSvg( type ) {
	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS( ns, 'svg' );
	svg.setAttribute( 'width', '18' );
	svg.setAttribute( 'height', '18' );
	svg.setAttribute( 'viewBox', '0 0 24 24' );
	svg.setAttribute( 'fill', 'none' );
	svg.setAttribute( 'stroke', 'currentColor' );
	svg.setAttribute( 'stroke-width', '2' );
	svg.setAttribute( 'stroke-linecap', 'round' );
	svg.setAttribute( 'stroke-linejoin', 'round' );
	svg.setAttribute( 'aria-hidden', 'true' );

	const add = ( tag, attrs ) => {
		const el = document.createElementNS( ns, tag );
		Object.entries( attrs ).forEach( ( [ k, v ] ) =>
			el.setAttribute( k, String( v ) )
		);
		svg.appendChild( el );
	};

	switch ( type ) {
		case 'new_person':
			add( 'path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' } );
			add( 'circle', { cx: '9', cy: '7', r: '4' } );
			add( 'line', { x1: '19', y1: '8', x2: '19', y2: '14' } );
			add( 'line', { x1: '22', y1: '11', x2: '16', y2: '11' } );
			break;
		case 'edit_person':
			add( 'path', {
				d: 'M12 20h9',
			} );
			add( 'path', {
				d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z',
			} );
			break;
		case 'photos':
			add( 'rect', {
				x: '3',
				y: '3',
				width: '18',
				height: '18',
				rx: '2',
				ry: '2',
			} );
			add( 'circle', { cx: '9', cy: '9', r: '2' } );
			add( 'path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' } );
			break;
		case 'accounts':
			add( 'path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' } );
			add( 'circle', { cx: '9', cy: '7', r: '4' } );
			add( 'polyline', { points: '16 11 18 13 22 9' } );
			break;
		case 'expiring':
			add( 'circle', { cx: '12', cy: '12', r: '10' } );
			add( 'polyline', { points: '12 6 12 12 16 14' } );
			break;
		case 'empty':
			add( 'path', { d: 'M22 11.08V12a10 10 0 1 1-5.93-9.14' } );
			add( 'polyline', { points: '22 4 12 14.01 9 11.01' } );
			break;
		default:
			add( 'path', {
				d: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9',
			} );
			add( 'path', { d: 'M10.3 21a1.94 1.94 0 0 0 3.4 0' } );
			break;
	}

	return svg;
}

export function initAdminNotifications() {
	const root = document.querySelector( '[data-gp-notif]' );
	if ( ! root ) {
		return;
	}

	const apiUrl = root.getAttribute( 'data-api' ) || '';
	const seenUrl = root.getAttribute( 'data-seen-api' ) || '';
	const ajaxUrl = root.getAttribute( 'data-ajax-url' ) || '';
	const reviewUrl = root.getAttribute( 'data-review-url' ) || '';
	const locale =
		( root.getAttribute( 'data-locale' ) || 'vi' ).replace( '_', '-' ) ||
		'vi';

	let i18n = {};
	try {
		i18n = JSON.parse( root.getAttribute( 'data-i18n' ) || '{}' );
	} catch ( e ) {
		i18n = {};
	}

	const toggleBtn = root.querySelector( '[data-gp-notif-toggle]' );
	const badgeEl = root.querySelector( '[data-gp-notif-badge]' );
	const panelEl = root.querySelector( '[data-gp-notif-panel]' );
	const subEl = root.querySelector( '[data-gp-notif-sub]' );
	const bodyEl = root.querySelector( '[data-gp-notif-body]' );
	const footerEl = root.querySelector( '[data-gp-notif-footer]' );

	if ( ! apiUrl || ! toggleBtn || ! panelEl || ! bodyEl ) {
		return;
	}

	const state = {
		nonce: root.getAttribute( 'data-nonce' ) || '',
		open: false,
		loading: false,
		error: false,
		data: null,
		lastFetchedAt: 0,
		pollTimer: null,
		seenPostedThisOpen: false,
		/** Snapshot của items trong lần mở hiện tại để giữ chấm chưa đọc cho tới lần mở sau */
		displayItems: null,
	};

	async function refreshRestNonce() {
		if ( ! ajaxUrl ) {
			return false;
		}
		try {
			const sep = ajaxUrl.includes( '?' ) ? '&' : '?';
			const res = await fetch( `${ ajaxUrl }${ sep }action=rest-nonce`, {
				method: 'GET',
				credentials: 'same-origin',
				cache: 'no-store',
			} );
			if ( ! res.ok ) {
				return false;
			}
			const nextNonce = ( await res.text() ).trim();
			if ( nextNonce && nextNonce !== '0' && nextNonce !== '-1' ) {
				state.nonce = nextNonce;
				root.setAttribute( 'data-nonce', nextNonce );
				return true;
			}
		} catch ( e ) {
			// Ignore network failure while refreshing nonce.
		}
		return false;
	}

	async function apiRequest( url, method = 'GET', retried = false ) {
		const headers = { Accept: 'application/json' };
		if ( state.nonce ) {
			headers[ 'X-WP-Nonce' ] = state.nonce;
		}
		const res = await fetch( url, {
			method,
			credentials: 'same-origin',
			cache: 'no-store',
			headers,
		} );

		if ( res.status === 403 && ! retried ) {
			const errJson = await res.json().catch( () => ( {} ) );
			if ( errJson?.code === 'rest_cookie_invalid_nonce' ) {
				const ok = await refreshRestNonce();
				if ( ok ) {
					return apiRequest( url, method, true );
				}
			}
			throw new Error( errJson?.message || `HTTP ${ res.status }` );
		}

		if ( ! res.ok ) {
			const errJson = await res.json().catch( () => ( {} ) );
			throw new Error( errJson?.message || `HTTP ${ res.status }` );
		}

		return res.json();
	}

	function updateBellBadge() {
		const total = Number( state.data?.total || 0 );
		const unread = Number( state.data?.unread || 0 );
		const badgeText = formatBadgeCount( total );

		if ( badgeEl ) {
			if ( badgeText ) {
				badgeEl.textContent = badgeText;
				badgeEl.hidden = false;
				badgeEl.classList.toggle( 'is-unread', unread > 0 );
			} else {
				badgeEl.textContent = '';
				badgeEl.hidden = true;
				badgeEl.classList.remove( 'is-unread' );
			}
		}

		const ariaTpl =
			total === 1
				? i18n.bellAriaSingular || ''
				: i18n.bellAriaPlural || '';
		if ( ariaTpl ) {
			toggleBtn.setAttribute(
				'aria-label',
				formatTemplate( ariaTpl, total )
			);
		}
	}

	function updatePanelHeader() {
		if ( ! subEl ) {
			return;
		}
		const total = Number( state.data?.total || 0 );
		const subTpl =
			total === 1 ? i18n.subSingular || '' : i18n.subPlural || '';
		subEl.textContent = subTpl ? formatTemplate( subTpl, total ) : '';
	}

	function renderSkeleton() {
		bodyEl.textContent = '';
		const list = document.createElement( 'div' );
		list.className = 'gp-notif__skeleton';
		for ( let i = 0; i < 3; i++ ) {
			const row = document.createElement( 'div' );
			row.className = 'gp-notif__skeleton-row';
			const circle = document.createElement( 'span' );
			circle.className = 'gp-notif__skeleton-avatar';
			const lines = document.createElement( 'div' );
			lines.className = 'gp-notif__skeleton-lines';
			const l1 = document.createElement( 'span' );
			l1.className = 'gp-notif__skeleton-line';
			const l2 = document.createElement( 'span' );
			l2.className = 'gp-notif__skeleton-line is-short';
			lines.appendChild( l1 );
			lines.appendChild( l2 );
			row.appendChild( circle );
			row.appendChild( lines );
			list.appendChild( row );
		}
		bodyEl.appendChild( list );
		if ( footerEl ) {
			footerEl.hidden = true;
			footerEl.textContent = '';
		}
	}

	function renderError() {
		bodyEl.textContent = '';
		const box = document.createElement( 'div' );
		box.className = 'gp-notif__state gp-notif__state--error';
		const p = document.createElement( 'p' );
		p.textContent = i18n.errorText || '';
		const btn = document.createElement( 'button' );
		btn.type = 'button';
		btn.className = 'btn-pill btn-pill--sm btn-pill--outline';
		btn.textContent = i18n.retry || '';
		btn.addEventListener( 'click', () => {
			loadNotifications( true );
		} );
		box.appendChild( p );
		box.appendChild( btn );
		bodyEl.appendChild( box );
		if ( footerEl ) {
			footerEl.hidden = true;
			footerEl.textContent = '';
		}
	}

	function renderEmpty() {
		bodyEl.textContent = '';
		const box = document.createElement( 'div' );
		box.className = 'gp-notif__state gp-notif__state--empty';
		const iconWrap = document.createElement( 'span' );
		iconWrap.className = 'gp-notif__empty-icon';
		iconWrap.appendChild( createIconSvg( 'empty' ) );
		const p = document.createElement( 'p' );
		p.textContent = i18n.emptyText || '';
		box.appendChild( iconWrap );
		box.appendChild( p );
		bodyEl.appendChild( box );
		if ( footerEl ) {
			footerEl.hidden = true;
			footerEl.textContent = '';
		}
	}

	function renderPanelBody() {
		updatePanelHeader();
		if ( state.loading && ! state.data ) {
			renderSkeleton();
			return;
		}
		if ( state.error && ! state.data ) {
			renderError();
			return;
		}

		let items = [];
		if ( Array.isArray( state.displayItems ) ) {
			items = state.displayItems;
		} else if ( Array.isArray( state.data?.items ) ) {
			items = state.data.items;
		}

		if ( items.length === 0 ) {
			renderEmpty();
			return;
		}

		bodyEl.textContent = '';
		const list = document.createElement( 'div' );
		list.className = 'gp-notif__list';

		items.forEach( ( item ) => {
			const a = document.createElement( 'a' );
			a.className = `gp-notif__item${ item.unread ? ' is-unread' : '' }`;
			a.href = sanitizeHref( item.url );
			a.addEventListener( 'click', () => {
				closePanel( false );
			} );

			const icon = document.createElement( 'span' );
			const safeType = String( item.type || 'new_person' ).replace(
				/[^a-z_]/g,
				''
			);
			icon.className = `gp-notif__icon gp-notif__icon--${ safeType }`;
			icon.appendChild( createIconSvg( safeType ) );

			const content = document.createElement( 'span' );
			content.className = 'gp-notif__content';

			const text = document.createElement( 'span' );
			text.className = 'gp-notif__text';
			if ( item.actor ) {
				const strong = document.createElement( 'strong' );
				strong.textContent = String( item.actor );
				text.appendChild( strong );
				text.appendChild( document.createTextNode( ' ' ) );
			}
			text.appendChild(
				document.createTextNode( String( item.action || '' ) )
			);

			const time = document.createElement( 'span' );
			time.className = 'gp-notif__time';
			time.textContent = formatRelativeTime( item.created_at, locale );

			content.appendChild( text );
			content.appendChild( time );

			a.appendChild( icon );
			a.appendChild( content );

			if ( item.unread ) {
				const dot = document.createElement( 'span' );
				dot.className = 'gp-notif__dot';
				dot.setAttribute( 'aria-hidden', 'true' );
				a.appendChild( dot );
			}

			list.appendChild( a );
		} );

		bodyEl.appendChild( list );

		if ( footerEl ) {
			const total = Number( state.data?.total || 0 );
			if ( total > items.length && reviewUrl ) {
				footerEl.textContent = '';
				const more = document.createElement( 'a' );
				more.className = 'gp-notif__more';
				more.href = sanitizeHref( reviewUrl );
				more.textContent = formatTemplate( i18n.viewAll || '', total );
				more.addEventListener( 'click', () => closePanel( false ) );
				footerEl.appendChild( more );
				footerEl.hidden = false;
			} else {
				footerEl.hidden = true;
				footerEl.textContent = '';
			}
		}
	}

	async function postSeenOnce() {
		if ( ! seenUrl || state.seenPostedThisOpen ) {
			return;
		}
		if ( Number( state.data?.unread || 0 ) <= 0 ) {
			return;
		}
		state.seenPostedThisOpen = true;
		try {
			const res = await apiRequest( seenUrl, 'POST' );
			if ( state.data ) {
				state.data = {
					...state.data,
					seen_at: res?.seen_at || state.data.seen_at,
					unread: 0,
				};
				updateBellBadge();
			}
		} catch ( e ) {
			state.seenPostedThisOpen = false;
		}
	}

	async function loadNotifications( showSkeleton = false ) {
		state.loading = true;
		state.error = false;
		if ( showSkeleton && state.open ) {
			state.data = null;
			state.displayItems = null;
			renderSkeleton();
		}

		try {
			const json = await apiRequest( apiUrl, 'GET' );
			state.data = json;
			state.lastFetchedAt = Date.now();
			state.error = false;
			if ( state.open ) {
				state.displayItems = Array.isArray( json?.items )
					? json.items.map( ( it ) => ( { ...it } ) )
					: [];
				renderPanelBody();
				void postSeenOnce();
			}
			updateBellBadge();
		} catch ( e ) {
			state.error = true;
			if ( state.open ) {
				renderError();
			}
		} finally {
			state.loading = false;
		}
	}

	function syncMobilePanelTop() {
		if ( window.innerWidth <= 767 ) {
			const headerEl = root.closest( '.header' );
			const rect = headerEl?.getBoundingClientRect();
			if ( rect && rect.bottom > 0 ) {
				const topPx = Math.round( rect.bottom + 8 );
				panelEl.style.top = `${ topPx }px`;
				panelEl.style.maxHeight = `calc(100dvh - ${ topPx + 8 }px)`;
				return;
			}
		}
		panelEl.style.top = '';
		panelEl.style.maxHeight = '';
	}

	function openPanel() {
		if ( state.open ) {
			return;
		}
		state.open = true;
		state.seenPostedThisOpen = false;
		syncMobilePanelTop();
		panelEl.hidden = false;
		toggleBtn.setAttribute( 'aria-expanded', 'true' );

		const stale =
			! state.data || Date.now() - state.lastFetchedAt > STALE_AFTER_MS;
		if ( stale ) {
			renderSkeleton();
			void loadNotifications( true );
		} else {
			state.displayItems = Array.isArray( state.data.items )
				? state.data.items.map( ( it ) => ( { ...it } ) )
				: [];
			renderPanelBody();
			void postSeenOnce();
		}
	}

	function closePanel( returnFocus = false ) {
		if ( ! state.open ) {
			return;
		}
		state.open = false;
		state.displayItems = null;
		panelEl.hidden = true;
		toggleBtn.setAttribute( 'aria-expanded', 'false' );
		// Sau khi đóng panel, các dòng đã đọc ở lần mở tới không còn dấu unread
		if ( state.data && state.seenPostedThisOpen ) {
			state.data = {
				...state.data,
				unread: 0,
				items: Array.isArray( state.data.items )
					? state.data.items.map( ( it ) => ( {
							...it,
							unread: false,
					  } ) )
					: [],
			};
			updateBellBadge();
		}
		if ( returnFocus ) {
			toggleBtn.focus();
		}
	}

	function startPolling() {
		if ( state.pollTimer ) {
			return;
		}
		state.pollTimer = window.setInterval( () => {
			if ( document.visibilityState === 'visible' ) {
				void loadNotifications( false );
			}
		}, POLL_INTERVAL_MS );
	}

	function stopPolling() {
		if ( state.pollTimer ) {
			window.clearInterval( state.pollTimer );
			state.pollTimer = null;
		}
	}

	toggleBtn.addEventListener( 'click', ( ev ) => {
		ev.stopPropagation();
		if ( state.open ) {
			closePanel( false );
		} else {
			openPanel();
		}
	} );

	document.addEventListener( 'click', ( ev ) => {
		if ( state.open && ! root.contains( ev.target ) ) {
			closePanel( false );
		}
	} );

	document.addEventListener( 'keydown', ( ev ) => {
		if ( ev.key === 'Escape' && state.open ) {
			ev.preventDefault();
			closePanel( true );
		}
	} );

	document.addEventListener( 'visibilitychange', () => {
		if ( document.visibilityState === 'visible' ) {
			void loadNotifications( false );
			startPolling();
		} else {
			stopPolling();
		}
	} );

	window.addEventListener( 'gp:notifications-refresh', () => {
		void loadNotifications( false );
	} );

	window.addEventListener( 'resize', () => {
		if ( state.open ) {
			syncMobilePanelTop();
		}
	} );

	void loadNotifications( false );
	if ( document.visibilityState === 'visible' ) {
		startPolling();
	}
}
