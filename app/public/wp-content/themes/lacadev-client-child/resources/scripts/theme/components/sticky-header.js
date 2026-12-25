/**
 * Sticky Header — thêm/gỡ class `.is-scrolled` khi cuộn trang.
 */
( () => {
	const header = document.getElementById( 'header' );
	if ( ! header ) {
		return;
	}

	const onScroll = () => {
		header.classList.toggle( 'is-scrolled', window.scrollY > 4 );
	};

	onScroll();
	window.addEventListener( 'scroll', onScroll, { passive: true } );
} )();
