/**
 * Tương tác vanilla JS cho các block công khai GP-08 (R19, R20, R21):
 * - lacadev/gp-gallery: thẻ album lưới ghép (1/2/3/2x2+N), trình xem album toàn màn hình
 *   (chế độ Lưới & Trình chiếu, focus trap, Esc, URL ?album=<id>&anh=<k>, Back đóng dialog,
 *   tải trước ảnh kế tiếp, vuốt cảm ứng), tải album công khai.
 * - lacadev/gp-reminder-signup: đăng ký nhắc giỗ double opt-in + GuestGuard.
 * - Nút "Aa" cỡ chữ (100% / 115% / 130%) & tương phản cao (P11).
 */

import { getThemePrimaryColor, loadSwal } from './gp-swal';

async function fetchGuestToken( apiUrl, action ) {
	const res = await fetch(
		`${ apiUrl }?action=${ encodeURIComponent( action ) }`,
		{ credentials: 'same-origin' }
	);
	if ( ! res.ok ) {
		return { form_token: '', recaptcha_configured: false };
	}
	return res.json();
}

async function getRecaptchaToken( action ) {
	if (
		typeof window.lacaRecaptcha === 'object' &&
		typeof window.lacaRecaptcha.execute === 'function'
	) {
		try {
			return await window.lacaRecaptcha.execute( action );
		} catch ( e ) {
			return '';
		}
	}
	return '';
}

