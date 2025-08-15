import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TypeScriptParser } from './TypeScriptParser.js';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('TypeScriptParser', () => {
	let parser: TypeScriptParser;
	let tempDir: string;

	beforeEach(() => {
		parser = new TypeScriptParser();
		tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'typescript-parser-test-'));
	});

	afterEach(() => {
		// Clean up temp files
		if (fs.existsSync(tempDir)) {
			fs.rmSync(tempDir, { recursive: true, force: true });
		}
	});

	const createTempFile = (filename: string, content: string): string => {
		const filePath = path.join(tempDir, filename);
		fs.writeFileSync(filePath, content);
		return filePath;
	};

	describe('parseFile', () => {
		it('should parse a valid TypeScript file', () => {
			const content = `
				export function GET() {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);

			const sourceFile = parser.parseFile(filePath);

			expect(sourceFile).toBeDefined();
			expect(sourceFile.fileName).toBe('test.ts');
		});

		it('should throw error for non-existent file', () => {
			expect(() => parser.parseFile('/non/existent/file.ts')).toThrow('File not found');
		});
	});

	describe('extractFunctionExports', () => {
		it('should extract exported GET function', () => {
			const content = `
				export function GET() {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(1);
			expect(exports[0].name).toBe('GET');
		});

		it('should extract multiple HTTP method exports', () => {
			const content = `
				export function GET() {
					return new Response('Hello');
				}
				
				export function POST() {
					return new Response('Created');
				}
				
				export function PUT() {
					return new Response('Updated');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(3);
			expect(exports.map((e) => e.name)).toEqual(['GET', 'POST', 'PUT']);
		});

		it('should extract exported arrow function variables', () => {
			const content = `
				export const GET = () => {
					return new Response('Hello');
				};
				
				export const POST = function() {
					return new Response('Created');
				};
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(2);
			expect(exports.map((e) => e.name)).toEqual(['GET', 'POST']);
		});

		it('should ignore non-HTTP method exports', () => {
			const content = `
				export function GET() {
					return new Response('Hello');
				}
				
				export function helper() {
					return 'not an HTTP method';
				}
				
				export const config = { prerender: true };
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(1);
			expect(exports[0].name).toBe('GET');
		});

		it('should ignore non-exported functions', () => {
			const content = `
				function GET() {
					return new Response('Hello');
				}
				
				export function POST() {
					return new Response('Created');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(1);
			expect(exports[0].name).toBe('POST');
		});

		it('should extract function parameters', () => {
			const content = `
				export function GET({ params, url }: RequestEvent) {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(1);
			expect(exports[0].parameters).toHaveLength(1);
			expect(exports[0].parameters[0].name.getText()).toBe('{ params, url }');
		});
	});

	describe('extractJSDocComments', () => {
		it('should extract basic JSDoc comment', () => {
			const content = `
				/**
				 * Get user information
				 */
				export function GET() {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const jsDoc = exports[0].jsDoc;

			expect(jsDoc?.summary).toBe('Get user information');
		});

		it('should extract JSDoc with summary and description', () => {
			const content = `
				/**
				 * Get user information
				 * This endpoint returns detailed user information
				 * including profile data and preferences.
				 */
				export function GET() {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const jsDoc = exports[0].jsDoc;

			expect(jsDoc?.summary).toBe('Get user information');
			expect(jsDoc?.description).toContain('This endpoint returns detailed user information');
		});

		it('should extract JSDoc tags', () => {
			const content = `
				/**
				 * Get user information
				 * @summary User data endpoint
				 * @description Returns user profile information
				 * @tag users
				 * @tag profile
				 * @deprecated Use /api/v2/users instead
				 */
				export function GET() {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const jsDoc = exports[0].jsDoc;

			expect(jsDoc?.summary).toBe('User data endpoint');
			expect(jsDoc?.description).toBe('Returns user profile information');
			expect(jsDoc?.tags).toEqual(['users', 'profile']);
			expect(jsDoc?.deprecated).toBe(true);
		});

		it('should handle missing JSDoc comments', () => {
			const content = `
				export function GET() {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const jsDoc = exports[0].jsDoc;

			expect(jsDoc?.summary).toBeUndefined();
			expect(jsDoc?.description).toBeUndefined();
			expect(jsDoc?.tags).toBeUndefined();
			expect(jsDoc?.deprecated).toBeUndefined();
		});
	});

	describe('getParameterInfo', () => {
		it('should extract parameter information', () => {
			const content = `
				export function GET(event: RequestEvent) {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const paramInfo = parser.getParameterInfo(exports[0].parameters[0]);

			expect(paramInfo.name).toBe('event');
			expect(paramInfo.optional).toBe(false);
			expect(paramInfo.type?.getText()).toBe('RequestEvent');
		});

		it('should detect optional parameters', () => {
			const content = `
				export function GET(event?: RequestEvent) {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const paramInfo = parser.getParameterInfo(exports[0].parameters[0]);

			expect(paramInfo.name).toBe('event');
			expect(paramInfo.optional).toBe(true);
		});

		it('should handle destructured parameters', () => {
			const content = `
				export function GET({ params, url }: RequestEvent) {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const paramInfo = parser.getParameterInfo(exports[0].parameters[0]);

			expect(paramInfo.name).toBe('{ params, url }');
			expect(paramInfo.type?.getText()).toBe('RequestEvent');
		});
	});

	describe('isRequestEvent', () => {
		it('should identify RequestEvent type', () => {
			const content = `
				export function GET(event: RequestEvent) {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const isRequestEvent = parser.isRequestEvent(exports[0].parameters[0].type);

			expect(isRequestEvent).toBe(true);
		});

		it('should identify Request type', () => {
			const content = `
				export function GET(request: Request) {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const isRequestEvent = parser.isRequestEvent(exports[0].parameters[0].type);

			expect(isRequestEvent).toBe(true);
		});

		it('should return false for non-request types', () => {
			const content = `
				export function GET(data: string) {
					return new Response('Hello');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);
			const exports = parser.extractFunctionExports(sourceFile);

			const isRequestEvent = parser.isRequestEvent(exports[0].parameters[0].type);

			expect(isRequestEvent).toBe(false);
		});

		it('should handle undefined type', () => {
			const isRequestEvent = parser.isRequestEvent(undefined);

			expect(isRequestEvent).toBe(false);
		});
	});

	describe('complex scenarios', () => {
		it('should handle mixed export styles in same file', () => {
			const content = `
				/**
				 * Get all users
				 * @tag users
				 */
				export function GET() {
					return new Response('Users');
				}
				
				/**
				 * Create new user
				 * @tag users
				 * @deprecated Use POST /api/v2/users
				 */
				export const POST = async ({ request }: RequestEvent) => {
					return new Response('Created');
				};
				
				// This should be ignored
				export function helper() {
					return 'helper';
				}
				
				// This should also be ignored
				function DELETE() {
					return new Response('Deleted');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(2);

			const getExport = exports.find((e) => e.name === 'GET');
			const postExport = exports.find((e) => e.name === 'POST');

			expect(getExport?.jsDoc?.summary).toBe('Get all users');
			expect(getExport?.jsDoc?.tags).toEqual(['users']);

			expect(postExport?.jsDoc?.summary).toBe('Create new user');
			expect(postExport?.jsDoc?.deprecated).toBe(true);
		});

		it('should handle TypeScript with imports and interfaces', () => {
			const content = `
				import type { RequestEvent } from '@sveltejs/kit';
				
				interface User {
					id: string;
					name: string;
				}
				
				/**
				 * Get user by ID
				 */
				export function GET({ params }: RequestEvent<{ id: string }>) {
					return new Response('User');
				}
				
				/**
				 * Update user
				 */
				export async function PUT({ request, params }: RequestEvent<{ id: string }>) {
					const user: User = await request.json();
					return new Response('Updated');
				}
			`;
			const filePath = createTempFile('test.ts', content);
			const sourceFile = parser.parseFile(filePath);

			const exports = parser.extractFunctionExports(sourceFile);

			expect(exports).toHaveLength(2);
			expect(exports.map((e) => e.name)).toEqual(['GET', 'PUT']);

			const getExport = exports.find((e) => e.name === 'GET');
			expect(getExport?.jsDoc?.summary).toBe('Get user by ID');
		});
	});
});
