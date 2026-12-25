const path = require( 'path' );

module.exports = {
	rootDir: path.resolve( __dirname ),
	testEnvironment: 'jsdom',
	setupFilesAfterEnv: [ '<rootDir>/src/test/setup-i18n.ts' ],
	testMatch: [ '<rootDir>/src/**/*.test.{ts,tsx}' ],
	moduleNameMapper: {
		'^bun:test$': '<rootDir>/src/test/bun-test-shim.ts',
		'^@/(.*)$': '<rootDir>/src/$1',
		'^next/link$': '<rootDir>/src/shims/next/link.tsx',
		'^next/navigation$': '<rootDir>/src/shims/next/navigation.ts',
		'^next/image$': '<rootDir>/src/shims/next/image.tsx',
		'^next/dynamic$': '<rootDir>/src/shims/next/dynamic.tsx',
		'\\.(css|scss)$': 'identity-obj-proxy',
	},
	transform: {
		'^.+\\.[jt]sx?$': [
			require.resolve( 'babel-jest' ),
			{
				presets: [
					require.resolve( '@wordpress/babel-preset-default' ),
				],
			},
		],
	},
	transformIgnorePatterns: [ '/node_modules/(?!d3-)' ],
};
