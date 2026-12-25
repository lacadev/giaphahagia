/**
 * Overlay Mobile Menu Accessibility — bổ sung Esc, focus trap và aria-hidden/aria-expanded
 * mà không gắn trùng click handler lên #btn-hamburger (parent mobile-menu.js đã gắn sẵn).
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

export function initOverlayA11y() {
	const burgerBtn = document.getElementById( 'btn-hamburger' );
	const overlay = document.getElementById( 'header-overlay' );
	if ( ! burgerBtn || ! overlay ) {
		return;
	}

	const panel = overlay.querySelector( '.header__overlay-panel' ) || overlay;
	const closeBtn = document.getElementById( 'btn-overlay-close' );

	let wasOpen = overlay.classList.contains( 'active' );

	const closeOverlay = () => {
		burgerBtn.classList.remove( 'active' );
		overlay.classList.remove( 'active' );
		document.body.classList.remove( 'menu-open' );
	};

	const syncState = () => {
		const isOpen = overlay.classList.contains( 'active' );
		overlay.setAttribute( 'aria-hidden', String( ! isOpen ) );
		burgerBtn.setAttribute( 'aria-expanded', String( isOpen ) );

		if ( isOpen && ! wasOpen ) {
			window.requestAnimationFrame( () => {
				if ( closeBtn ) {
					closeBtn.focus();
				} else {
					const focusable = getFocusable( panel );
					if ( focusable.length ) {
						focusable[ 0 ].focus();
					}
				}
			} );
		} else if ( ! isOpen && wasOpen ) {
			burgerBtn.focus();
		}

		wasOpen = isOpen;
	};

	syncState();

	const observer = new window.MutationObserver( syncState );
	observer.observe( overlay, {
		attributes: true,
		attributeFilter: [ 'class' ],
	} );

	document.addEventListener( 'keydown', ( event ) => {
		if ( ! overlay.classList.contains( 'active' ) ) {
			return;
		}

		if ( event.key === 'Escape' ) {
			event.preventDefault();
			closeOverlay();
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
}
