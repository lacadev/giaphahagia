// Tải động SweetAlert2 theo chunk riêng để không đưa vào bundle theme chính (GP-22).
let swalPromise = null;

export function loadSwal() {
	if ( window.Swal ) {
		return Promise.resolve( window.Swal );
	}
	if ( ! swalPromise ) {
		swalPromise = import(
			/* webpackChunkName: "sweetalert2" */ 'sweetalert2'
		)
			.then( ( mod ) => {
				window.Swal = mod.default;
				return mod.default;
			} )
			.catch( ( err ) => {
				swalPromise = null;
				throw err;
			} );
	}
	return swalPromise;
}

/**
 * Lấy màu nút xác nhận theo token chủ đạo đang áp dụng trên site (không ghi cứng mã hex).
 */
export function getThemePrimaryColor() {
	const rootStyles = window.getComputedStyle( document.documentElement );
	const fromVar = (
		rootStyles.getPropertyValue( '--gp-primary' ) ||
		rootStyles.getPropertyValue( '--primary-color' ) ||
		''
	).trim();
	if ( fromVar ) {
		return fromVar;
	}
	const primaryBtn = document.querySelector( '.btn-pill--primary' );
	if ( primaryBtn ) {
		const bg = window.getComputedStyle( primaryBtn ).backgroundColor;
		if ( bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ) {
			return bg;
		}
	}
	return undefined;
}
