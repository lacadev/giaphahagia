/**
 * Social Share Popup — mở cửa sổ chia sẻ cho các link gắn `[data-share-popup]`.
 */
( () => {
	const links = document.querySelectorAll( 'a[data-share-popup]' );
	if ( ! links.length ) {
		return;
	}

	links.forEach( ( link ) => {
		link.addEventListener( 'click', ( event ) => {
			const href = link.getAttribute( 'href' );
			if ( ! href ) {
				return;
			}
			event.preventDefault();
			const width = 620;
			const height = 480;
			const left = Math.round( ( window.screen.width - width ) / 2 );
			const top = Math.round( ( window.screen.height - height ) / 2 );
			window.open(
				href,
				'laca-share',
				`width=${ width },height=${ height },left=${ left },top=${ top },noopener,noreferrer`
			);
		} );
	} );
} )();
