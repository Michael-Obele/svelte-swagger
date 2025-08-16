import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RouteScanner } from './RouteScanner.js';
import { mkdir, writeFile, rm } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';

describe('RouteScanner', () => {
	let tempDir: string;
	let scanner: RouteScanner;

	beforeEach(async () => {
		// Create a temporary directory for testing
		tempDir = join(tmpdir(), `route-scanner-test-${Date.now()}`);
		await mkdir(tempDir, { recursive: true });
		scanner = new RouteScanner();
	});

	afterEach(async () => {
		// Clean up temporary directory
		try {
			await rm(tempDir, { recursive: true, force: true });
		} catch (error) {
			// Ignore cleanup errors
		}
	});

	describe('findRouteFiles', () => {
		it('should find server.ts files in routes directory', async () => {
			// Setup test directory structure
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			await writeFile(join(routesDir, 'server.ts'), 'export function GET() {}');

			const routes = await scanner.scanRoutes(tempDir);
			expect(routes).toHaveLength(1);
		});

		it('should find page.server.ts files in routes directory', async () => {
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			await writeFile(join(routesDir, 'page.server.ts'), 'export function GET() {}');

			const routes = await scanner.scanRoutes(tempDir);
			expect(routes).toHaveLength(1);
		});

		it('should find route files in nested directories', async () => {
			const routesDir = join(tempDir, 'src', 'routes');
			const apiDir = join(routesDir, 'api', 'users');
			await mkdir(apiDir, { recursive: true });
			await writeFile(join(apiDir, 'server.ts'), 'export function GET() {}');
			await writeFile(join(routesDir, 'page.server.ts'), 'export function GET() {}');

			const routes = await scanner.scanRoutes(tempDir);
			expect(routes).toHaveLength(2);
		});

		it('should ignore non-route files', async () => {
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			await writeFile(join(routesDir, 'server.ts'), 'export function GET() {}');
			await writeFile(join(routesDir, 'component.svelte'), '<div>test</div>');
			await writeFile(join(routesDir, 'utils.ts'), 'export const helper = () => {}');

			const routes = await scanner.scanRoutes(tempDir);
			expect(routes).toHaveLength(1);
		});

		it('should handle missing routes directory gracefully', async () => {
			const routes = await scanner.scanRoutes(tempDir);
			expect(routes).toHaveLength(0);
		});
	});

	describe('pattern filtering', () => {
		it('should respect include patterns', async () => {
			const scannerWithPatterns = new RouteScanner({
				includePatterns: ['**/api/*.ts']
			});

			const routesDir = join(tempDir, 'src', 'routes');
			const apiDir = join(routesDir, 'api');
			const adminDir = join(routesDir, 'admin');

			await mkdir(apiDir, { recursive: true });
			await mkdir(adminDir, { recursive: true });

			await writeFile(join(apiDir, 'server.ts'), 'export function GET() {}');
			await writeFile(join(adminDir, 'server.ts'), 'export function GET() {}');

			const routes = await scannerWithPatterns.scanRoutes(tempDir);
			expect(routes).toHaveLength(1);
		});

		it('should respect exclude patterns', async () => {
			const scannerWithPatterns = new RouteScanner({
				excludePatterns: ['**/admin/**']
			});

			const routesDir = join(tempDir, 'src', 'routes');
			const apiDir = join(routesDir, 'api');
			const adminDir = join(routesDir, 'admin');

			await mkdir(apiDir, { recursive: true });
			await mkdir(adminDir, { recursive: true });

			await writeFile(join(apiDir, 'server.ts'), 'export function GET() {}');
			await writeFile(join(adminDir, 'server.ts'), 'export function GET() {}');

			const routes = await scannerWithPatterns.scanRoutes(tempDir);
			expect(routes).toHaveLength(1);
		});
	});

	describe('convertSvelteKitPath', () => {
		it('should convert simple paths', () => {
			const filePath = join(tempDir, 'src', 'routes', 'api', 'users', 'server.ts');
			const result = scanner.convertSvelteKitPath(filePath, tempDir);
			expect(result).toBe('/api/users');
		});

		it('should convert root path', () => {
			const filePath = join(tempDir, 'src', 'routes', 'server.ts');
			const result = scanner.convertSvelteKitPath(filePath, tempDir);
			expect(result).toBe('/');
		});

		it('should convert dynamic segments [id] to {id}', () => {
			const filePath = join(tempDir, 'src', 'routes', 'api', 'users', '[id]', 'server.ts');
			const result = scanner.convertSvelteKitPath(filePath, tempDir);
			expect(result).toBe('/api/users/{id}');
		});

		it('should convert rest parameters [...rest] to {rest}', () => {
			const filePath = join(tempDir, 'src', 'routes', 'api', '[...rest]', 'server.ts');
			const result = scanner.convertSvelteKitPath(filePath, tempDir);
			expect(result).toBe('/api/{rest}');
		});

		it('should convert optional parameters [[optional]] to {optional}', () => {
			const filePath = join(tempDir, 'src', 'routes', 'api', '[[optional]]', 'server.ts');
			const result = scanner.convertSvelteKitPath(filePath, tempDir);
			expect(result).toBe('/api/{optional}');
		});

		it('should handle complex nested dynamic routes', () => {
			const filePath = join(
				tempDir,
				'src',
				'routes',
				'api',
				'[version]',
				'users',
				'[id]',
				'posts',
				'[...slug]',
				'server.ts'
			);
			const result = scanner.convertSvelteKitPath(filePath, tempDir);
			expect(result).toBe('/api/{version}/users/{id}/posts/{slug}');
		});
	});

	describe('pattern matching', () => {
		it('should match simple patterns', () => {
			const scanner = new RouteScanner();
			// Access private method for testing
			const matchesPattern = (scanner as any).matchesPattern.bind(scanner);

			expect(matchesPattern('src/routes/api/server.ts', '**/*.ts')).toBe(true);
			expect(matchesPattern('src/routes/api/server.js', '**/*.ts')).toBe(false);
		});

		it('should match directory patterns', () => {
			const scanner = new RouteScanner();
			const matchesPattern = (scanner as any).matchesPattern.bind(scanner);

			expect(matchesPattern('src/routes/api/server.ts', '**/api/**')).toBe(true);
			expect(matchesPattern('src/routes/admin/server.ts', '**/api/**')).toBe(false);
		});

		it('should match single character wildcards', () => {
			const scanner = new RouteScanner();
			const matchesPattern = (scanner as any).matchesPattern.bind(scanner);

			expect(matchesPattern('server.ts', 'server.?s')).toBe(true);
			expect(matchesPattern('server.js', 'server.?s')).toBe(true);
			expect(matchesPattern('server.tsx', 'server.?s')).toBe(false);
		});
	});
});
