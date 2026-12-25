module.exports = {
	extends: [ 'plugin:@wordpress/eslint-plugin/recommended' ],
	ignorePatterns: [
		'*.min.js',
		'dist/**',
		'node_modules/**',
		'vendor/**',
		'resources/scripts/lib/**', // Third-party libraries
		'resources/scripts/sw.js', // Service worker
		'resources/scripts/theme/ajax-search.js', // Has debug console statements
		'resources/scripts/giapha/tools/**', // Node generator scripts
	],
	globals: {
		// WordPress globals
		themeSearch: 'readonly',
		lacaDashboard: 'readonly',
		ajaxurl_params: 'readonly',
		adminI18n: 'readonly',
		alert: 'readonly',

		// Browser globals
		localStorage: 'readonly',
		location: 'readonly',
		history: 'readonly',
		navigator: 'readonly',
		DOMParser: 'readonly',
		MutationObserver: 'readonly',
		IntersectionObserver: 'readonly',
		IntersectionObserverEntry: 'readonly',
		requestIdleCallback: 'readonly',
		requestAnimationFrame: 'readonly',
		MouseEvent: 'readonly',

		// Service Worker globals
		self: 'readonly',
		caches: 'readonly',

		// GSAP
		ScrollTrigger: 'readonly',
		SplitText: 'readonly',

		// Page loader functions
		showPageLoader: 'readonly',
		hidePageLoader: 'readonly',
	},
	rules: {
		// Allow console in development
		'no-console': process.env.NODE_ENV === 'production' ? 'error' : 'warn',

		// Relax some WordPress rules
		'jsdoc/require-param-type': 'off',
		'@wordpress/no-unused-vars-before-return': 'warn',
		camelcase: 'off',
		'no-alert': 'warn',
		eqeqeq: 'warn',
		'no-shadow': 'warn',
		'no-unused-expressions': 'warn',
		'no-unused-vars': 'warn',

		// Disable import resolution (handled by webpack)
		'import/no-unresolved': 'off',
		'import/no-extraneous-dependencies': 'off',
		'import/named': 'off',
		'import/default': 'off',

		// JSX accessibility
		'jsx-a11y/label-has-associated-control': 'warn',
	},
	overrides: [
		{
			files: [ 'resources/scripts/giapha/**/*.{ts,tsx}' ],
			rules: {
				// Giữ format giống upstream giapha-os (2 space, không tab, không parenSpacing) để giảm diff khi đồng bộ
				'prettier/prettier': [
					'error',
					{
						useTabs: false,
						tabWidth: 2,
						singleQuote: true,
						jsxSingleQuote: true,
						semi: false,
						trailingComma: 'none',
						printWidth: 80,
						bracketSpacing: true,
						parenSpacing: false,
						bracketSameLine: true,
					},
					{ usePrettierrc: false },
				],
				// TypeScript tự kiểm kiểu và globals qua tsc (typecheck:giapha)
				'no-undef': 'off',
				'no-redeclare': 'off',
				'react/react-in-jsx-scope': 'off',
				// Tắt các rule phong cách WP xung đột với code upstream giapha-os
				curly: 'off',
				'array-callback-return': 'off',
				'@wordpress/i18n-ellipsis': 'off',
				'jsdoc/require-param': 'off',
				'jsdoc/require-param-description': 'off',
				'jsdoc/require-returns-description': 'off',
				'jsdoc/check-param-names': 'off',
				'jsdoc/check-tag-names': 'off',
				'jsdoc/no-undefined-types': 'off',
				'jsdoc/valid-types': 'off',
				'no-unused-vars': 'off',
				'@typescript-eslint/no-unused-vars': [
					'warn',
					{ argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
				],
				'no-nested-ternary': 'off',
				// Upstream dùng thuộc tính data-autofocus cho useModalA11y
				'jsx-a11y/no-autofocus': 'off',
			},
		},
		{
			// File sinh tự động từ upstream messages.ts bởi tools/generate-messages.mjs
			files: [ 'resources/scripts/giapha/src/lib/i18n/messages.ts' ],
			rules: {
				'prettier/prettier': 'off',
				'@wordpress/i18n-no-collapsible-whitespace': 'off',
			},
		},
	],
};
//
