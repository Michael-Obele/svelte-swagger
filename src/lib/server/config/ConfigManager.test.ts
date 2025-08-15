import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ConfigManager } from './ConfigManager.js';
import type { SwaggerConfig, PackageJsonConfig } from '../types/index.js';
import { readFileSync } from 'fs';

// Mock fs module
vi.mock('fs', () => ({
	readFileSync: vi.fn()
}));

const mockReadFileSync = vi.mocked(readFileSync);

describe('ConfigManager', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('getDefaultConfig', () => {
		it('should return default configuration', () => {
			const defaultConfig = ConfigManager.getDefaultConfig();

			expect(defaultConfig).toEqual({
				title: 'API Documentation',
				version: '1.0.0',
				description: 'Generated API documentation',
				baseUrl: '',
				routePath: '/api-docs',
				includePatterns: ['**/+page.server.ts', '**/+server.ts'],
				excludePatterns: [],
				enableDevMode: true
			});
		});

		it('should return a new object each time (not reference)', () => {
			const config1 = ConfigManager.getDefaultConfig();
			const config2 = ConfigManager.getDefaultConfig();

			expect(config1).not.toBe(config2);
			expect(config1).toEqual(config2);
		});
	});

	describe('loadPackageJsonConfig', () => {
		it('should load configuration from package.json', () => {
			const mockPackageJson: PackageJsonConfig = {
				name: 'my-api',
				version: '2.0.0',
				description: 'My awesome API',
				swagger: {
					title: 'Custom API Title',
					routePath: '/docs'
				}
			};

			mockReadFileSync.mockReturnValue(JSON.stringify(mockPackageJson));

			const config = ConfigManager.loadPackageJsonConfig('/test/path');

			expect(config).toEqual({
				title: 'Custom API Title',
				version: '2.0.0',
				description: 'My awesome API',
				routePath: '/docs'
			});
		});

		it('should format package name as title when no custom title provided', () => {
			const mockPackageJson: PackageJsonConfig = {
				name: '@company/my-awesome-api',
				version: '1.0.0'
			};

			mockReadFileSync.mockReturnValue(JSON.stringify(mockPackageJson));

			const config = ConfigManager.loadPackageJsonConfig();

			expect(config.title).toBe('My Awesome Api API');
		});

		it('should handle scoped package names', () => {
			const mockPackageJson: PackageJsonConfig = {
				name: '@myorg/user-service'
			};

			mockReadFileSync.mockReturnValue(JSON.stringify(mockPackageJson));

			const config = ConfigManager.loadPackageJsonConfig();

			expect(config.title).toBe('User Service API');
		});

		it('should return empty config when package.json does not exist', () => {
			mockReadFileSync.mockImplementation(() => {
				throw new Error('ENOENT: no such file or directory');
			});

			const config = ConfigManager.loadPackageJsonConfig();

			expect(config).toEqual({});
		});

		it('should return empty config when package.json is invalid JSON', () => {
			mockReadFileSync.mockReturnValue('invalid json');

			const config = ConfigManager.loadPackageJsonConfig();

			expect(config).toEqual({});
		});

		it('should handle package.json without swagger config', () => {
			const mockPackageJson: PackageJsonConfig = {
				name: 'simple-api',
				version: '1.0.0',
				description: 'Simple API'
			};

			mockReadFileSync.mockReturnValue(JSON.stringify(mockPackageJson));

			const config = ConfigManager.loadPackageJsonConfig();

			expect(config).toEqual({
				title: 'Simple Api API',
				version: '1.0.0',
				description: 'Simple API'
			});
		});
	});

	describe('validateConfig', () => {
		it('should return no errors for valid configuration', () => {
			const validConfig: Partial<SwaggerConfig> = {
				title: 'My API',
				version: '1.0.0',
				description: 'API description',
				baseUrl: 'https://api.example.com',
				routePath: '/api-docs',
				includePatterns: ['**/*.ts'],
				excludePatterns: ['**/test/**'],
				enableDevMode: true
			};

			const errors = ConfigManager.validateConfig(validConfig);

			expect(errors).toEqual([]);
		});

		it('should validate title field', () => {
			const invalidConfigs = [{ title: 123 }, { title: '' }, { title: '   ' }];

			invalidConfigs.forEach((config) => {
				const errors = ConfigManager.validateConfig(config as any);
				expect(errors.length).toBeGreaterThan(0);
				expect(errors[0].field).toBe('title');
			});
		});

		it('should validate version field', () => {
			const invalidConfigs = [
				{ version: 123 },
				{ version: 'invalid-version' },
				{ version: '1.0' },
				{ version: 'v1.0.0' }
			];

			invalidConfigs.forEach((config) => {
				const errors = ConfigManager.validateConfig(config as any);
				expect(errors.length).toBeGreaterThan(0);
				expect(errors.some((e) => e.field === 'version')).toBe(true);
			});
		});

		it('should accept valid semantic versions', () => {
			const validVersions = ['1.0.0', '0.1.0', '10.20.30', '1.0.0-alpha', '1.0.0+build.1'];

			validVersions.forEach((version) => {
				const errors = ConfigManager.validateConfig({ version });
				expect(errors.filter((e) => e.field === 'version')).toEqual([]);
			});
		});

		it('should validate description field', () => {
			const errors = ConfigManager.validateConfig({ description: 123 } as any);

			expect(errors.length).toBeGreaterThan(0);
			expect(errors[0].field).toBe('description');
		});

		it('should validate baseUrl field', () => {
			const invalidConfigs = [
				{ baseUrl: 123 },
				{ baseUrl: 'not-a-url' },
				{ baseUrl: 'ftp://invalid' }
			];

			invalidConfigs.forEach((config) => {
				const errors = ConfigManager.validateConfig(config as any);
				expect(errors.some((e) => e.field === 'baseUrl')).toBe(true);
			});
		});

		it('should accept valid URLs and empty string for baseUrl', () => {
			const validUrls = ['', 'https://api.example.com', 'http://localhost:3000'];

			validUrls.forEach((baseUrl) => {
				const errors = ConfigManager.validateConfig({ baseUrl });
				expect(errors.filter((e) => e.field === 'baseUrl')).toEqual([]);
			});
		});

		it('should validate routePath field', () => {
			const invalidConfigs = [{ routePath: 123 }, { routePath: 'no-leading-slash' }];

			invalidConfigs.forEach((config) => {
				const errors = ConfigManager.validateConfig(config as any);
				expect(errors.some((e) => e.field === 'routePath')).toBe(true);
			});
		});

		it('should validate includePatterns field', () => {
			const invalidConfigs = [
				{ includePatterns: 'not-array' },
				{ includePatterns: [123, 'valid'] },
				{ includePatterns: ['valid', null] }
			];

			invalidConfigs.forEach((config) => {
				const errors = ConfigManager.validateConfig(config as any);
				expect(errors.some((e) => e.field.startsWith('includePatterns'))).toBe(true);
			});
		});

		it('should validate excludePatterns field', () => {
			const invalidConfigs = [
				{ excludePatterns: 'not-array' },
				{ excludePatterns: [123, 'valid'] },
				{ excludePatterns: ['valid', undefined] }
			];

			invalidConfigs.forEach((config) => {
				const errors = ConfigManager.validateConfig(config as any);
				expect(errors.some((e) => e.field.startsWith('excludePatterns'))).toBe(true);
			});
		});

		it('should validate enableDevMode field', () => {
			const errors = ConfigManager.validateConfig({ enableDevMode: 'true' } as any);

			expect(errors.length).toBeGreaterThan(0);
			expect(errors[0].field).toBe('enableDevMode');
		});

		it('should return multiple errors for multiple invalid fields', () => {
			const invalidConfig = {
				title: 123,
				version: 'invalid',
				routePath: 'no-slash'
			};

			const errors = ConfigManager.validateConfig(invalidConfig as any);

			expect(errors.length).toBe(3);
			expect(errors.map((e) => e.field)).toContain('title');
			expect(errors.map((e) => e.field)).toContain('version');
			expect(errors.map((e) => e.field)).toContain('routePath');
		});
	});

	describe('mergeConfigs', () => {
		beforeEach(() => {
			// Mock a default package.json
			const mockPackageJson: PackageJsonConfig = {
				name: 'test-api',
				version: '1.5.0',
				description: 'Test API from package.json'
			};
			mockReadFileSync.mockReturnValue(JSON.stringify(mockPackageJson));
		});

		it('should merge user config with package.json and defaults', () => {
			const userConfig: Partial<SwaggerConfig> = {
				title: 'Custom Title',
				enableDevMode: false
			};

			const mergedConfig = ConfigManager.mergeConfigs(userConfig);

			expect(mergedConfig).toEqual({
				title: 'Custom Title', // from user config
				version: '1.5.0', // from package.json
				description: 'Test API from package.json', // from package.json
				baseUrl: '', // from defaults
				routePath: '/api-docs', // from defaults
				includePatterns: ['**/+page.server.ts', '**/+server.ts'], // from defaults
				excludePatterns: [], // from defaults
				enableDevMode: false // from user config
			});
		});

		it('should prioritize user config over package.json', () => {
			const userConfig: Partial<SwaggerConfig> = {
				version: '2.0.0',
				description: 'User provided description'
			};

			const mergedConfig = ConfigManager.mergeConfigs(userConfig);

			expect(mergedConfig.version).toBe('2.0.0');
			expect(mergedConfig.description).toBe('User provided description');
		});

		it('should work with empty user config', () => {
			const mergedConfig = ConfigManager.mergeConfigs({});

			expect(mergedConfig.title).toBe('Test Api API'); // formatted from package.json name
			expect(mergedConfig.version).toBe('1.5.0'); // from package.json
			expect(mergedConfig.routePath).toBe('/api-docs'); // from defaults
		});

		it('should work when package.json is not available', () => {
			mockReadFileSync.mockImplementation(() => {
				throw new Error('ENOENT');
			});

			const userConfig: Partial<SwaggerConfig> = {
				title: 'My API'
			};

			const mergedConfig = ConfigManager.mergeConfigs(userConfig);

			expect(mergedConfig.title).toBe('My API');
			expect(mergedConfig.version).toBe('1.0.0'); // from defaults
			expect(mergedConfig.description).toBe('Generated API documentation'); // from defaults
		});

		it('should throw error for invalid configuration', () => {
			const invalidConfig: Partial<SwaggerConfig> = {
				title: '',
				version: 'invalid-version'
			};

			expect(() => {
				ConfigManager.mergeConfigs(invalidConfig);
			}).toThrow('Configuration validation failed');
		});

		it('should handle package.json with swagger config section', () => {
			const mockPackageJson: PackageJsonConfig = {
				name: 'test-api',
				version: '1.0.0',
				swagger: {
					title: 'Package JSON Title',
					routePath: '/swagger',
					enableDevMode: false
				}
			};
			mockReadFileSync.mockReturnValue(JSON.stringify(mockPackageJson));

			const userConfig: Partial<SwaggerConfig> = {
				description: 'User description'
			};

			const mergedConfig = ConfigManager.mergeConfigs(userConfig);

			expect(mergedConfig.title).toBe('Package JSON Title'); // from package.json swagger section
			expect(mergedConfig.routePath).toBe('/swagger'); // from package.json swagger section
			expect(mergedConfig.enableDevMode).toBe(false); // from package.json swagger section
			expect(mergedConfig.description).toBe('User description'); // from user config
		});
	});
});
