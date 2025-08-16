import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RouteScanner } from './RouteScanner.js';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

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
		// Clean up scanner resources
		scanner.destroy();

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

	describe('parseServerFile', () => {
		it('should parse HTTP method exports', async () => {
			const content = `
				/**
				 * Get user information
				 * @tag users
				 */
				export function GET() {
					return new Response('Hello');
				}
				
				/**
				 * Create new user
				 * @tag users
				 */
				export function POST() {
					return new Response('Created');
				}
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			const routeInfo = await scanner.parseServerFile(filePath);

			expect(routeInfo.methods).toEqual(['GET', 'POST']);
			expect(routeInfo.description).toBe('Get user information');
			expect(routeInfo.tags).toEqual(['users']);
		});

		it('should extract path parameters from RequestEvent usage', async () => {
			const content = `
				export function GET({ params }: RequestEvent<{ id: string }>) {
					const userId = params.id;
					return new Response(\`User \${userId}\`);
				}
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			const routeInfo = await scanner.parseServerFile(filePath);

			expect(routeInfo.methods).toEqual(['GET']);
			const pathParam = routeInfo.parameters.find((p) => p.name === 'id' && p.type === 'path');
			expect(pathParam).toBeDefined();
			expect(pathParam?.required).toBe(true);
		});

		it('should extract query parameters from URL usage', async () => {
			const content = `
				export function GET({ url }: RequestEvent) {
					const limit = url.searchParams.get('limit');
					const offset = url.searchParams.get('offset');
					return new Response('Data');
				}
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			const routeInfo = await scanner.parseServerFile(filePath);

			expect(routeInfo.methods).toEqual(['GET']);
			const limitParam = routeInfo.parameters.find((p) => p.name === 'limit' && p.type === 'query');
			const offsetParam = routeInfo.parameters.find(
				(p) => p.name === 'offset' && p.type === 'query'
			);
			expect(limitParam).toBeDefined();
			expect(offsetParam).toBeDefined();
			expect(limitParam?.required).toBe(false);
		});

		it('should detect request body usage', async () => {
			const content = `
				export async function POST({ request }: RequestEvent) {
					const data = await request.json();
					return new Response('Created');
				}
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			const routeInfo = await scanner.parseServerFile(filePath);

			expect(routeInfo.methods).toEqual(['POST']);
			const bodyParam = routeInfo.parameters.find((p) => p.name === 'body' && p.type === 'body');
			expect(bodyParam).toBeDefined();
			expect(bodyParam?.required).toBe(true);
		});

		it('should extract parameters from destructured RequestEvent', async () => {
			const content = `
				export function GET({ params: { id, slug } }: RequestEvent) {
					return new Response(\`Post \${id}/\${slug}\`);
				}
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			const routeInfo = await scanner.parseServerFile(filePath);

			expect(routeInfo.methods).toEqual(['GET']);
			const idParam = routeInfo.parameters.find((p) => p.name === 'id' && p.type === 'path');
			const slugParam = routeInfo.parameters.find((p) => p.name === 'slug' && p.type === 'path');
			expect(idParam).toBeDefined();
			expect(slugParam).toBeDefined();
		});

		it('should handle multiple HTTP methods with different parameters', async () => {
			const content = `
				/**
				 * Get user by ID
				 */
				export function GET({ params }: RequestEvent<{ id: string }>) {
					const userId = params.id;
					return new Response(\`User \${userId}\`);
				}
				
				/**
				 * Update user
				 */
				export async function PUT({ params, request }: RequestEvent<{ id: string }>) {
					const userId = params.id;
					const data = await request.json();
					return new Response('Updated');
				}
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			const routeInfo = await scanner.parseServerFile(filePath);

			expect(routeInfo.methods).toEqual(['GET', 'PUT']);
			expect(routeInfo.description).toBe('Get user by ID');

			const pathParam = routeInfo.parameters.find((p) => p.name === 'id' && p.type === 'path');
			const bodyParam = routeInfo.parameters.find((p) => p.name === 'body' && p.type === 'body');
			expect(pathParam).toBeDefined();
			expect(bodyParam).toBeDefined();
		});

		it('should handle files with no HTTP method exports', async () => {
			const content = `
				export function helper() {
					return 'not an HTTP method';
				}
				
				export const config = { prerender: true };
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			const routeInfo = await scanner.parseServerFile(filePath);

			expect(routeInfo.methods).toEqual([]);
			expect(routeInfo.parameters).toEqual([]);
		});

		it('should handle parsing errors gracefully', async () => {
			const content = `
				// Invalid TypeScript syntax
				export function GET({ params }: RequestEvent<{ id: string }>) {
					const userId = params.id
					// Missing semicolon and closing brace
			`;
			const filePath = join(tempDir, 'server.ts');
			await writeFile(filePath, content);

			await expect(scanner.parseServerFile(filePath)).rejects.toThrow();
		});
	});

	describe('file watching', () => {
		let watchCallback: ReturnType<typeof vi.fn>;

		beforeEach(() => {
			watchCallback = vi.fn();
		});

		it('should throw error when watching without scanning first', () => {
			expect(() => {
				scanner.watchForChanges(watchCallback);
			}).toThrow('Cannot watch for changes: rootDir not set. Call scanRoutes() first.');
		});

		it('should start watching after initial scan', async () => {
			// Setup initial route
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			await writeFile(join(routesDir, 'server.ts'), 'export function GET() {}');

			// Initial scan
			const routes = await scanner.scanRoutes(tempDir);
			expect(routes).toHaveLength(1);

			// Start watching
			scanner.watchForChanges(watchCallback);

			// Verify watcher is active (private property check)
			expect((scanner as any).watcher).toBeDefined();
			expect((scanner as any).watchCallback).toBe(watchCallback);
		});

		it('should detect new route file creation', async () => {
			// Setup initial state
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });

			// Initial scan (empty)
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 200));

			// Create new route file
			await writeFile(join(routesDir, 'server.ts'), 'export function GET() {}');

			// Wait for debounced callback with longer timeout
			await new Promise((resolve) => setTimeout(resolve, 600));

			expect(watchCallback).toHaveBeenCalled();
			const callArgs = watchCallback.mock.calls[0][0];
			expect(callArgs).toHaveLength(1);
		});

		it('should detect route file changes', async () => {
			// Setup initial route
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			const serverFile = join(routesDir, 'server.ts');
			await writeFile(serverFile, 'export function GET() {}');

			// Initial scan
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 200));

			// Modify route file
			await writeFile(serverFile, 'export function GET() {} export function POST() {}');

			// Wait for debounced callback with longer timeout
			await new Promise((resolve) => setTimeout(resolve, 600));

			expect(watchCallback).toHaveBeenCalled();
		});

		it('should detect route file deletion', async () => {
			// Setup initial route
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			const serverFile = join(routesDir, 'server.ts');
			await writeFile(serverFile, 'export function GET() {}');

			// Initial scan
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 200));

			// Delete route file
			await rm(serverFile);

			// Wait for debounced callback with longer timeout
			await new Promise((resolve) => setTimeout(resolve, 600));

			expect(watchCallback).toHaveBeenCalled();
			const callArgs = watchCallback.mock.calls[0][0];
			expect(callArgs).toHaveLength(0);
		});

		it('should ignore non-route file changes', async () => {
			// Setup initial state
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });

			// Initial scan
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 100));

			// Create non-route files
			await writeFile(join(routesDir, 'component.svelte'), '<div>test</div>');
			await writeFile(join(routesDir, 'utils.ts'), 'export const helper = () => {}');

			// Wait for potential callback
			await new Promise((resolve) => setTimeout(resolve, 400));

			expect(watchCallback).not.toHaveBeenCalled();
		});

		it('should debounce multiple rapid changes', async () => {
			// Setup initial route
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			const serverFile = join(routesDir, 'server.ts');
			await writeFile(serverFile, 'export function GET() {}');

			// Initial scan
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 200));

			// Make multiple rapid changes
			await writeFile(serverFile, 'export function GET() {} // change 1');
			await writeFile(serverFile, 'export function GET() {} // change 2');
			await writeFile(serverFile, 'export function GET() {} // change 3');

			// Wait for debounced callback with longer timeout
			await new Promise((resolve) => setTimeout(resolve, 600));

			// Should only be called once due to debouncing
			expect(watchCallback).toHaveBeenCalledTimes(1);
		});

		it('should handle directory changes', async () => {
			// Setup initial state
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });

			// Initial scan
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 200));

			// Create new directory with route
			const apiDir = join(routesDir, 'api');
			await mkdir(apiDir);
			await writeFile(join(apiDir, 'server.ts'), 'export function GET() {}');

			// Wait for debounced callback with longer timeout
			await new Promise((resolve) => setTimeout(resolve, 600));

			expect(watchCallback).toHaveBeenCalled();
		});

		it('should respect exclude patterns during watching', async () => {
			const scannerWithExcludes = new RouteScanner({
				excludePatterns: ['**/admin/**']
			});

			// Setup initial state
			const routesDir = join(tempDir, 'src', 'routes');
			const adminDir = join(routesDir, 'admin');
			await mkdir(adminDir, { recursive: true });

			// Initial scan
			await scannerWithExcludes.scanRoutes(tempDir);
			scannerWithExcludes.watchForChanges(watchCallback);

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 100));

			// Create route in excluded directory
			await writeFile(join(adminDir, 'server.ts'), 'export function GET() {}');

			// Wait for potential callback
			await new Promise((resolve) => setTimeout(resolve, 400));

			expect(watchCallback).not.toHaveBeenCalled();

			// Cleanup
			scannerWithExcludes.destroy();
		});

		it('should stop watching when destroyed', async () => {
			// Setup initial route
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			await writeFile(join(routesDir, 'server.ts'), 'export function GET() {}');

			// Initial scan and start watching
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Verify watcher is active
			expect((scanner as any).watcher).toBeDefined();

			// Destroy scanner
			scanner.destroy();

			// Verify watcher is stopped
			expect((scanner as any).watcher).toBeUndefined();
		});

		it('should handle watcher errors gracefully', async () => {
			const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

			// Setup initial state
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });

			// Initial scan
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Simulate watcher error
			const watcher = (scanner as any).watcher;
			if (watcher) {
				watcher.emit('error', new Error('Test error'));
			}

			expect(consoleSpy).toHaveBeenCalledWith('File watcher error:', expect.any(Error));

			consoleSpy.mockRestore();
		});

		it('should handle rescan errors gracefully', async () => {
			const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

			// Setup initial route
			const routesDir = join(tempDir, 'src', 'routes');
			await mkdir(routesDir, { recursive: true });
			await writeFile(join(routesDir, 'server.ts'), 'export function GET() {}');

			// Initial scan
			await scanner.scanRoutes(tempDir);
			scanner.watchForChanges(watchCallback);

			// Mock scanRoutes to throw error
			const originalScanRoutes = scanner.scanRoutes;
			scanner.scanRoutes = vi.fn().mockRejectedValue(new Error('Scan error'));

			// Wait for watcher to be ready
			await new Promise((resolve) => setTimeout(resolve, 200));

			// Trigger change
			await writeFile(join(routesDir, 'server.ts'), 'export function POST() {}');

			// Wait for debounced callback with longer timeout
			await new Promise((resolve) => setTimeout(resolve, 600));

			expect(consoleSpy).toHaveBeenCalledWith('Error during route rescan:', expect.any(Error));

			// Restore original method
			scanner.scanRoutes = originalScanRoutes;
			consoleSpy.mockRestore();
		});
	});
});
