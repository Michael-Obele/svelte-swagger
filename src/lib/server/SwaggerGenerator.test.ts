import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SwaggerGenerator } from './SwaggerGenerator.js';
import { ConfigManager } from './config/ConfigManager.js';
import type { SwaggerConfig } from './types/index.js';

// Mock the dependencies
vi.mock('./scanner/RouteScanner.js', () => ({
	RouteScanner: vi.fn().mockImplementation(() => ({}))
}));

vi.mock('./generator/OpenAPIGenerator.js', () => ({
	OpenAPIGenerator: vi.fn().mockImplementation(() => ({}))
}));

vi.mock('./config/ConfigManager.js', () => ({
	ConfigManager: {
		mergeConfigs: vi.fn()
	}
}));

const mockConfigManager = vi.mocked(ConfigManager);

describe('SwaggerGenerator', () => {
	beforeEach(() => {
		vi.clearAllMocks();

		// Setup default mock behavior
		mockConfigManager.mergeConfigs.mockReturnValue({
			title: 'Test API',
			version: '1.0.0',
			description: 'Test API description',
			baseUrl: '',
			routePath: '/api-docs',
			includePatterns: ['**/+page.server.ts', '**/+server.ts'],
			excludePatterns: [],
			enableDevMode: true
		});
	});

	describe('constructor', () => {
		it('should use ConfigManager to merge configurations', () => {
			const userConfig: Partial<SwaggerConfig> = {
				title: 'My API',
				version: '2.0.0'
			};

			new SwaggerGenerator(userConfig, '/test/project');

			expect(mockConfigManager.mergeConfigs).toHaveBeenCalledWith(userConfig, '/test/project');
		});

		it('should work with empty configuration', () => {
			new SwaggerGenerator();

			expect(mockConfigManager.mergeConfigs).toHaveBeenCalledWith({}, undefined);
		});

		it('should work with partial configuration', () => {
			const partialConfig: Partial<SwaggerConfig> = {
				enableDevMode: false
			};

			new SwaggerGenerator(partialConfig);

			expect(mockConfigManager.mergeConfigs).toHaveBeenCalledWith(partialConfig, undefined);
		});
	});

	describe('initialize', () => {
		it('should re-merge configuration when provided', async () => {
			const generator = new SwaggerGenerator();

			// Clear the constructor call
			mockConfigManager.mergeConfigs.mockClear();

			const newConfig: Partial<SwaggerConfig> = {
				title: 'Updated API',
				routePath: '/new-docs'
			};

			try {
				await generator.initialize(newConfig);
			} catch (error) {
				// Expected to throw "Not implemented yet"
			}

			expect(mockConfigManager.mergeConfigs).toHaveBeenCalledWith(newConfig);
		});

		it('should not call mergeConfigs when no config provided', async () => {
			const generator = new SwaggerGenerator();

			// Clear the constructor call
			mockConfigManager.mergeConfigs.mockClear();

			try {
				await generator.initialize();
			} catch (error) {
				// Expected to throw "Not implemented yet"
			}

			expect(mockConfigManager.mergeConfigs).not.toHaveBeenCalled();
		});
	});

	describe('getOpenAPISpec', () => {
		it('should throw error when spec not generated yet', () => {
			const generator = new SwaggerGenerator();

			expect(() => {
				generator.getOpenAPISpec();
			}).toThrow('Specification not generated yet. Call initialize() first.');
		});
	});

	describe('refreshSpec', () => {
		it('should throw not implemented error', async () => {
			const generator = new SwaggerGenerator();

			await expect(generator.refreshSpec()).rejects.toThrow('Not implemented yet');
		});
	});
});
