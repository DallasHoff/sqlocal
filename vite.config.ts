import { defineConfig } from 'vitest/config';
import { webdriverio } from '@vitest/browser-webdriverio';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import sqlocal from './src/vite';

export default defineConfig({
	plugins: [sqlocal(), svelte({ configFile: false })],
	test: {
		dir: './test',
		testTimeout: 1000,
		hookTimeout: 1000,
		teardownTimeout: 1000,
		includeTaskLocation: true,
		browser: {
			enabled: true,
			headless: true,
			screenshotFailures: false,
			provider: webdriverio(),
			instances: [
				{ browser: 'chrome', headless: true },
				{ browser: 'safari', headless: false },
			],
		},
	},
});
