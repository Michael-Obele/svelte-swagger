import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import chokidar from 'chokidar';
import type {
	RouteInfo,
	RouteScanner as IRouteScanner,
	SwaggerConfig,
	HttpMethod,
	ParameterInfo
} from '../types/index.js';
import type { FunctionExport } from './TypeScriptParser.js';

export class RouteScanner implements IRouteScanner {
	private includePatterns: string[] = [];
	private excludePatterns: string[] = [];
	private watcher?: chokidar.FSWatcher;
	private debounceTimer?: NodeJS.Timeout;
	private debounceDelay: number = 300; // 300ms debounce delay
	private watchCallback?: (routes: RouteInfo[]) => void;
	private rootDir?: string;

	constructor(config?: SwaggerConfig) {
		this.includePatterns = config?.includePatterns || ['**/*.ts'];
		this.excludePatterns = config?.excludePatterns || ['**/node_modules/**', '**/.svelte-kit/**'];
	}

	async scanRoutes(rootDir: string): Promise<RouteInfo[]> {
		// Store rootDir for file watching
		this.rootDir = rootDir;

		const routeFiles = await this.findRouteFiles(rootDir);
		const routes: RouteInfo[] = [];

		for (const filePath of routeFiles) {
			try {
				const route = await this.parseServerFileWithRoot(filePath, rootDir);
				routes.push(route);
			} catch (error) {
				console.warn(`Failed to parse route file ${filePath}:`, error);
			}
		}

		return routes;
	}

	/**
	 * Find all server.ts and page.server.ts files in the routes directory
	 */
	private async findRouteFiles(rootDir: string): Promise<string[]> {
		const routeFiles: string[] = [];
		const routesDir = join(rootDir, 'src', 'routes');

		try {
			await this.walkDirectory(routesDir, routeFiles);
		} catch (error) {
			console.warn(`Routes directory not found or inaccessible: ${routesDir}`);
			return [];
		}

		return routeFiles.filter((file) => this.shouldIncludeFile(file, rootDir));
	}

	/**
	 * Recursively walk directory to find route files
	 */
	private async walkDirectory(dir: string, files: string[]): Promise<void> {
		try {
			const entries = await readdir(dir);

			for (const entry of entries) {
				const fullPath = join(dir, entry);
				const stats = await stat(fullPath);

				if (stats.isDirectory()) {
					await this.walkDirectory(fullPath, files);
				} else if (this.isRouteFile(entry)) {
					files.push(fullPath);
				}
			}
		} catch (error) {
			// Skip directories that can't be read
			console.warn(`Cannot read directory ${dir}:`, error);
		}
	}

	/**
	 * Check if a file is a SvelteKit server route file
	 */
	private isRouteFile(filename: string): boolean {
		return filename === 'server.ts' || filename === 'page.server.ts';
	}