function escapeHtml( str ) {
	return String( str ?? '' )
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' )
		.replace( /"/g, '&quot;' )
		.replace( /'/g, '&#039;' );
}

function normalizeViText( str ) {
	return String( str ?? '' )
		.normalize( 'NFD' )
		.replace( /[\u0300-\u036f]/g, '' )
		.replace( /đ/g, 'd' )
		.replace( /Đ/g, 'd' )
		.toLowerCase()
		.trim();
}

function getFocusableElements( container ) {
	return Array.from(
		container.querySelectorAll(
			'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
		)
	).filter( ( el ) => el.offsetParent !== null );
}

export function initPublicGalleryBlocks() {
	const sections = document.querySelectorAll( '[data-gp-gallery]' );
	sections.forEach( ( root ) => {
		let cfg;
		try {
			cfg = JSON.parse( root.getAttribute( 'data-gp-gallery' ) || '{}' );
		} catch ( e ) {
			return;
		}
		const i18n = cfg.i18n || {};
		const listEl = root.querySelector( '[data-gp-gallery-list]' );
		const statusEl = root.querySelector( '[data-gp-gallery-status]' );
		const sentinelEl = root.querySelector( '[data-gp-gallery-sentinel]' );
		const loadStateEl = root.querySelector( '[data-gp-gallery-loadstate]' );
		const catsWrap = root.querySelector( '[data-gp-gallery-cats]' );
		const memberSel = root.querySelector( '[data-gp-gallery-member]' );
		const yearSel = root.querySelector( '[data-gp-gallery-year]' );
		const monthSel = root.querySelector( '[data-gp-gallery-month]' );

		const personsList = Array.isArray( cfg.persons ) ? cfg.persons : [];
		const personsById = new Map();
		personsList.forEach( ( p ) => personsById.set( p.id, p ) );

		const state = {
			albums: Array.isArray( cfg.initialItems ) ? cfg.initialItems : [],
			page: cfg.initialPage || 1,
			pageCount: cfg.initialPages || 1,
			category: '',
			member: cfg.initialMember || '',
			year: 0,
			month: 0,
			loading: false,
			loadFailed: false,
			failedNextPage: 1,
			failedAppend: false,
			requestSeq: 0,
			formToken: '',
			uploadPersonIds: [],
			activeAlbum: null,
			viewerMode: 'grid',
			slideIndex: 0,
			triggerEl: null,
			pushedUrl: false,
		};

		const EYE_ICON_SVG =
			'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg>';

		const STACK_ICON_SVG =
			'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="14" height="13" rx="2"></rect><path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"></path></svg>';

		const EMPTY_IMG_SVG =
			'<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"></rect><circle cx="8.5" cy="10" r="1.5"></circle><path d="M21 15l-5-5L5 19"></path></svg>';

		function formatViewsLabel( count ) {
			const n = Math.max( 0, Math.floor( Number( count ) || 0 ) );
			const tpl =
				n === 1
					? i18n.viewsSingular || '%s'
					: i18n.viewsPlural || i18n.viewsSingular || '%s';
			return String( tpl ).replace( '%s', n.toLocaleString( 'vi-VN' ) );
		}

		function formatMorePhotosLabel( restCnt ) {
			const n = Math.max( 0, Math.floor( Number( restCnt ) || 0 ) );
			const tpl =
				n === 1
					? i18n.morePhotosSingular || '+%d'
					: i18n.morePhotosPlural || i18n.morePhotosSingular || '+%d';
			return String( tpl ).replace( '%d', String( n ) );
		}

		function cleanupOldPublicViewKeys() {
			try {
				const now = new Date();
				const cutoff =
					new Date(
						now.getFullYear(),
						now.getMonth(),
						now.getDate()
					).getTime() -
					2 * 86400000;
				const remove = [];
				for ( let i = 0; i < window.localStorage.length; i++ ) {
					const k = window.localStorage.key( i );
					if ( ! k || ! k.startsWith( 'gp_view_' ) ) {
						continue;
					}
					const m = k.match( /_(\d{4})-(\d{2})-(\d{2})$/ );
					if ( ! m ) {
						remove.push( k );
						continue;
					}
					const dt = new Date(
						Number( m[ 1 ] ),
						Number( m[ 2 ] ) - 1,
						Number( m[ 3 ] )
					).getTime();
					if ( Number.isNaN( dt ) || dt < cutoff ) {
						remove.push( k );
					}
				}
				remove.forEach( ( k ) => window.localStorage.removeItem( k ) );
			} catch ( e ) {
				// Bỏ qua khi bị chặn localStorage.
			}
		}

		async function trackPublicAlbumView( albumId ) {
			if ( ! cfg.apiViews || ! albumId ) {
				return null;
			}
			cleanupOldPublicViewKeys();
			const now = new Date();
			const today = `${ now.getFullYear() }-${ String(
				now.getMonth() + 1
			).padStart( 2, '0' ) }-${ String( now.getDate() ).padStart(
				2,
				'0'
			) }`;
			const key = `gp_view_album_${ albumId }_${ today }`;
			let hasKey = false;
			try {
				hasKey = window.localStorage.getItem( key ) === '1';
			} catch ( e ) {
				hasKey = false;
			}

			const base = String( cfg.apiViews ).replace( /\/+$/, '' );
			const runReq = async ( url, method, body, sendNonce ) => {
				const headers = {};
				if ( sendNonce && cfg.nonce ) {
					headers[ 'X-WP-Nonce' ] = cfg.nonce;
				}
				if ( body !== undefined ) {
					headers[ 'Content-Type' ] = 'application/json';
				}
				return fetch( url, {
					method,
					headers,
					credentials: 'same-origin',
					body:
						body !== undefined ? JSON.stringify( body ) : undefined,
				} );
			};

			try {
				const url = hasKey
					? `${ base }/album/${ encodeURIComponent( albumId ) }`
					: base;
				const method = hasKey ? 'GET' : 'POST';
				const body = hasKey
					? undefined
					: { type: 'album', id: albumId };
				let res = await runReq(
					url,
					method,
					body,
					Boolean( cfg.nonce )
				);
				if ( res.status === 403 && cfg.nonce ) {
					res = await runReq( url, method, body, false );
				}
				if ( ! res.ok ) {
					return null;
				}
				const data = await res.json();
				if ( ! hasKey ) {
					try {
						window.localStorage.setItem( key, '1' );
					} catch ( e ) {
						// ignore
					}
				}
				return data;
			} catch ( e ) {
				return null;
			}
		}

		function buildAlbumCardHtml( album ) {
			const imgs = Array.isArray( album.images ) ? album.images : [];
			const count = Number( album.image_count ?? imgs.length );
			const viewCount = Math.max(
				0,
				Math.floor( Number( album.view_count ) || 0 )
			);
			const cover = imgs[ 0 ] || null;
			const coverUrl = cover
				? cover.thumb_url || cover.image_url || ''
				: '';
			const coverAlt = cover
				? cover.title || album.title || ''
				: album.title || '';
			const restCnt = Math.max( 0, count - 1 );
			const metaParts = [
				album.category || '',
				album.event_date || '',
				`${ count } ${ i18n.photosUnit || '' }`.trim(),
			].filter( Boolean );

			const viewsNum = viewCount.toLocaleString( 'vi-VN' );
			const viewsSr = formatViewsLabel( viewCount );

			const mediaInner =
				cover && coverUrl
					? `<img src="${ escapeHtml(
							coverUrl
					  ) }" alt="${ escapeHtml(
							coverAlt
					  ) }" loading="lazy" decoding="async">`
					: `${ EMPTY_IMG_SVG }<span>${ escapeHtml(
							i18n.noPhoto || ''
					  ) }</span>`;

			const countBadge =
				cover && coverUrl && restCnt > 0
					? `<span class="gp-album-tile__count">${ STACK_ICON_SVG }<span aria-hidden="true">+${ escapeHtml(
							String( restCnt )
					  ) }</span><span class="screen-reader-text">${ escapeHtml(
							formatMorePhotosLabel( restCnt )
					  ) }</span></span>`
					: '';

			return `<button type="button" class="gp-album-tile" data-gp-album-id="${ escapeHtml(
				album.id
			) }" data-gp-open-album="${ escapeHtml(
				album.id
			) }" data-gp-open-mode="grid">
				<span class="gp-album-tile__media${
					! cover || ! coverUrl ? ' gp-album-tile__media--empty' : ''
				}">
					${ mediaInner }
					<span class="gp-album-tile__views" data-gp-tile-views>${ EYE_ICON_SVG }<span aria-hidden="true" data-gp-tile-views-num>${ escapeHtml(
						viewsNum
					) }</span><span class="screen-reader-text" data-gp-tile-views-sr>${ escapeHtml(
						viewsSr
					) }</span></span>
					${ countBadge }
				</span>
				<span class="gp-album-tile__body">
					<span class="gp-album-tile__title">${ escapeHtml( album.title || '' ) }</span>
					${
						metaParts.length > 0
							? `<span class="gp-album-tile__meta">${ escapeHtml(
									metaParts.join( ' · ' )
							  ) }</span>`
							: ''
					}
				</span>
			</button>`;
		}

		function renderTimeline() {
			if ( ! listEl ) {
				return;
			}
			if ( state.albums.length === 0 ) {
				listEl.innerHTML = `<p class="gp-gallery__empty">${ escapeHtml(
					i18n.empty || ''
				) }</p>`;
				return;
			}

			const groups = new Map();
			state.albums.forEach( ( album ) => {
				const rawDate = album.event_date || album.created_at || '';
				const yrMatch = String( rawDate ).match( /^(\d{4})/ );
				const key = yrMatch
					? `${ i18n.yearPrefix || '' } ${ yrMatch[ 1 ] }`.trim()
					: i18n.otherTime || '';
				if ( ! groups.has( key ) ) {
					groups.set( key, [] );
				}
				groups.get( key ).push( album );
			} );

			let html = '';
			groups.forEach( ( groupAlbums, heading ) => {
				if ( heading ) {
					html += `<h3 class="gp-gallery__year-heading">${ escapeHtml(
						heading
					) }</h3>`;
				}
				html += '<div class="gp-gallery__grid">';
				groupAlbums.forEach( ( album ) => {
					html += buildAlbumCardHtml( album );
				} );
				html += '</div>';
			} );

			listEl.innerHTML = html;
		}

		const supportsIO = typeof window.IntersectionObserver === 'function';
		let sentinelObserver = null;
		let activeAbortController = null;

		function syncObserver() {
			if ( ! sentinelObserver || ! sentinelEl ) {
				return;
			}
			sentinelObserver.unobserve( sentinelEl );
			if ( ! state.loadFailed && state.page < state.pageCount ) {
				sentinelObserver.observe( sentinelEl );
			}
		}

		function renderLoadState() {
			if ( ! loadStateEl ) {
				return;
			}
			if ( state.loading ) {
				loadStateEl.textContent = i18n.loading || '';
				return;
			}
			if ( state.loadFailed ) {
				loadStateEl.innerHTML = `<span>${ escapeHtml(
					i18n.loadError || ''
				) }</span><button type="button" class="btn-pill btn-pill--outline btn-pill--sm" data-gp-gallery-retry>${ escapeHtml(
					i18n.retry || ''
				) }</button>`;
				return;
			}
			if ( state.page < state.pageCount ) {
				if ( ! supportsIO ) {
					loadStateEl.innerHTML = `<button type="button" class="btn-pill btn-pill--outline" data-gp-gallery-more>${ escapeHtml(
						i18n.loadMore || ''
					) }</button>`;
				} else {
					loadStateEl.textContent = '';
				}
				return;
			}
			if ( state.pageCount > 1 && state.albums.length > 0 ) {
				loadStateEl.textContent = i18n.endOfAlbums || '';
			} else {
				loadStateEl.textContent = '';
			}
		}

		async function loadPage( nextPage, append ) {
			if ( append && state.loading ) {
				return;
			}
			if ( ! append && activeAbortController ) {
				activeAbortController.abort();
				activeAbortController = null;
			}
			const seq = ++state.requestSeq;
			const controller =
				typeof window.AbortController === 'function'
					? new window.AbortController()
					: null;
			activeAbortController = controller;
			state.loading = true;
			state.loadFailed = false;
			if ( statusEl ) {
				statusEl.textContent = '';
			}
			if ( ! append && sentinelObserver && sentinelEl ) {
				sentinelObserver.unobserve( sentinelEl );
			}
			renderLoadState();
			try {
				const params = new URLSearchParams( {
					page: String( nextPage ),
					per_page: String( cfg.perPage || 24 ),
				} );
				if ( state.category ) {
					params.set( 'category', state.category );
				}
				if ( state.member ) {
					params.set( 'member', state.member );
				}
				if ( state.year > 0 ) {
					params.set( 'year', String( state.year ) );
				}
				if ( state.year > 0 && state.month > 0 ) {
					params.set( 'month', String( state.month ) );
				}
				const headers = {};
				if ( cfg.nonce ) {
					headers[ 'X-WP-Nonce' ] = cfg.nonce;
				}
				const fetchOpts = { credentials: 'same-origin', headers };
				if ( controller ) {
					fetchOpts.signal = controller.signal;
				}
				const res = await fetch(
					`${ cfg.apiGallery }?${ params.toString() }`,
					fetchOpts
				);
				if ( seq !== state.requestSeq ) {
					return;
				}
				if ( ! res.ok ) {
					throw new Error( 'HTTP ' + res.status );
				}
				const data = await res.json();
				if ( seq !== state.requestSeq ) {
					return;
				}
				const newAlbums = Array.isArray( data.items ) ? data.items : [];
				state.albums = append
					? [ ...state.albums, ...newAlbums ]
					: newAlbums;
				state.page = data.page || nextPage;
				state.pageCount = data.pageCount || 1;
				renderTimeline();
			} catch ( err ) {
				if (
					( err && err.name === 'AbortError' ) ||
					seq !== state.requestSeq
				) {
					return;
				}
				state.loadFailed = true;
				state.failedNextPage = nextPage;
				state.failedAppend = append;
			} finally {
				if ( seq === state.requestSeq ) {
					if ( activeAbortController === controller ) {
						activeAbortController = null;
					}
					state.loading = false;
					renderLoadState();
					syncObserver();
				}
			}
		}

		if ( state.albums.length > 0 ) {
			renderTimeline();
		}

		if ( supportsIO && sentinelEl ) {
			sentinelObserver = new window.IntersectionObserver(
				( entries ) => {
					const hit = entries.some( ( e ) => e.isIntersecting );
					if (
						hit &&
						! state.loading &&
						! state.loadFailed &&
						state.page < state.pageCount
					) {
						loadPage( state.page + 1, true );
					}
				},
				{ rootMargin: '600px 0px' }
			);
		}
		renderLoadState();
		syncObserver();

		if ( loadStateEl ) {
			loadStateEl.addEventListener( 'click', ( ev ) => {
				if ( ev.target.closest( '[data-gp-gallery-retry]' ) ) {
					loadPage( state.failedNextPage, state.failedAppend );
					return;
				}
				if (
					ev.target.closest( '[data-gp-gallery-more]' ) &&
					state.page < state.pageCount
				) {
					loadPage( state.page + 1, true );
				}
			} );
		}

		if ( catsWrap ) {
			catsWrap.addEventListener( 'click', ( ev ) => {
				const btn = ev.target.closest( '[data-cat]' );
				if ( ! btn ) {
					return;
				}
				catsWrap
					.querySelectorAll( '[data-cat]' )
					.forEach( ( b ) => b.classList.remove( 'is-active' ) );
				btn.classList.add( 'is-active' );
				state.category = btn.getAttribute( 'data-cat' ) || '';
				loadPage( 1, false );
			} );
		}

		if ( memberSel ) {
			memberSel.addEventListener( 'change', () => {
				state.member = memberSel.value || '';
				try {
					const url = new URL( window.location.href );
					if ( state.member ) {
						url.searchParams.set( 'member', state.member );
					} else {
						url.searchParams.delete( 'member' );
					}
					window.history.replaceState(
						null,
						'',
						url.pathname + url.search + url.hash
					);
				} catch ( e ) {
					// ignore
				}
				loadPage( 1, false );
			} );
		}

		if ( yearSel ) {
			yearSel.addEventListener( 'change', () => {
				state.year = parseInt( yearSel.value, 10 ) || 0;
				if ( monthSel ) {
					monthSel.disabled = state.year === 0;
					if ( state.year === 0 ) {
						monthSel.value = '0';
						state.month = 0;
					}
				}
				loadPage( 1, false );
			} );
		}

		if ( monthSel ) {
			monthSel.addEventListener( 'change', () => {
				state.month = parseInt( monthSel.value, 10 ) || 0;
				loadPage( 1, false );
			} );
		}

		// ===== Trình xem album toàn màn hình (Lưới & Trình chiếu) =====
		const viewer = root.querySelector( '[data-gp-album-viewer]' );
		const avTitle = root.querySelector( '[data-gp-av-title]' );
		const avMeta = root.querySelector( '[data-gp-av-meta]' );
		const avPersons = root.querySelector( '[data-gp-av-persons]' );
		const avGridWrap = root.querySelector( '[data-gp-av-grid-wrap]' );
		const avGrid = root.querySelector( '[data-gp-av-grid]' );
		const avSlideWrap = root.querySelector( '[data-gp-av-slide-wrap]' );
		const avImg = root.querySelector( '[data-gp-av-img]' );
		const avImgTitle = root.querySelector( '[data-gp-av-img-title]' );
		const avCounter = root.querySelector( '[data-gp-av-counter]' );
		const avDesc = root.querySelector( '[data-gp-av-desc]' );
		const avStrip = root.querySelector( '[data-gp-av-strip]' );
		const modeBtns = root.querySelectorAll( '[data-gp-av-mode]' );

		function syncViewerUrl( albumId, mode, slideIdx, push ) {
			try {
				const url = new URL( window.location.href );
				if ( ! albumId ) {
					url.searchParams.delete( 'album' );
					url.searchParams.delete( 'anh' );
				} else {
					url.searchParams.set( 'album', albumId );
					if ( mode === 'slide' ) {
						url.searchParams.set( 'anh', String( slideIdx + 1 ) );
					} else {
						url.searchParams.delete( 'anh' );
					}
				}
				const nextUrl = url.pathname + url.search + url.hash;
				if ( push ) {
					window.history.pushState(
						{ gpAlbum: albumId },
						'',
						nextUrl
					);
					state.pushedUrl = true;
				} else {
					window.history.replaceState(
						{ gpAlbum: albumId },
						'',
						nextUrl
					);
				}
			} catch ( e ) {
				// ignore history errors
			}
		}

		function preloadNextSlide() {
			const imgs = state.activeAlbum?.images || [];
			if ( imgs.length < 2 ) {
				return;
			}
			const nextImg = imgs[ ( state.slideIndex + 1 ) % imgs.length ];
			if ( nextImg && nextImg.image_url ) {
				const pre = new window.Image();
				pre.src = nextImg.image_url;
			}
		}

		function renderViewer() {
			if ( ! viewer || ! state.activeAlbum ) {
				return;
			}
			const album = state.activeAlbum;
			const imgs = Array.isArray( album.images ) ? album.images : [];

			if ( avTitle ) {
				avTitle.textContent = album.title || '';
			}
			if ( avMeta ) {
				const parts = [
					album.category || '',
					album.event_date || '',
					`${ imgs.length } ${ i18n.photosUnit || '' }`.trim(),
				].filter( Boolean );
				const vNum = Math.max(
					0,
					Math.floor( Number( album.view_count ) || 0 )
				);
				const viewsHtml = `<span data-gp-av-views style="display:inline-flex;align-items:center;gap:4px;vertical-align:middle;">${ EYE_ICON_SVG }<span aria-hidden="true">${ escapeHtml(
					vNum.toLocaleString( 'vi-VN' )
				) }</span><span class="screen-reader-text">${ escapeHtml(
					formatViewsLabel( vNum )
				) }</span></span>`;
				avMeta.innerHTML =
					parts.length > 0
						? `${ escapeHtml(
								parts.join( ' · ' )
						  ) } · ${ viewsHtml }`
						: viewsHtml;
			}
			if ( avPersons ) {
				const linked = Array.isArray( album.persons )
					? album.persons
					: [];
				if ( linked.length === 0 ) {
					avPersons.hidden = true;
					avPersons.innerHTML = '';
				} else {
					const baseUrl = String(
						cfg.memberDetailBase || '/gia-pha/members/'
					).replace( /\/+$/, '' );
					const linksHtml = linked
						.map(
							( p ) =>
								`<a class="gp-album-viewer__person-link" href="${ escapeHtml(
									`${ baseUrl }/${ encodeURIComponent(
										p.id
									) }`
								) }">${ escapeHtml( p.full_name ) }</a>`
						)
						.join( ', ' );
					avPersons.innerHTML = `<span class="gp-album-viewer__persons-label">${ escapeHtml(
						i18n.relatedPersons || ''
					) }</span> ${ linksHtml }`;
					avPersons.hidden = false;
				}
			}

			modeBtns.forEach( ( b ) => {
				const m = b.getAttribute( 'data-gp-av-mode' );
				const active = m === state.viewerMode;
				b.classList.toggle( 'is-active', active );
				b.setAttribute( 'aria-pressed', active ? 'true' : 'false' );
			} );

			if ( state.viewerMode === 'grid' ) {
				if ( avGridWrap ) {
					avGridWrap.hidden = false;
				}
				if ( avSlideWrap ) {
					avSlideWrap.hidden = true;
				}
				if ( avGrid ) {
					avGrid.innerHTML = imgs
						.map( ( img, idx ) => {
							const thumb = img.thumb_url || img.image_url || '';
							return `<button type="button" class="gp-album-viewer__grid-item" data-gp-av-pick="${ idx }" aria-label="${ escapeHtml(
								`${ img.title || album.title } (${ idx + 1 }/${
									imgs.length
								})`
							) }">
								<img src="${ escapeHtml( thumb ) }" alt="${ escapeHtml(
									img.title || album.title
								) }" loading="lazy" decoding="async">
								<span class="gp-album-viewer__grid-num">${ idx + 1 }</span>
							</button>`;
						} )
						.join( '' );
				}
			} else {
				if ( avGridWrap ) {
					avGridWrap.hidden = true;
				}
				if ( avSlideWrap ) {
					avSlideWrap.hidden = false;
				}
				if ( imgs.length > 0 ) {
					const idx = Math.max(
						0,
						Math.min( state.slideIndex, imgs.length - 1 )
					);
					state.slideIndex = idx;
					const cur = imgs[ idx ];
					if ( avImg ) {
						const thumb = cur.thumb_url || '';
						const full = cur.image_url || thumb;
						avImg.src = full;
						if ( thumb && full && thumb !== full && cur.width ) {
							avImg.srcset = `${ thumb } 480w, ${ full } ${ cur.width }w`;
							avImg.sizes = '92vw';
						} else {
							avImg.removeAttribute( 'srcset' );
							avImg.removeAttribute( 'sizes' );
						}
						avImg.alt = cur.title || album.title || '';
					}
					if ( avImgTitle ) {
						avImgTitle.textContent = cur.title || album.title || '';
					}
					if ( avCounter ) {
						avCounter.textContent = `${ idx + 1 } / ${
							imgs.length
						}`;
					}
					if ( avDesc ) {
						avDesc.textContent =
							cur.description || album.description || '';
					}
					if ( avStrip ) {
						avStrip.innerHTML = imgs
							.map( ( im, sIdx ) => {
								const tUrl = im.thumb_url || im.image_url || '';
								return `<button type="button" class="gp-album-viewer__strip-btn ${
									sIdx === idx ? 'is-active' : ''
								}" data-gp-av-pick="${ sIdx }" aria-label="${ escapeHtml(
									`${ sIdx + 1 } / ${ imgs.length }`
								) }"><img src="${ escapeHtml(
									tUrl
								) }" alt="" loading="lazy"></button>`;
							} )
							.join( '' );
						const activeThumb =
							avStrip.querySelector( '.is-active' );
						activeThumb?.scrollIntoView( {
							block: 'nearest',
							inline: 'center',
						} );
					}
					preloadNextSlide();
				}
			}
		}

		async function openAlbumViewer(
			albumId,
			mode = 'grid',
			index = 0,
			trigger = null,
			pushHistory = true
		) {
			if ( ! viewer ) {
				return;
			}
			let album = state.albums.find( ( a ) => a.id === albumId ) || null;
			if ( ! album && cfg.apiAlbumBase ) {
				try {
					const headers = {};
					if ( cfg.nonce ) {
						headers[ 'X-WP-Nonce' ] = cfg.nonce;
					}
					const res = await fetch(
						`${ cfg.apiAlbumBase }${ encodeURIComponent(
							albumId
						) }`,
						{ credentials: 'same-origin', headers }
					);
					if ( res.ok ) {
						album = await res.json();
					}
				} catch ( e ) {
					album = null;
				}
			}
			if ( ! album ) {
				return;
			}
			state.activeAlbum = album;
			state.viewerMode = mode === 'slide' ? 'slide' : 'grid';
			state.slideIndex = Math.max( 0, index );
			state.triggerEl = trigger || viewer.ownerDocument.activeElement;
			viewer.hidden = false;
			document.body.style.overflow = 'hidden';
			renderViewer();
			syncViewerUrl(
				album.id,
				state.viewerMode,
				state.slideIndex,
				pushHistory
			);
			const closeBtn = viewer.querySelector( '[data-gp-av-close]' );
			closeBtn?.focus();

			const openedId = album.id;
			trackPublicAlbumView( openedId ).then( ( res ) => {
				if ( ! res || typeof res.total !== 'number' ) {
					return;
				}
				album.view_count = res.total;
				const tileEl = listEl?.querySelector(
					`[data-gp-album-id="${ openedId }"]`
				);
				if ( tileEl ) {
					const numEl = tileEl.querySelector(
						'[data-gp-tile-views-num]'
					);
					const srEl = tileEl.querySelector(
						'[data-gp-tile-views-sr]'
					);
					if ( numEl ) {
						numEl.textContent = res.total.toLocaleString( 'vi-VN' );
					}
					if ( srEl ) {
						srEl.textContent = formatViewsLabel( res.total );
					}
				}
				if ( state.activeAlbum?.id === openedId ) {
					renderViewer();
				}
			} );
		}

		function closeAlbumViewer( fromPopstate = false ) {
			if ( ! viewer || viewer.hidden ) {
				return;
			}
			viewer.hidden = true;
			document.body.style.overflow = '';
			state.activeAlbum = null;
			if ( ! fromPopstate ) {
				if ( state.pushedUrl ) {
					state.pushedUrl = false;
					syncViewerUrl( null, 'grid', 0, false );
				} else {
					syncViewerUrl( null, 'grid', 0, false );
				}
			}
			if (
				state.triggerEl &&
				typeof state.triggerEl.focus === 'function'
			) {
				state.triggerEl.focus();
			}
			state.triggerEl = null;
		}

		function stepSlide( delta ) {
			const imgs = state.activeAlbum?.images || [];
			if ( imgs.length < 2 ) {
				return;
			}
			state.slideIndex =
				( state.slideIndex + delta + imgs.length ) % imgs.length;
			renderViewer();
			syncViewerUrl(
				state.activeAlbum.id,
				'slide',
				state.slideIndex,
				false
			);
		}

		listEl?.addEventListener( 'click', ( ev ) => {
			const btn = ev.target.closest( '[data-gp-open-album]' );
			if ( ! btn ) {
				return;
			}
			const albumId = btn.getAttribute( 'data-gp-open-album' ) || '';
			const mode = btn.getAttribute( 'data-gp-open-mode' ) || 'grid';
			const idx = parseInt(
				btn.getAttribute( 'data-gp-open-index' ) || '0',
				10
			);
			openAlbumViewer( albumId, mode, idx, btn, true );
		} );

		if ( viewer ) {
			viewer
				.querySelector( '[data-gp-av-close]' )
				?.addEventListener( 'click', () => closeAlbumViewer( false ) );
			viewer
				.querySelector( '[data-gp-av-prev]' )
				?.addEventListener( 'click', () => stepSlide( -1 ) );
			viewer
				.querySelector( '[data-gp-av-next]' )
				?.addEventListener( 'click', () => stepSlide( 1 ) );

			modeBtns.forEach( ( b ) => {
				b.addEventListener( 'click', () => {
					const m = b.getAttribute( 'data-gp-av-mode' ) || 'grid';
					state.viewerMode = m;
					renderViewer();
					if ( state.activeAlbum ) {
						syncViewerUrl(
							state.activeAlbum.id,
							m,
							state.slideIndex,
							false
						);
					}
				} );
			} );

			viewer.addEventListener( 'click', ( ev ) => {
				const pick = ev.target.closest( '[data-gp-av-pick]' );
				if ( pick ) {
					const idx = parseInt(
						pick.getAttribute( 'data-gp-av-pick' ) || '0',
						10
					);
					state.viewerMode = 'slide';
					state.slideIndex = idx;
					renderViewer();
					if ( state.activeAlbum ) {
						syncViewerUrl(
							state.activeAlbum.id,
							'slide',
							idx,
							false
						);
					}
				}
			} );

			let touchStartX = 0;
			viewer.addEventListener(
				'touchstart',
				( ev ) => {
					touchStartX = ev.changedTouches?.[ 0 ]?.clientX || 0;
				},
				{ passive: true }
			);
			viewer.addEventListener(
				'touchend',
				( ev ) => {
					if ( state.viewerMode !== 'slide' ) {
						return;
					}
					const dx =
						( ev.changedTouches?.[ 0 ]?.clientX || 0 ) -
						touchStartX;
					if ( Math.abs( dx ) > 45 ) {
						stepSlide( dx > 0 ? -1 : 1 );
					}
				},
				{ passive: true }
			);

			document.addEventListener( 'keydown', ( ev ) => {
				if (
					viewer.hidden ||
					( uploadModal && ! uploadModal.hidden ) ||
					document.body.classList.contains( 'swal2-shown' )
				) {
					return;
				}
				if ( ev.key === 'Escape' ) {
					ev.preventDefault();
					closeAlbumViewer( false );
				} else if (
					ev.key === 'ArrowLeft' &&
					state.viewerMode === 'slide'
				) {
					ev.preventDefault();
					stepSlide( -1 );
				} else if (
					ev.key === 'ArrowRight' &&
					state.viewerMode === 'slide'
				) {
					ev.preventDefault();
					stepSlide( 1 );
				} else if ( ev.key === 'Tab' ) {
					const focusables = getFocusableElements( viewer );
					if ( focusables.length === 0 ) {
						return;
					}
					const first = focusables[ 0 ];
					const last = focusables[ focusables.length - 1 ];
					const activeEl = viewer.ownerDocument.activeElement;
					if ( ev.shiftKey && activeEl === first ) {
						ev.preventDefault();
						last.focus();
					} else if ( ! ev.shiftKey && activeEl === last ) {
						ev.preventDefault();
						first.focus();
					}
				}
			} );

			window.addEventListener( 'popstate', () => {
				const sp = new URLSearchParams( window.location.search );
				const alb = sp.get( 'album' );
				if ( ! alb ) {
					closeAlbumViewer( true );
				} else {
					const anh = parseInt( sp.get( 'anh' ) || '0', 10 );
					openAlbumViewer(
						alb,
						anh > 0 ? 'slide' : 'grid',
						Math.max( 0, anh - 1 ),
						null,
						false
					);
				}
			} );

			// Mở sẵn nếu URL có ?album=<id>(&anh=<k>)
			const initialSp = new URLSearchParams( window.location.search );
			const initAlbum = initialSp.get( 'album' );
			if ( initAlbum ) {
				const initAnh = parseInt( initialSp.get( 'anh' ) || '0', 10 );
				openAlbumViewer(
					initAlbum,
					initAnh > 0 ? 'slide' : 'grid',
					Math.max( 0, initAnh - 1 ),
					null,
					false
				);
			}
		}

		// ===== Modal tải album ảnh công khai =====
		const openUploadBtn = root.querySelector(
			'[data-gp-gallery-open-upload]'
		);
		const addPhotosViewerBtn = root.querySelector(
			'[data-gp-av-add-photos]'
		);
		const uploadModal = root.querySelector( '[data-gp-upload-modal]' );
		const uploadForm = root.querySelector( '[data-gp-upload-form]' );
		const uploadMsg = root.querySelector( '[data-gp-upload-msg]' );
		const uploadSubmit = root.querySelector( '[data-gp-upload-submit]' );
		const uploadTitleEl = root.querySelector( '[data-gp-upload-title]' );
		const uploadAlbumNameEl = root.querySelector(
			'[data-gp-upload-album-name]'
		);
		const uploadAlbumIdInput = root.querySelector(
			'[data-gp-upload-album-id]'
		);
		const uploadCatDateGrid = root.querySelector(
			'[data-gp-upload-catdate-grid]'
		);
		const uploadAlbumOnlyFields = root.querySelectorAll(
			'[data-gp-upload-album-only]'
		);
		const upPersonsChips = root.querySelector(
			'[data-gp-upload-persons-chips]'
		);
		const upPersonsSearch = root.querySelector(
			'[data-gp-upload-persons-search]'
		);
		const upPersonsList = root.querySelector(
			'[data-gp-upload-persons-list]'
		);

		function renderUploadPersonChips() {
			if ( ! upPersonsChips ) {
				return;
			}
			upPersonsChips.innerHTML = state.uploadPersonIds
				.map( ( pid ) => {
					const p = personsById.get( pid );
					if ( ! p ) {
						return '';
					}
					return `<span class="gp-up-persons__chip">
						<span>${ escapeHtml( p.full_name ) }</span>
						<button type="button" data-gp-rm-person="${ escapeHtml(
							p.id
						) }" aria-label="${ escapeHtml(
							`${ i18n.removePerson || '' } ${
								p.full_name
							}`.trim()
						) }">&times;</button>
					</span>`;
				} )
				.join( '' );
		}

		function renderUploadPersonMenu( query ) {
			if ( ! upPersonsList ) {
				return;
			}
			const normQ = normalizeViText( query );
			const selectedSet = new Set( state.uploadPersonIds );
			const matches = [];
			for ( let i = 0; i < personsList.length; i++ ) {
				const p = personsList[ i ];
				if ( selectedSet.has( p.id ) ) {
					continue;
				}
				if (
					! normQ ||
					normalizeViText( p.full_name ).includes( normQ )
				) {
					matches.push( p );
				}
				if ( matches.length >= 15 ) {
					break;
				}
			}
			if ( matches.length === 0 ) {
				upPersonsList.innerHTML = `<div class="gp-up-persons__empty">${ escapeHtml(
					i18n.noPersonMatch || ''
				) }</div>`;
			} else {
				upPersonsList.innerHTML = matches
					.map( ( p ) => {
						const gen =
							p.generation !== null && p.generation !== undefined
								? ` · ${ i18n.genPrefix || '' } ${
										p.generation
								  }`
								: '';
						return `<button type="button" role="option" class="gp-up-persons__opt" data-gp-add-person="${ escapeHtml(
							p.id
						) }">${ escapeHtml(
							`${ p.full_name }${ gen }`
						) }</button>`;
					} )
					.join( '' );
			}
			upPersonsList.hidden = false;
		}

		upPersonsChips?.addEventListener( 'click', ( ev ) => {
			const rm = ev.target.closest( '[data-gp-rm-person]' );
			if ( ! rm ) {
				return;
			}
			const pid = rm.getAttribute( 'data-gp-rm-person' ) || '';
			state.uploadPersonIds = state.uploadPersonIds.filter(
				( x ) => x !== pid
			);
			renderUploadPersonChips();
		} );

		upPersonsSearch?.addEventListener( 'focus', () => {
			renderUploadPersonMenu( upPersonsSearch.value );
		} );
		upPersonsSearch?.addEventListener( 'input', () => {
			renderUploadPersonMenu( upPersonsSearch.value );
		} );
		upPersonsSearch?.addEventListener( 'blur', () => {
			window.setTimeout( () => {
				if ( upPersonsList ) {
					upPersonsList.hidden = true;
				}
			}, 160 );
		} );
		upPersonsList?.addEventListener( 'mousedown', ( ev ) => {
			const opt = ev.target.closest( '[data-gp-add-person]' );
			if ( ! opt ) {
				return;
			}
			ev.preventDefault();
			const pid = opt.getAttribute( 'data-gp-add-person' ) || '';
			if (
				pid &&
				! state.uploadPersonIds.includes( pid ) &&
				state.uploadPersonIds.length < 50
			) {
				state.uploadPersonIds.push( pid );
				renderUploadPersonChips();
			}
			if ( upPersonsSearch ) {
				upPersonsSearch.value = '';
			}
			upPersonsList.hidden = true;
		} );

		function applyUploadModalMode( targetAlbum ) {
			const isAddMode = Boolean( targetAlbum && targetAlbum.id );
			if ( uploadAlbumIdInput ) {
				uploadAlbumIdInput.value = isAddMode ? targetAlbum.id : '';
			}
			if ( uploadTitleEl ) {
				uploadTitleEl.textContent = isAddMode
					? i18n.uploadModalAddTitle || ''
					: i18n.uploadModalCreateTitle || '';
			}
			if ( uploadAlbumNameEl ) {
				uploadAlbumNameEl.textContent = isAddMode
					? targetAlbum.title || ''
					: '';
				uploadAlbumNameEl.hidden = ! isAddMode;
			}
			uploadAlbumOnlyFields.forEach( ( el ) => {
				el.hidden = isAddMode;
			} );
			if ( uploadCatDateGrid ) {
				uploadCatDateGrid.classList.toggle(
					'is-single-col',
					isAddMode
				);
			}
		}

		function formatSwalProgress( pct, count ) {
			const tpl = i18n.swalUploadProgress || '%1$d%% · %2$d';
			return tpl
				.replace( '%1$d', String( pct ) )
				.replace( '%%', '%' )
				.replace( '%2$d', String( count ) );
		}

		function sendUploadXhr( url, fd, headers, onProgress, onUploadDone ) {
			return new Promise( ( resolve, reject ) => {
				const xhr = new window.XMLHttpRequest();
				xhr.open( 'POST', url, true );
				xhr.withCredentials = true;
				xhr.timeout = 180000;
				Object.entries( headers ).forEach( ( [ k, v ] ) => {
					if ( v ) {
						xhr.setRequestHeader( k, v );
					}
				} );
				xhr.upload.addEventListener( 'progress', ( ev ) => {
					if ( ev.lengthComputable && ev.total > 0 ) {
						const pct = Math.min(
							100,
							Math.round( ( ev.loaded / ev.total ) * 100 )
						);
						onProgress( pct );
					}
				} );
				xhr.upload.addEventListener( 'load', () => {
					onUploadDone();
				} );
				xhr.addEventListener( 'load', () => {
					let json = {};
					try {
						json = JSON.parse( xhr.responseText || '{}' );
					} catch ( e ) {
						json = {};
					}
					resolve( {
						ok: xhr.status >= 200 && xhr.status < 300,
						status: xhr.status,
						json,
					} );
				} );
				xhr.addEventListener( 'error', () => {
					reject(
						new Error(
							i18n.swalNetworkError || i18n.uploadError || ''
						)
					);
				} );
				xhr.addEventListener( 'timeout', () => {
					reject(
						new Error(
							i18n.swalNetworkError || i18n.uploadError || ''
						)
					);
				} );
				xhr.send( fd );
			} );
		}

		async function openUploadModal( targetAlbum = null ) {
			if ( ! uploadModal ) {
				return;
			}
			// Tải sớm SweetAlert2 để lúc bấm Gửi thường đã sẵn sàng (GP-22)
			loadSwal().catch( () => {} );
			applyUploadModalMode( targetAlbum );
			uploadModal.hidden = false;
			if ( uploadMsg ) {
				uploadMsg.textContent = '';
				uploadMsg.className = 'gp-gallery-upload-form__msg';
			}
			if ( ! cfg.isEditor && cfg.apiGuestToken ) {
				const tok = await fetchGuestToken(
					cfg.apiGuestToken,
					'gallery_submit'
				);
				state.formToken = tok.form_token || '';
			}
		}

		function closeUploadModal() {
			if ( uploadModal ) {
				uploadModal.hidden = true;
			}
			applyUploadModalMode( null );
		}

		openUploadBtn?.addEventListener( 'click', () =>
			openUploadModal( null )
		);
		addPhotosViewerBtn?.addEventListener( 'click', () => {
			if ( state.activeAlbum ) {
				openUploadModal( state.activeAlbum );
			}
		} );
		uploadModal
			?.querySelectorAll( '[data-gp-upload-close]' )
			.forEach( ( b ) =>
				b.addEventListener( 'click', closeUploadModal )
			);
		uploadModal?.addEventListener( 'click', ( ev ) => {
			if ( ev.target === uploadModal ) {
				closeUploadModal();
			}
		} );

		uploadForm?.addEventListener( 'submit', async ( ev ) => {
			ev.preventDefault();
			const fileInput = uploadForm.querySelector( 'input[type="file"]' );
			const files = fileInput?.files ? Array.from( fileInput.files ) : [];
			if ( files.length === 0 ) {
				if ( uploadMsg ) {
					uploadMsg.textContent = i18n.needFilesError || '';
					uploadMsg.className = 'gp-gallery-upload-form__msg is-err';
				}
				return;
			}
			if ( files.length > 10 ) {
				if ( uploadMsg ) {
					uploadMsg.textContent = i18n.maxFilesError || '';
					uploadMsg.className = 'gp-gallery-upload-form__msg is-err';
				}
				return;
			}
			if ( ! cfg.isEditor ) {
				const nameEl =
					uploadForm.elements.namedItem( 'submitter_name' );
				if ( ! nameEl || ! String( nameEl.value || '' ).trim() ) {
					if ( uploadMsg ) {
						uploadMsg.textContent = i18n.needNameError || '';
						uploadMsg.className =
							'gp-gallery-upload-form__msg is-err';
					}
					return;
				}
			}

			if ( uploadSubmit ) {
				uploadSubmit.disabled = true;
			}
			if ( uploadMsg ) {
				uploadMsg.textContent = '';
				uploadMsg.className = 'gp-gallery-upload-form__msg';
			}

			const targetAlbumId = ( uploadAlbumIdInput?.value || '' ).trim();
			const isAddition = targetAlbumId !== '';
			const confirmButtonColor = getThemePrimaryColor();

			let Swal = null;
			try {
				Swal = await loadSwal();
			} catch ( e ) {
				Swal = null;
			}

			try {
				if ( Swal ) {
					Swal.fire( {
						title: i18n.swalUploadingTitle || '',
						html: `<div class="gp-swal-progress"><p class="gp-swal-progress__status" data-gp-swal-status>${ escapeHtml(
							formatSwalProgress( 0, files.length )
						) }</p><progress class="gp-swal-progress__bar" data-gp-swal-bar max="100" value="0"></progress><p class="gp-swal-progress__sub">${ escapeHtml(
							i18n.swalDoNotClose || ''
						) }</p></div>`,
						allowOutsideClick: false,
						allowEscapeKey: false,
						showConfirmButton: false,
						customClass: { popup: 'gp-swal-popup' },
						didOpen: () => {
							Swal.showLoading();
						},
					} );
				} else if ( uploadMsg ) {
					uploadMsg.textContent = formatSwalProgress(
						0,
						files.length
					);
					uploadMsg.className = 'gp-gallery-upload-form__msg';
				}

				const updateProgressUi = ( pct, processing ) => {
					const statusText =
						processing || pct >= 100
							? i18n.swalProcessing || ''
							: formatSwalProgress( pct, files.length );
					if ( Swal ) {
						const container = Swal?.getHtmlContainer?.();
						if ( ! container ) {
							return;
						}
						const statusNode = container.querySelector(
							'[data-gp-swal-status]'
						);
						const barNode =
							container.querySelector( '[data-gp-swal-bar]' );
						if ( barNode ) {
							barNode.value = processing ? 100 : pct;
						}
						if ( statusNode ) {
							statusNode.textContent = statusText;
						}
					} else if ( uploadMsg ) {
						uploadMsg.textContent = statusText;
						uploadMsg.className = 'gp-gallery-upload-form__msg';
					}
				};

				const fd = new FormData();
				files.forEach( ( f ) => fd.append( 'files[]', f ) );
				if ( isAddition ) {
					fd.append( 'album_id', targetAlbumId );
				}
				const fieldNames = isAddition
					? [
							'description',
							'taken_at',
							'submitter_name',
							'submitter_contact',
							'hp_website',
					  ]
					: [
							'title',
							'description',
							'category',
							'taken_at',
							'submitter_name',
							'submitter_contact',
							'hp_website',
					  ];
				fieldNames.forEach( ( name ) => {
					const el = uploadForm.elements.namedItem( name );
					if ( el && 'value' in el && el.value !== '' ) {
						fd.append( name, el.value );
					}
				} );
				if ( ! isAddition && state.uploadPersonIds.length > 0 ) {
					fd.append(
						'person_ids',
						JSON.stringify( state.uploadPersonIds )
					);
				}

				if ( ! cfg.isEditor ) {
					if ( ! state.formToken && cfg.apiGuestToken ) {
						const tok = await fetchGuestToken(
							cfg.apiGuestToken,
							'gallery_submit'
						);
						state.formToken = tok.form_token || '';
					}
					fd.append( 'form_token', state.formToken );
					const recTok = await getRecaptchaToken( 'gallery_submit' );
					if ( recTok ) {
						fd.append( 'recaptcha_token', recTok );
					}
				}

				const headers = {};
				if ( cfg.nonce ) {
					headers[ 'X-WP-Nonce' ] = cfg.nonce;
				}

				const res = await sendUploadXhr(
					cfg.apiSubmit,
					fd,
					headers,
					( pct ) => updateProgressUi( pct, false ),
					() => updateProgressUi( 100, true )
				);

				if ( ! res.ok ) {
					throw new Error(
						res.json?.message || i18n.uploadError || ''
					);
				}

				const successText = isAddition
					? i18n.swalSuccessAddText || ''
					: i18n.swalSuccessCreateText || '';

				if ( Swal ) {
					closeUploadModal();
				}
				uploadForm.reset();
				if ( ! Swal && isAddition && uploadAlbumIdInput ) {
					uploadAlbumIdInput.value = targetAlbumId;
				}
				state.uploadPersonIds = [];
				renderUploadPersonChips();
				if ( uploadMsg ) {
					if ( Swal ) {
						uploadMsg.textContent = '';
						uploadMsg.className = 'gp-gallery-upload-form__msg';
					} else {
						uploadMsg.textContent = successText;
						uploadMsg.className =
							'gp-gallery-upload-form__msg is-ok';
					}
				}
				state.formToken = '';

				if ( cfg.isEditor ) {
					if ( isAddition && res.json?.album ) {
						const updatedAlb = res.json.album;
						const idx = state.albums.findIndex(
							( a ) => a.id === updatedAlb.id
						);
						if ( idx >= 0 ) {
							state.albums[ idx ] = updatedAlb;
						}
						renderTimeline();
						if ( state.activeAlbum?.id === updatedAlb.id ) {
							state.activeAlbum = updatedAlb;
							renderViewer();
						}
					} else {
						loadPage( 1, false );
					}
				}

				if ( Swal ) {
					Swal.fire( {
						icon: 'success',
						title: i18n.swalSuccessTitle || '',
						text: successText,
						timer: 3000,
						timerProgressBar: true,
						showConfirmButton: true,
						confirmButtonText: i18n.swalConfirmClose || '',
						confirmButtonColor,
						customClass: { popup: 'gp-swal-popup' },
					} );
				}
			} catch ( err ) {
				const errText = err?.message || i18n.uploadError || '';
				if ( Swal ) {
					Swal.fire( {
						icon: 'error',
						title: i18n.swalErrorTitle || '',
						text: errText,
						confirmButtonText: i18n.swalConfirmClose || '',
						confirmButtonColor,
						customClass: { popup: 'gp-swal-popup' },
					} );
				} else if ( uploadMsg ) {
					uploadMsg.textContent = errText;
					uploadMsg.className = 'gp-gallery-upload-form__msg is-err';
				}
			} finally {
				if ( uploadSubmit ) {
					uploadSubmit.disabled = false;
				}
			}
		} );
	} );
}

export function initReminderSignupBlocks() {
	const sections = document.querySelectorAll( '[data-gp-reminder]' );
	sections.forEach( ( root ) => {
		let cfg;
		try {
			cfg = JSON.parse( root.getAttribute( 'data-gp-reminder' ) || '{}' );
		} catch ( e ) {
			return;
		}
		const i18n = cfg.i18n || {};
		const form = root.querySelector( '[data-gp-reminder-form]' );
		const msg = root.querySelector( '[data-gp-reminder-msg]' );
		const submitBtn = root.querySelector( '[data-gp-reminder-submit]' );
		let formToken = '';

		if ( cfg.apiGuestToken ) {
			fetchGuestToken( cfg.apiGuestToken, 'reminder_subscribe' )
				.then( ( d ) => {
					formToken = d.form_token || '';
				} )
				.catch( () => {} );
		}

		form?.addEventListener( 'submit', async ( ev ) => {
			ev.preventDefault();
			const emailEl = form.elements.namedItem( 'email' );
			const daysEl = form.elements.namedItem( 'days_before' );
			const longevityEl = form.elements.namedItem( 'notify_longevity' );
			const hpEl = form.elements.namedItem( 'hp_website' );
			const email = emailEl?.value?.trim() || '';
			if ( ! email ) {
				return;
			}
			if ( submitBtn ) {
				submitBtn.disabled = true;
			}
			if ( msg ) {
				msg.textContent = i18n.submitting || '';
				msg.className = 'gp-reminder-form__msg';
			}

			try {
				const recTok = await getRecaptchaToken( 'reminder_subscribe' );
				const res = await fetch( cfg.apiSubscribe, {
					method: 'POST',
					credentials: 'same-origin',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify( {
						email,
						days_before: daysEl?.value || '7,1',
						notify_longevity: longevityEl
							? Boolean( longevityEl.checked )
							: true,
						hp_website: hpEl?.value || '',
						form_token: formToken,
						recaptcha_token: recTok,
					} ),
				} );
				const json = await res.json().catch( () => ( {} ) );
				if ( ! res.ok ) {
					throw new Error( json.message || i18n.error || '' );
				}
				if ( msg ) {
					msg.textContent = json.message || i18n.success || '';
					msg.className = 'gp-reminder-form__msg is-ok';
				}
				form.reset();
			} catch ( err ) {
				if ( msg ) {
					msg.textContent = err?.message || i18n.error || '';
					msg.className = 'gp-reminder-form__msg is-err';
				}
			} finally {
				if ( submitBtn ) {
					submitBtn.disabled = false;
				}
			}
		} );
	} );
}

export function initA11yControls() {
	const toggles = document.querySelectorAll( '[data-gp-a11y-toggle]' );
	if ( ! toggles.length ) {
		return;
	}

	const applyPrefs = ( scale, contrast ) => {
		const safeScale = [ 100, 115, 130 ].includes( Number( scale ) )
			? Number( scale )
			: 100;
		document.documentElement.style.fontSize = `${ safeScale }%`;
		document.documentElement.classList.toggle(
			'gp-high-contrast',
			Boolean( contrast )
		);
		try {
			window.localStorage.setItem( 'gp_font_scale', String( safeScale ) );
			window.localStorage.setItem(
				'gp_high_contrast',
				contrast ? '1' : '0'
			);
		} catch ( e ) {
			// ignore storage quota errors
		}
		document.querySelectorAll( '[data-gp-font-scale]' ).forEach( ( b ) => {
			b.classList.toggle(
				'is-active',
				Number( b.getAttribute( 'data-gp-font-scale' ) ) === safeScale
			);
		} );
		document
			.querySelectorAll( '[data-gp-contrast-toggle]' )
			.forEach( ( b ) => {
				b.setAttribute( 'aria-pressed', contrast ? 'true' : 'false' );
				b.classList.toggle( 'is-active', Boolean( contrast ) );
			} );
	};

	const readPrefs = () => {
		let scale = 100;
		let contrast = false;
		try {
			scale =
				parseInt(
					window.localStorage.getItem( 'gp_font_scale' ) || '100',
					10
				) || 100;
			contrast =
				window.localStorage.getItem( 'gp_high_contrast' ) === '1';
		} catch ( e ) {
			// ignore
		}
		return { scale, contrast };
	};

	const init = readPrefs();
	applyPrefs( init.scale, init.contrast );

	toggles.forEach( ( btn ) => {
		const panel = btn
			.closest( '.gp-a11y' )
			?.querySelector( '[data-gp-a11y-panel]' );
		if ( ! panel ) {
			return;
		}
		btn.addEventListener( 'click', ( ev ) => {
			ev.stopPropagation();
			const open = panel.hidden;
			panel.hidden = ! open;
			btn.setAttribute( 'aria-expanded', open ? 'true' : 'false' );
		} );
		panel.addEventListener( 'click', ( ev ) => ev.stopPropagation() );
	} );

	document.addEventListener( 'click', () => {
		document
			.querySelectorAll( '[data-gp-a11y-panel]' )
			.forEach( ( p ) => ( p.hidden = true ) );
		toggles.forEach( ( b ) => b.setAttribute( 'aria-expanded', 'false' ) );
	} );

	document.querySelectorAll( '[data-gp-font-scale]' ).forEach( ( btn ) => {
		btn.addEventListener( 'click', () => {
			const cur = readPrefs();
			const nextScale = parseInt(
				btn.getAttribute( 'data-gp-font-scale' ) || '100',
				10
			);
			applyPrefs( nextScale, cur.contrast );
		} );
	} );

	document
		.querySelectorAll( '[data-gp-contrast-toggle]' )
		.forEach( ( btn ) => {
			btn.addEventListener( 'click', () => {
				const cur = readPrefs();
				applyPrefs( cur.scale, ! cur.contrast );
			} );
		} );
}
