/**
 * Header Search Popup — mở/đóng hộp tìm kiếm, Esc, focus trap và tìm kiếm AJAX.
 */
const FOCUSABLE_SELECTOR = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])',
].join( ',' );

function getFocusable( container ) {
	return Array.from(
		container.querySelectorAll( FOCUSABLE_SELECTOR )
	).filter(
		( el ) => ! el.hasAttribute( 'hidden' ) && el.offsetParent !== null
	);
}

export function initSearchPopup() {
	const openBtn = document.getElementById( 'btn-search-open' );
	const popup = document.getElementById( 'header-search' );
	if ( ! openBtn || ! popup ) {
		return;
	}

	const panel = popup.querySelector( '.header__popup-panel' ) || popup;
	const closeBtn = document.getElementById( 'btn-search-close' );
	const backdrop = popup.querySelector( '.header__popup-backdrop' );
	const input = document.getElementById( 'header-search-input' );
	const resultsEl = document.getElementById( 'header-search-results' );

	let debounceTimer = null;
	let abortController = null;

	const isOpen = () => popup.classList.contains( 'active' );

	const open = () => {
		popup.classList.add( 'active' );
		popup.setAttribute( 'aria-hidden', 'false' );
		document.body.classList.add( 'menu-open' );
		if ( input ) {
			window.requestAnimationFrame( () => input.focus() );
		}
	};

	const close = () => {
		if ( ! isOpen() ) {
			return;
		}
		popup.classList.remove( 'active' );
		popup.setAttribute( 'aria-hidden', 'true' );
		document.body.classList.remove( 'menu-open' );
		openBtn.focus();
	};

	openBtn.addEventListener( 'click', open );
	if ( closeBtn ) {
		closeBtn.addEventListener( 'click', close );
	}
	if ( backdrop ) {
		backdrop.addEventListener( 'click', close );
	}

	document.addEventListener( 'keydown', ( event ) => {
		if ( ! isOpen() ) {
			return;
		}

		if ( event.key === 'Escape' ) {
			event.preventDefault();
			close();
			return;
		}

		if ( event.key === 'Tab' ) {
			const focusable = getFocusable( panel );
			if ( ! focusable.length ) {
				return;
			}
			const first = focusable[ 0 ];
			const last = focusable[ focusable.length - 1 ];

			const activeEl = panel.ownerDocument.activeElement;
			if ( event.shiftKey && activeEl === first ) {
				event.preventDefault();
				last.focus();
			} else if ( ! event.shiftKey && activeEl === last ) {
				event.preventDefault();
				first.focus();
			}
		}
	} );

	if ( input && resultsEl ) {
		const loadingText = resultsEl.dataset.loadingText || '';
		const errorText = resultsEl.dataset.errorText || '';

		const runSearch = async ( keyword ) => {
			if (
				typeof window.themeSearch === 'undefined' ||
				! window.themeSearch.ajaxurl
			) {
				return;
			}

			if ( abortController ) {
				abortController.abort();
			}
			abortController = new window.AbortController();

			resultsEl.textContent = loadingText;

			const params = new URLSearchParams( {
				action: 'ajax_search',
				s: keyword,
				nonce: window.themeSearch.nonce || '',
			} );

			try {
				const response = await window.fetch(
					`${ window.themeSearch.ajaxurl }?${ params.toString() }`,
					{ signal: abortController.signal }
				);
				if ( ! response.ok ) {
					throw new Error( `HTTP ${ response.status }` );
				}
				const html = await response.text();
				resultsEl.innerHTML = html;
			} catch ( err ) {
				if ( err && err.name === 'AbortError' ) {
					return;
				}
				resultsEl.textContent = errorText;
			}
		};

		input.addEventListener( 'input', () => {
			const keyword = input.value.trim();
			window.clearTimeout( debounceTimer );
			if ( keyword.length < 2 ) {
				resultsEl.textContent = '';
				return;
			}
			debounceTimer = window.setTimeout( () => {
				runSearch( keyword );
			}, 300 );
		} );
	}
}
