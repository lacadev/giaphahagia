const path = require( 'path' );
const webpack = require( 'webpack' );
const CopyWebpackPlugin = require( 'copy-webpack-plugin' );
const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );
const DependencyExtractionWebpackPlugin = require( '@wordpress/dependency-extraction-webpack-plugin' );

const GIAPHA_MIT_BANNER =
	'/*! Bao gồm mã từ Gia Phả OS (https://github.com/homielab/giapha-os) — Copyright (c) 2026 HomieLab — MIT License */';

const themeRoot = path.resolve( __dirname, '../..' );
const giaphaRootDir = path.resolve( __dirname, '../scripts/giapha' );
const giaphaSrcDir = path.resolve( giaphaRootDir, 'src' );

/**
 * Patch CSS & font rules from @wordpress/scripts default config:
 * - Force postcss-loader on .css to use @tailwindcss/postcss (Tailwind v4) without reading theme postcss.config.js (v3).
 * - Keep stable font filenames (fonts/[name][ext]) so PHP can preload them.
 *
 * @param {Array} rules Default webpack module rules.
 * @return {Array} Patched webpack module rules.
 */
function patchRules( rules ) {
	return rules.map( ( rule ) => {
		if (
			rule.test instanceof RegExp &&
			rule.test.test( 'index.tsx' ) &&
			Array.isArray( rule.use )
		) {
			const patchedUse = rule.use.map( ( loader ) => {
				const loaderPath =
					typeof loader === 'string' ? loader : loader?.loader;
				if ( ! loaderPath || ! loaderPath.includes( 'babel-loader' ) ) {
					return loader;
				}
				const existingOptions =
					typeof loader === 'object' ? loader.options || {} : {};
				return {
					loader: loaderPath,
					options: {
						...existingOptions,
						cacheIdentifier: 'giapha-es2022',
						// Nhắm trình duyệt hiện đại (hỗ trợ async/await native) để không sinh regeneratorRuntime
						// (WP 7.2 đã bỏ regeneratorRuntime khỏi wp-polyfill).
						targets: {
							chrome: '100',
							safari: '15.4',
							firefox: '100',
							edge: '100',
						},
					},
				};
			} );

			return {
				...rule,
				use: patchedUse,
			};
		}

		if (
			rule.test instanceof RegExp &&
			rule.test.toString() === '/\\.css$/' &&
			Array.isArray( rule.use )
		) {
			const patchedUse = rule.use.map( ( loader ) => {
				const loaderPath =
					typeof loader === 'string' ? loader : loader?.loader;
				if ( ! loaderPath || ! loaderPath.includes( 'postcss-loader' ) ) {
					return loader;
				}
				return {
					loader: loaderPath,
					options: {
						postcssOptions: {
							config: false,
							plugins: [ require( '@tailwindcss/postcss' )() ],
						},
					},
				};
			} );

			return {
				...rule,
				use: patchedUse,
			};
		}

		if (
			rule.test instanceof RegExp &&
			rule.test.test( 'font.woff2' ) &&
			rule.type === 'asset/resource'
		) {
			return {
				...rule,
				generator: {
					...( rule.generator || {} ),
					filename: 'fonts/[name][ext]',
				},
			};
		}

		return rule;
	} );
}

/**
 * Replace default DependencyExtractionWebpackPlugin so React 19 is bundled
 * instead of externalized to WordPress's React 18 (wp.element / react).
 * Other @wordpress/* packages (e.g. @wordpress/i18n) remain externalized.
 *
 * @param {Array} plugins Default webpack plugins.
 * @return {Array} Patched webpack plugins.
 */
function patchPlugins( plugins ) {
	const mapped = plugins.map( ( plugin ) => {
		if (
			plugin &&
			plugin.constructor &&
			plugin.constructor.name === 'DependencyExtractionWebpackPlugin'
		) {
			return new DependencyExtractionWebpackPlugin( {
				requestToExternal( request ) {
					if (
						request === 'react' ||
						request.startsWith( 'react/' ) ||
						request === 'react-dom' ||
						request.startsWith( 'react-dom/' ) ||
						request === '@babel/runtime/regenerator' ||
						request === 'regenerator-runtime' ||
						request.startsWith( 'regenerator-runtime/' )
					) {
						return false;
					}
				},
			} );
		}
		return plugin;
	} );

	mapped.push(
		new CopyWebpackPlugin( {
			patterns: [
				{
					from: path.resolve( giaphaRootDir, 'public' ),
					to: path.resolve( themeRoot, 'dist/giapha/public' ),
					noErrorOnMissing: true,
				},
			],
		} ),
		new webpack.BannerPlugin( {
			banner: GIAPHA_MIT_BANNER,
			raw: true,
			entryOnly: true,
		} )
	);

	return mapped;
}

/**
 * Giữ lại comment bản quyền mở đầu bằng `/*!` (MIT BannerPlugin) song song với
 * comment `translators:` của WordPress khi Terser nén bundle production.
 *
 * @param {Array} minimizers Default webpack minimizers.
 * @return {Array} Patched minimizers.
 */
function patchMinimizers( minimizers ) {
	if ( ! Array.isArray( minimizers ) ) {
		return minimizers;
	}
	return minimizers.map( ( minimizer ) => {
		if (
			minimizer &&
			minimizer.constructor &&
			minimizer.constructor.name === 'TerserPlugin' &&
			minimizer.options
		) {
			const terserOpts =
				minimizer.options.minimizer?.options ||
				minimizer.options.terserOptions;
			if ( terserOpts ) {
				terserOpts.output = {
					...( terserOpts.output || {} ),
					comments: /^!|translators:/i,
				};
			}
		}
		return minimizer;
	} );
}

module.exports = {
	...defaultConfig,
	entry: {
		app: path.resolve( giaphaSrcDir, 'index.tsx' ),
	},
	output: {
		...defaultConfig.output,
		path: path.resolve( themeRoot, 'dist/giapha' ),
		publicPath: 'auto',
		filename: '[name].js',
		chunkFilename: 'chunks/[name].[contenthash:8].js',
	},
	resolve: {
		...defaultConfig.resolve,
		alias: {
			...( defaultConfig.resolve?.alias || {} ),
			'@': giaphaSrcDir,
			'next/link': path.resolve( giaphaSrcDir, 'shims/next/link.tsx' ),
			'next/navigation': path.resolve(
				giaphaSrcDir,
				'shims/next/navigation.ts'
			),
			'next/image': path.resolve( giaphaSrcDir, 'shims/next/image.tsx' ),
			'next/dynamic': path.resolve(
				giaphaSrcDir,
				'shims/next/dynamic.tsx'
			),
			react: path.resolve( themeRoot, 'node_modules/react-19' ),
			'react-dom': path.resolve( themeRoot, 'node_modules/react-dom-19' ),
		},
	},
	optimization: {
		...defaultConfig.optimization,
		minimizer: patchMinimizers( defaultConfig.optimization?.minimizer ),
	},
	module: {
		...defaultConfig.module,
		rules: patchRules( defaultConfig.module.rules ),
	},
	plugins: patchPlugins( defaultConfig.plugins ),
};
