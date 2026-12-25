/**
 * Floating Contact & Back-to-Top button.
 */
( () => {
	const group = document.getElementById( 'floating-contact-group' );
	const toggleBtn = document.getElementById( 'floating-contact-toggle' );
	const backToTop = document.getElementById( 'floating-back-to-top' );

	if ( toggleBtn && group ) {
		toggleBtn.addEventListener( 'click', () => {
			const isHidden = group.classList.toggle( 'is-hidden' );
			const isOpen = ! isHidden;
			toggleBtn.classList.toggle( 'is-active', isOpen );
			toggleBtn.setAttribute( 'aria-expanded', String( isOpen ) );
		} );
	}

	if ( backToTop ) {
		const updateVisibility = () => {
			backToTop.classList.toggle( 'is-visible', window.scrollY > 600 );
		};

		updateVisibility();
		window.addEventListener( 'scroll', updateVisibility, {
			passive: true,
		} );

		backToTop.addEventListener( 'click', ( event ) => {
			event.preventDefault();
			window.scrollTo( { top: 0, behavior: 'smooth' } );
		} );
	}
} )();
