/**
 * Service Worker cho child theme lacadev-client-child (site gia phả — GP-08 P11).
 *
 * - Precache tài nguyên tĩnh cơ bản.
 * - App shell `/gia-pha/*`: network-first, CHỈ lưu cache khi response có header
 *   `X-GP-Offline-Cacheable: 1` (app-shell.php chỉ gửi cho khách chưa đăng nhập, tránh lưu HTML có nonce).
 * - GET snapshot/bootstrap/events/gallery công khai: network-first, fallback cache khi mất mạng.
 * - Tuyệt đối không cache REST ghi (POST/PATCH/PUT/DELETE), `/wp-admin`, `/wp-login.php`.
 *
 * @package LacaDevClientChild
 * @version 1.2.0
 */

const CACHE_VERSION = 'lacadev-giapha-v1.2.1';
const CACHE_NAME = `lacadev-cache-${ CACHE_VERSION }`;
const API_CACHE_NAME = `lacadev-gp-api-${ CACHE_VERSION }`;

const STATIC_ASSETS = [
	'/wp-content/themes/lacadev-client-child/dist/giapha/app.css',
	'/wp-content/themes/lacadev-client-child/dist/giapha/app.js',
];

const CACHEABLE_API_PATHS = [
	'/wp-json/giapha/v1/snapshot',
	'/wp-json/giapha/v1/bootstrap',
	'/wp-json/giapha/v1/events',
	'/wp-json/giapha/v1/gallery',
];

self.addEventListener( 'install', ( event ) => {
	event.waitUntil(
		caches
			.open( CACHE_NAME )
			.then( ( cache ) =>
				Promise.allSettled(
					STATIC_ASSETS.map( ( url ) =>
						cache.add( new Request( url, { cache: 'reload' } ) )
					)
				)
			)
			.then( () => self.skipWaiting() )
	);
} );

self.addEventListener( 'activate', ( event ) => {
	event.waitUntil(
		caches
			.keys()
			.then( ( names ) =>
				Promise.all(
					names
						.filter(
							( n ) =>
								( n.startsWith( 'lacadev-cache-' ) ||
									n.startsWith( 'lacadev-gp-api-' ) ) &&
								n !== CACHE_NAME &&
								n !== API_CACHE_NAME
						)
						.map( ( n ) => caches.delete( n ) )
				)
			)
			.then( () => self.clients.claim() )
	);
} );

self.addEventListener( 'fetch', ( event ) => {
	const { request } = event;
	const url = new URL( request.url );

	if ( url.origin !== location.origin ) {
		return;
	}

	// Không bao giờ cache wp-admin, wp-login, admin-ajax hoặc request ghi
	if (
		request.method !== 'GET' ||
		url.pathname.includes( '/wp-admin' ) ||
		url.pathname.includes( '/wp-login' ) ||
		url.pathname.includes( 'admin-ajax.php' )
	) {
		return;
	}

	// GET API đọc công khai của Gia phả -> network-first, fallback cache khi mất mạng
	if (
		CACHEABLE_API_PATHS.some( ( prefix ) => url.pathname === prefix ) ||
		url.pathname.startsWith( '/wp-json/giapha/v1/persons/' )
	) {
		event.respondWith( networkFirstApi( request ) );
		return;
	}

	// Bỏ qua mọi REST endpoint khác (kể cả /media, /audit, /submissions, /health)
	if ( url.pathname.includes( '/wp-json/' ) ) {
		return;
	}

	// App shell /gia-pha/*: network-first, chỉ cache nếu có header X-GP-Offline-Cacheable: 1
	if (
		url.pathname === '/gia-pha' ||
		url.pathname.startsWith( '/gia-pha/' )
	) {
		event.respondWith( networkFirstAppShell( request ) );
		return;
	}

	if ( isStaticAsset( request ) ) {
		event.respondWith( cacheFirst( request ) );
	} else {
		event.respondWith( networkFirst( request ) );
	}
} );

function isStaticAsset( request ) {
	const url = new URL( request.url );
	const exts = [
		'.css',
		'.js',
		'.jpg',
		'.jpeg',
		'.png',
		'.gif',
		'.webp',
		'.svg',
		'.woff',
		'.woff2',
		'.ttf',
		'.eot',
		'.webmanifest',
	];
	return exts.some( ( ext ) => url.pathname.endsWith( ext ) );
}

async function networkFirstAppShell( request ) {
	try {
		const res = await fetch( request );
		if (
			res &&
			res.status === 200 &&
			res.headers.get( 'X-GP-Offline-Cacheable' ) === '1'
		) {
			const cache = await caches.open( CACHE_NAME );
			cache.put( '/gia-pha/', res.clone() );
		}
		return res;
	} catch ( err ) {
		const cached =
			( await caches.match( request ) ) ||
			( await caches.match( '/gia-pha/' ) );
		if ( cached ) {
			return cached;
		}
		return new Response(
			'<!doctype html><meta charset="utf-8"><p>Đang ngoại tuyến — vui lòng mở lại trang Gia phả khi có mạng để lưu bản ngoại tuyến.</p>',
			{
				status: 503,
				headers: { 'Content-Type': 'text/html; charset=utf-8' },
			}
		);
	}
}

async function networkFirstApi( request ) {
	try {
		const res = await fetch( request );
		if (
			res &&
			res.status === 200 &&
			res.headers.get( 'X-GP-Offline-Cacheable' ) === '1'
		) {
			const cache = await caches.open( API_CACHE_NAME );
			const headers = new Headers( res.headers );
			headers.set( 'X-GP-Cached-At', new Date().toISOString() );
			const body = await res.clone().arrayBuffer();
			const stamped = new Response( body, {
				status: res.status,
				statusText: res.statusText,
				headers,
			} );
			cache.put( request, stamped );
		}
		return res;
	} catch ( err ) {
		const cache = await caches.open( API_CACHE_NAME );
		const cached = await cache.match( request );
		if ( cached ) {
			return cached;
		}
		return new Response(
			JSON.stringify( { error: 'offline', offline: true } ),
			{
				status: 503,
				headers: { 'Content-Type': 'application/json' },
			}
		);
	}
}

async function cacheFirst( request ) {
	try {
		const cached = await caches.match( request );
		if ( cached ) {
			return cached;
		}
		const res = await fetch( request );
		if ( res && res.status === 200 ) {
			const cache = await caches.open( CACHE_NAME );
			cache.put( request, res.clone() );
		}
		return res;
	} catch ( err ) {
		return new Response( 'Offline', { status: 503 } );
	}
}

async function networkFirst( request ) {
	try {
		const res = await fetch( request );
		if ( res && res.status === 200 ) {
			const cache = await caches.open( CACHE_NAME );
			cache.put( request, res.clone() );
		}
		return res;
	} catch ( err ) {
		const cached = await caches.match( request );
		if ( cached ) {
			return cached;
		}
		return new Response( 'Offline', { status: 503 } );
	}
}

self.addEventListener( 'message', ( event ) => {
	if ( event.data && event.data.type === 'SKIP_WAITING' ) {
		self.skipWaiting();
	}
	if ( event.data && event.data.type === 'CLEAR_CACHE' ) {
		event.waitUntil(
			Promise.all( [
				caches.delete( CACHE_NAME ),
				caches.delete( API_CACHE_NAME ),
			] )
		);
	}
} );
