/**
 * Example usage of the ConfigManager
 * This file demonstrates how to use the configuration system
 */

import { ConfigManager } from './ConfigManager.js';
import type { SwaggerConfig } from '../types/index.js';

// Example 1: Using default configuration
console.log('Default configuration:');
console.log(ConfigManager.getDefaultConfig());

// Example 2: Loading configuration from package.json
console.log('\nConfiguration from package.json:');
const packageConfig = ConfigManager.loadPackageJsonConfig();
console.log(packageConfig);

// Example 3: Merging user configuration with defaults and package.json
const userConfig: Partial<SwaggerConfig> = {
	title: 'My Custom API',
	routePath: '/swagger-ui',
	enableDevMode: false,
	includePatterns: ['**/api/**/*.ts']
};

console.log('\nMerged configuration:');
const mergedConfig = ConfigManager.mergeConfigs(userConfig);
console.log(mergedConfig);

// Example 4: Validation errors
try {
	const invalidConfig: Partial<SwaggerConfig> = {
		title: '', // Invalid: empty title
		version: 'not-semver', // Invalid: not semantic version
		routePath: 'no-slash' // Invalid: doesn't start with /
	};

	ConfigManager.mergeConfigs(invalidConfig);
} catch (error) {
	console.log('\nValidation errors:');
	console.log((error as Error).message);
}

// Example 5: Package.json with swagger section
// This would be in your package.json:
// {
//   "name": "my-api-project",
//   "version": "1.2.0",
//   "description": "My awesome API",
//   "swagger": {
//     "title": "Custom API Documentation",
//     "routePath": "/api-docs",
//     "enableDevMode": true,
//     "includePatterns": ["**/routes/**/*.ts"]
//   }
// }
