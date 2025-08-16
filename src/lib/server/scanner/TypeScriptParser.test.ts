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

	describe('convertTypeToSchema', () => {
		it('should handle undefined type', () => {
			const schema = parser.convertTypeToSchema(undefined);
			expect(schema).toEqual({ type: 'object', description: 'Unknown type' });
		});

		it('should convert primitive TypeScript keyword types', () => {
			const stringType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const numberType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword);
			const booleanType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.BooleanKeyword);
			const nullType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.NullKeyword);
			const undefinedType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.UndefinedKeyword);

			expect(parser.convertTypeToSchema(stringType)).toEqual({ type: 'string' });
			expect(parser.convertTypeToSchema(numberType)).toEqual({ type: 'number' });
			expect(parser.convertTypeToSchema(booleanType)).toEqual({ type: 'boolean' });
			expect(parser.convertTypeToSchema(nullType)).toEqual({ type: 'null' });
			expect(parser.convertTypeToSchema(undefinedType)).toEqual({ type: 'null' });
		});

		it('should convert array types', () => {
			const stringType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const arrayType = ts.factory.createArrayTypeNode(stringType);

			const schema = parser.convertTypeToSchema(arrayType);

			expect(schema).toEqual({
				type: 'array',
				items: { type: 'string' }
			});
		});

		it('should convert nested array types', () => {
			const numberType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword);
			const innerArrayType = ts.factory.createArrayTypeNode(numberType);
			const outerArrayType = ts.factory.createArrayTypeNode(innerArrayType);

			const schema = parser.convertTypeToSchema(outerArrayType);

			expect(schema).toEqual({
				type: 'array',
				items: {
					type: 'array',
					items: { type: 'number' }
				}
			});
		});

		it('should convert union types', () => {
			const stringType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const numberType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword);
			const unionType = ts.factory.createUnionTypeNode([stringType, numberType]);

			const schema = parser.convertTypeToSchema(unionType);

			expect(schema).toEqual({
				oneOf: [{ type: 'string' }, { type: 'number' }]
			});
		});

		it('should simplify union of same primitive types', () => {
			const stringType1 = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const stringType2 = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const unionType = ts.factory.createUnionTypeNode([stringType1, stringType2]);

			const schema = parser.convertTypeToSchema(unionType);

			expect(schema).toEqual({ type: 'string' });
		});

		it('should convert type literals with properties', () => {
			const nameProperty = ts.factory.createPropertySignature(
				undefined,
				'name',
				undefined,
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			);
			const ageProperty = ts.factory.createPropertySignature(
				undefined,
				'age',
				undefined,
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword)
			);
			const typeLiteral = ts.factory.createTypeLiteralNode([nameProperty, ageProperty]);

			const schema = parser.convertTypeToSchema(typeLiteral);

			expect(schema).toEqual({
				type: 'object',
				properties: {
					name: { type: 'string' },
					age: { type: 'number' }
				},
				required: ['name', 'age']
			});
		});

		it('should handle optional properties in type literals', () => {
			const nameProperty = ts.factory.createPropertySignature(
				undefined,
				'name',
				undefined,
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			);
			const descriptionProperty = ts.factory.createPropertySignature(
				undefined,
				'description',
				ts.factory.createToken(ts.SyntaxKind.QuestionToken),
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			);
			const typeLiteral = ts.factory.createTypeLiteralNode([nameProperty, descriptionProperty]);

			const schema = parser.convertTypeToSchema(typeLiteral);

			expect(schema).toEqual({
				type: 'object',
				properties: {
					name: { type: 'string' },
					description: { type: 'string' }
				},
				required: ['name']
			});
		});

		it('should convert built-in type references', () => {
			// Array<string>
			const arrayRef = ts.factory.createTypeReferenceNode('Array', [
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			]);

			const arraySchema = parser.convertTypeToSchema(arrayRef);
			expect(arraySchema).toEqual({
				type: 'array',
				items: { type: 'string' }
			});

			// Date
			const dateRef = ts.factory.createTypeReferenceNode('Date');
			const dateSchema = parser.convertTypeToSchema(dateRef);
			expect(dateSchema).toEqual({ type: 'string', format: 'date-time' });

			// Record<string, number>
			const recordRef = ts.factory.createTypeReferenceNode('Record', [
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword),
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword)
			]);

			const recordSchema = parser.convertTypeToSchema(recordRef);
			expect(recordSchema).toEqual({
				type: 'object',
				additionalProperties: { type: 'number' }
			});
		});

		it('should handle Promise types by unwrapping', () => {
			const promiseRef = ts.factory.createTypeReferenceNode('Promise', [
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			]);

			const schema = parser.convertTypeToSchema(promiseRef);
			expect(schema).toEqual({ type: 'string' });
		});

		it('should convert literal types to enums', () => {
			// String literal
			const stringLiteral = ts.factory.createLiteralTypeNode(
				ts.factory.createStringLiteral('hello')
			);
			const stringSchema = parser.convertTypeToSchema(stringLiteral);
			expect(stringSchema).toEqual({ type: 'string', enum: ['hello'] });

			// Number literal
			const numberLiteral = ts.factory.createLiteralTypeNode(ts.factory.createNumericLiteral('42'));
			const numberSchema = parser.convertTypeToSchema(numberLiteral);
			expect(numberSchema).toEqual({ type: 'number', enum: [42] });

			// Boolean literal
			const trueLiteral = ts.factory.createLiteralTypeNode(ts.factory.createTrue());
			const booleanSchema = parser.convertTypeToSchema(trueLiteral);
			expect(booleanSchema).toEqual({ type: 'boolean', enum: [true] });
		});

		it('should handle unknown type references as $ref', () => {
			const customRef = ts.factory.createTypeReferenceNode('CustomInterface');

			const schema = parser.convertTypeToSchema(customRef);
			expect(schema).toEqual({ $ref: '#/components/schemas/CustomInterface' });
		});

		it('should handle unknown TypeScript syntax kinds', () => {
			// Create a type node with an unknown kind (using any to bypass type checking)
			const unknownType = {
				kind: 999999, // Non-existent kind
				getText: () => 'UnknownType'
			} as any;

			const schema = parser.convertTypeToSchema(unknownType);
			expect(schema).toEqual({
				type: 'object',
				description: 'Unknown type: 999999'
			});
		});

		it('should handle complex nested structures', () => {
			// Create: { users: Array<{ id: string; name: string; active?: boolean }> }
			const userIdProperty = ts.factory.createPropertySignature(
				undefined,
				'id',
				undefined,
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			);
			const userNameProperty = ts.factory.createPropertySignature(
				undefined,
				'name',
				undefined,
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			);
			const userActiveProperty = ts.factory.createPropertySignature(
				undefined,
				'active',
				ts.factory.createToken(ts.SyntaxKind.QuestionToken),
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.BooleanKeyword)
			);

			const userTypeLiteral = ts.factory.createTypeLiteralNode([
				userIdProperty,
				userNameProperty,
				userActiveProperty
			]);

			const usersArrayType = ts.factory.createArrayTypeNode(userTypeLiteral);

			const usersProperty = ts.factory.createPropertySignature(
				undefined,
				'users',
				undefined,
				usersArrayType
			);

			const rootTypeLiteral = ts.factory.createTypeLiteralNode([usersProperty]);

			const schema = parser.convertTypeToSchema(rootTypeLiteral);

			expect(schema).toEqual({
				type: 'object',
				properties: {
					users: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								id: { type: 'string' },
								name: { type: 'string' },
								active: { type: 'boolean' }
							},
							required: ['id', 'name']
						}
					}
				},
				required: ['users']
			});
		});
	});
});