	/**
	 * Check if a file should be included based on include/exclude patterns
	 */
	private shouldIncludeFile(filePath: string, rootDir: string): boolean {
		const relativePath = relative(rootDir, filePath);
		const normalizedPath = relativePath.split(sep).join('/');

		// Check exclude patterns first
		for (const pattern of this.excludePatterns) {
			if (this.matchesPattern(normalizedPath, pattern)) {
				return false;
			}
		}

		// Check include patterns
		if (this.includePatterns.length === 0) {
			return true;
		}

		for (const pattern of this.includePatterns) {
			if (this.matchesPattern(normalizedPath, pattern)) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Simple glob pattern matching
	 */
	private matchesPattern(path: string, pattern: string): boolean {
		// Convert glob pattern to regex
		// Handle special patterns first, then escape other chars
		let regexPattern = pattern
			.replace(/\*\*/g, '___DOUBLESTAR___') // Temporarily replace **
			.replace(/\*/g, '___STAR___') // Temporarily replace *
			.replace(/\?/g, '___QUESTION___') // Temporarily replace ?
			.replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape regex special chars
			.replace(/___DOUBLESTAR___/g, '.*') // ** matches any characters including /
			.replace(/___STAR___/g, '[^/]*') // * matches any characters except /
			.replace(/___QUESTION___/g, '.'); // ? matches any single character

		const regex = new RegExp(`^${regexPattern}$`);
		return regex.test(path);
	}

	/**
	 * Convert SvelteKit route path to OpenAPI path format
	 */
	convertSvelteKitPath(filePath: string, rootDir: string): string {
		const routesDir = join(rootDir, 'src', 'routes');
		const relativePath = relative(routesDir, filePath);

		// Remove the filename (server.ts or page.server.ts)
		const pathParts = relativePath.split(sep);
		pathParts.pop(); // Remove filename

		// Convert SvelteKit route segments to OpenAPI format
		const convertedParts = pathParts.map((part: string) => {
			// Handle dynamic segments: [id] -> {id}
			if (part.startsWith('[') && part.endsWith(']')) {
				const paramName = part.slice(1, -1);

				// Handle rest parameters: [...rest] -> {rest}
				if (paramName.startsWith('...')) {
					return `{${paramName.slice(3)}}`;
				}

				// Handle optional parameters: [[optional]] -> {optional}
				if (paramName.startsWith('[') && paramName.endsWith(']')) {
					return `{${paramName.slice(1, -1)}}`;
				}

				return `{${paramName}}`;
			}

			return part;
		});

		// Join parts and ensure it starts with /
		const path = '/' + convertedParts.join('/');

		// Clean up double slashes and trailing slashes
		return path.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
	}

	watchForChanges(callback: (routes: RouteInfo[]) => void): void {
		if (!this.rootDir) {
			throw new Error('Cannot watch for changes: rootDir not set. Call scanRoutes() first.');
		}

		this.watchCallback = callback;
		this.startWatching();
	}

	/**
	 * Start watching for file changes in the routes directory
	 */
	private startWatching(): void {
		if (!this.rootDir) {
			throw new Error('Cannot start watching: rootDir not set');
		}

		const routesDir = join(this.rootDir, 'src', 'routes');

		// Stop existing watcher if any
		this.stopWatching();

		// Create new watcher
		this.watcher = chokidar.watch(routesDir, {
			ignored: [
				// Ignore patterns from config
				...this.excludePatterns.map((pattern) => this.convertGlobToRegex(pattern)),
				// Always ignore common non-route files
				/node_modules/,
				/\.git/,
				/\.svelte-kit/,
				/\.DS_Store/,
				/Thumbs\.db/
			],
			persistent: true,
			ignoreInitial: true, // Don't trigger on initial scan
			followSymlinks: false,
			depth: undefined, // Watch all subdirectories
			awaitWriteFinish: {
				stabilityThreshold: 100,
				pollInterval: 50
			}
		});

		// Set up event handlers
		this.watcher
			.on('add', (path) => this.handleFileChange('add', path))
			.on('change', (path) => this.handleFileChange('change', path))
			.on('unlink', (path) => this.handleFileChange('unlink', path))
			.on('addDir', (path) => this.handleDirectoryChange('addDir', path))
			.on('unlinkDir', (path) => this.handleDirectoryChange('unlinkDir', path))
			.on('error', (error) => {
				console.error('File watcher error:', error);
			})
			.on('ready', () => {
				console.log('File watcher ready, monitoring routes directory:', routesDir);
			});
	}

	/**
	 * Stop watching for file changes
	 */
	stopWatching(): void {
		if (this.watcher) {
			this.watcher.close();
			this.watcher = undefined;
		}

		if (this.debounceTimer) {
			clearTimeout(this.debounceTimer);
			this.debounceTimer = undefined;
		}
	}

	/**
	 * Handle file change events
	 */
	private handleFileChange(event: 'add' | 'change' | 'unlink', filePath: string): void {
		// Only process route files
		const filename = filePath.split(sep).pop() || '';
		if (!this.isRouteFile(filename)) {
			return;
		}

		// Check if file should be included based on patterns
		if (!this.shouldIncludeFile(filePath, this.rootDir!)) {
			return;
		}

		console.log(`Route file ${event}: ${filePath}`);
		this.debouncedRescan();
	}

	/**
	 * Handle directory change events
	 */
	private handleDirectoryChange(event: 'addDir' | 'unlinkDir', dirPath: string): void {
		// Directory changes might affect route structure, trigger rescan
		console.log(`Directory ${event}: ${dirPath}`);
		this.debouncedRescan();
	}

	/**
	 * Debounced rescan to prevent excessive re-scanning
	 */
	private debouncedRescan(): void {
		// Clear existing timer
		if (this.debounceTimer) {
			clearTimeout(this.debounceTimer);
		}

		// Set new timer
		this.debounceTimer = setTimeout(async () => {
			try {
				if (this.rootDir && this.watchCallback) {
					console.log('Rescanning routes due to file changes...');
					const routes = await this.scanRoutes(this.rootDir);
					this.watchCallback(routes);
					console.log(`Rescan complete, found ${routes.length} routes`);
				}
			} catch (error) {
				console.error('Error during route rescan:', error);
			}
		}, this.debounceDelay);
	}

	/**
	 * Convert glob pattern to regex for chokidar ignored option
	 */
	private convertGlobToRegex(pattern: string): RegExp {
		// Convert glob pattern to regex
		let regexPattern = pattern
			.replace(/\*\*/g, '___DOUBLESTAR___') // Temporarily replace **
			.replace(/\*/g, '___STAR___') // Temporarily replace *
			.replace(/\?/g, '___QUESTION___') // Temporarily replace ?
			.replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape regex special chars
			.replace(/___DOUBLESTAR___/g, '.*') // ** matches any characters including /
			.replace(/___STAR___/g, '[^/]*') // * matches any characters except /
			.replace(/___QUESTION___/g, '.'); // ? matches any single character

		return new RegExp(regexPattern);
	}

	/**
	 * Clean up resources (stop file watcher)
	 */
	destroy(): void {
		this.stopWatching();
	}

	async parseServerFile(filePath: string): Promise<RouteInfo> {
		const { TypeScriptParser } = await import('./TypeScriptParser.js');
		const parser = new TypeScriptParser();

		try {
			const sourceFile = parser.parseFile(filePath);

			// Check for parsing errors
			if (sourceFile.parseDiagnostics && sourceFile.parseDiagnostics.length > 0) {
				const errors = sourceFile.parseDiagnostics.map((d) => d.messageText).join(', ');
				throw new Error(`TypeScript parsing errors: ${errors}`);
			}

			const functionExports = parser.extractFunctionExports(sourceFile);

			// Extract HTTP methods and their information
			const methods: HttpMethod[] = [];
			const parameters: ParameterInfo[] = [];
			let description: string | undefined;
			let tags: string[] = [];

			for (const funcExport of functionExports) {
				const method = funcExport.name as HttpMethod;
				methods.push(method);

				// Extract JSDoc information for the route
				if (funcExport.jsDoc) {
					if (!description && funcExport.jsDoc.summary) {
						description = funcExport.jsDoc.summary;
					}
					if (funcExport.jsDoc.tags) {
						tags = [...tags, ...funcExport.jsDoc.tags];
					}
				}

				// Extract parameters from RequestEvent usage
				const extractedParams = this.extractParametersFromFunction(funcExport, parser);
				parameters.push(...extractedParams);
			}

			// Remove duplicate tags
			tags = [...new Set(tags)];

			return {
				path: '', // Will be set by the caller
				methods,
				parameters,
				description,
				tags: tags.length > 0 ? tags : undefined
			};
		} catch (error) {
			throw new Error(`Failed to parse server file ${filePath}: ${error}`);
		}
	}

	private async parseServerFileWithRoot(filePath: string, rootDir: string): Promise<RouteInfo> {
		const routeInfo = await this.parseServerFile(filePath);
		const path = this.convertSvelteKitPath(filePath, rootDir);

		return {
			...routeInfo,
			path
		};
	}

	/**
	 * Extract parameter information from a function export
	 */
	private extractParametersFromFunction(funcExport: FunctionExport, parser: any): ParameterInfo[] {
		const parameters: ParameterInfo[] = [];

		// Get the function node for analysis
		const functionNode = parser.getFunctionNode(funcExport);
		if (functionNode) {
			// Analyze RequestEvent usage in the function body
			const usage = parser.analyzeRequestEventUsage(functionNode);

			// Add path parameters found in function body
			for (const paramName of usage.pathParams) {
				parameters.push({
					name: paramName,
					type: 'path',
					schema: { type: 'string' },
					required: true,
					description: `Path parameter: ${paramName}`
				});
			}

			// Add query parameters found in function body
			for (const paramName of usage.queryParams) {
				parameters.push({
					name: paramName,
					type: 'query',
					schema: { type: 'string' },
					required: false,
					description: `Query parameter: ${paramName}`
				});
			}

			// Add body parameter if request body is used
			if (usage.bodyUsed) {
				parameters.push({
					name: 'body',
					type: 'body',
					schema: { type: 'object' },
					required: true,
					description: 'Request body'
				});
			}
		}

		// Check function parameters for RequestEvent destructuring
		for (const param of funcExport.parameters) {
			const paramInfo = parser.getParameterInfo(param);

			// Check if this is a RequestEvent parameter
			if (parser.isRequestEvent(paramInfo.type)) {
				// Extract additional parameters from destructuring pattern
				const destructuredParams = this.extractParametersFromRequestEvent(paramInfo.name);
				parameters.push(...destructuredParams);
			}
		}

		return parameters;
	}

	/**
	 * Extract parameters from RequestEvent destructuring pattern
	 */
	private extractParametersFromRequestEvent(paramName: string): ParameterInfo[] {
		const parameters: ParameterInfo[] = [];

		// Look for params destructuring: { params } or { params: { id } }
		const paramsMatch = paramName.match(/params(?:\s*:\s*\{([^}]+)\})?/);
		if (paramsMatch) {
			if (paramsMatch[1]) {
				// Specific params destructured: { params: { id, slug } }
				const paramNames = paramsMatch[1].split(',').map((p) => p.trim());
				for (const name of paramNames) {
					parameters.push({
						name,
						type: 'path',
						schema: { type: 'string' },
						required: true,
						description: `Path parameter: ${name}`
					});
				}
			}
		}

		return parameters;
	}
}
