import { describe, it, expect, beforeEach } from 'vitest';
import ts from 'typescript';
import { SchemaGenerator } from './SchemaGenerator.js';
import type { JSONSchema } from '../types/index.js';

describe('SchemaGenerator', () => {
	let generator: SchemaGenerator;

	beforeEach(() => {
		generator = new SchemaGenerator();
	});

	describe('generatePrimitiveSchema', () => {
		it('should generate string schema', () => {
			const schema = generator.generatePrimitiveSchema('string');
			expect(schema).toEqual({ type: 'string' });
		});

		it('should generate number schema', () => {
			const schema = generator.generatePrimitiveSchema('number');
			expect(schema).toEqual({ type: 'number' });
		});

		it('should generate integer schema', () => {
			const schema = generator.generatePrimitiveSchema('integer');
			expect(schema).toEqual({ type: 'integer' });
		});

		it('should generate boolean schema', () => {
			const schema = generator.generatePrimitiveSchema('boolean');
			expect(schema).toEqual({ type: 'boolean' });
		});

		it('should generate null schema', () => {
			const schema = generator.generatePrimitiveSchema('null');
			expect(schema).toEqual({ type: 'null' });
		});

		it('should generate date schema with format', () => {
			const schema = generator.generatePrimitiveSchema('date');
			expect(schema).toEqual({ type: 'string', format: 'date-time' });
		});

		it('should handle unknown primitive types', () => {
			const schema = generator.generatePrimitiveSchema('unknown');
			expect(schema).toEqual({
				type: 'object',
				description: 'Unknown primitive type: unknown'
			});
		});

		it('should be case insensitive', () => {
			const schema = generator.generatePrimitiveSchema('STRING');
			expect(schema).toEqual({ type: 'string' });
		});
	});

	describe('generateArraySchema', () => {
		it('should generate array schema with primitive item type', () => {
			const itemSchema: JSONSchema = { type: 'string' };
			const schema = generator.generateArraySchema(itemSchema);

			expect(schema).toEqual({
				type: 'array',
				items: { type: 'string' }
			});
		});

		it('should generate array schema with object item type', () => {
			const itemSchema: JSONSchema = {
				type: 'object',
				properties: {
					id: { type: 'number' },
					name: { type: 'string' }
				}
			};
			const schema = generator.generateArraySchema(itemSchema);

			expect(schema).toEqual({
				type: 'array',
				items: itemSchema
			});
		});

		it('should handle TypeScript TypeNode for array items', () => {
			// Create a simple string type node
			const stringTypeNode = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const schema = generator.generateArraySchema(stringTypeNode);

			expect(schema).toEqual({
				type: 'array',
				items: { type: 'string' }
			});
		});
	});

	describe('generateObjectSchema', () => {
		it('should generate object schema with properties', () => {
			const properties = {
				id: { type: 'number' as const },
				name: { type: 'string' as const },
				active: { type: 'boolean' as const }
			};

			const schema = generator.generateObjectSchema(properties);

			expect(schema).toEqual({
				type: 'object',
				properties
			});
		});

		it('should generate object schema with required fields', () => {
			const properties = {
				id: { type: 'number' as const },
				name: { type: 'string' as const },
				description: { type: 'string' as const }
			};
			const required = ['id', 'name'];

			const schema = generator.generateObjectSchema(properties, required);

			expect(schema).toEqual({
				type: 'object',
				properties,
				required
			});
		});

		it('should handle empty properties', () => {
			const schema = generator.generateObjectSchema({});

			expect(schema).toEqual({
				type: 'object',
				properties: {}
			});
		});

		it('should not include required field if empty', () => {
			const properties = {
				name: { type: 'string' as const }
			};

			const schema = generator.generateObjectSchema(properties, []);

			expect(schema).toEqual({
				type: 'object',
				properties
			});
			expect(schema.required).toBeUndefined();
		});
	});

	describe('generateUnionSchema', () => {
		it('should generate oneOf schema for different types', () => {
			const types: JSONSchema[] = [
				{ type: 'string' },
				{ type: 'object', properties: { id: { type: 'number' } } }
			];

			const schema = generator.generateUnionSchema(types);

			expect(schema).toEqual({ oneOf: types });
		});

		it('should simplify union of same primitive types', () => {
			const types: JSONSchema[] = [{ type: 'string' }, { type: 'string' }];

			const schema = generator.generateUnionSchema(types);

			expect(schema).toEqual({ type: 'string' });
		});

		it('should handle mixed primitive types as oneOf', () => {
			const types: JSONSchema[] = [{ type: 'string' }, { type: 'number' }];

			const schema = generator.generateUnionSchema(types);

			expect(schema).toEqual({ oneOf: types });
		});

		it('should not simplify when objects are involved', () => {
			const types: JSONSchema[] = [{ type: 'string' }, { type: 'object' }];

			const schema = generator.generateUnionSchema(types);

			expect(schema).toEqual({ oneOf: types });
		});
	});

	describe('generateEnumSchema', () => {
		it('should generate string enum schema', () => {
			const values = ['red', 'green', 'blue'];
			const schema = generator.generateEnumSchema(values, 'string');

			expect(schema).toEqual({
				type: 'string',
				enum: values
			});
		});

		it('should generate number enum schema', () => {
			const values = [1, 2, 3];
			const schema = generator.generateEnumSchema(values, 'number');

			expect(schema).toEqual({
				type: 'number',
				enum: values
			});
		});

		it('should generate boolean enum schema', () => {
			const values = [true, false];
			const schema = generator.generateEnumSchema(values, 'boolean');

			expect(schema).toEqual({
				type: 'boolean',
				enum: values
			});
		});

		it('should default to string type', () => {
			const values = ['option1', 'option2'];
			const schema = generator.generateEnumSchema(values);

			expect(schema).toEqual({
				type: 'string',
				enum: values
			});
		});
	});

	describe('convertTypeToSchema', () => {
		it('should handle undefined type', () => {
			const schema = generator.convertTypeToSchema(undefined);
			expect(schema).toEqual({ type: 'object', description: 'Unknown type' });
		});

		it('should convert TypeScript keyword types', () => {
			const stringType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const schema = generator.convertTypeToSchema(stringType);
			expect(schema).toEqual({ type: 'string' });
		});

		it('should convert array types', () => {
			const stringType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const arrayType = ts.factory.createArrayTypeNode(stringType);
			const schema = generator.convertTypeToSchema(arrayType);

			expect(schema).toEqual({
				type: 'array',
				items: { type: 'string' }
			});
		});

		it('should convert union types', () => {
			const stringType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const numberType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword);
			const unionType = ts.factory.createUnionTypeNode([stringType, numberType]);
			const schema = generator.convertTypeToSchema(unionType);

			expect(schema).toEqual({
				oneOf: [{ type: 'string' }, { type: 'number' }]
			});
		});

		it('should convert type literals', () => {
			const propertySignature = ts.factory.createPropertySignature(
				undefined,
				'name',
				undefined,
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			);
			const typeLiteral = ts.factory.createTypeLiteralNode([propertySignature]);
			const schema = generator.convertTypeToSchema(typeLiteral);

			expect(schema).toEqual({
				type: 'object',
				properties: {
					name: { type: 'string' }
				},
				required: ['name']
			});
		});

		it('should handle optional properties in type literals', () => {
			const propertySignature = ts.factory.createPropertySignature(
				undefined,
				'description',
				ts.factory.createToken(ts.SyntaxKind.QuestionToken),
				ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword)
			);
			const typeLiteral = ts.factory.createTypeLiteralNode([propertySignature]);
			const schema = generator.convertTypeToSchema(typeLiteral);

			expect(schema).toEqual({
				type: 'object',
				properties: {
					description: { type: 'string' }
				}
			});
			expect(schema.required).toBeUndefined();
		});
	});

	describe('placeholder methods', () => {
		it('should handle generateRequestSchema with type', () => {
			const stringType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
			const schema = generator.generateRequestSchema(stringType);
			expect(schema).toEqual({ type: 'string' });
		});

		it('should handle generateRequestSchema without type', () => {
			const schema = generator.generateRequestSchema(null);
			expect(schema).toEqual({
				type: 'object',
				description: 'Request body schema not available'
			});
		});

		it('should handle generateResponseSchema with type', () => {
			const numberType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword);
			const schema = generator.generateResponseSchema(numberType);
			expect(schema).toEqual({ type: 'number' });
		});

		it('should handle generateResponseSchema without type', () => {
			const schema = generator.generateResponseSchema(null);
			expect(schema).toEqual({
				type: 'object',
				description: 'Response schema not available'
			});
		});

		it('should handle generateParameterSchema with type', () => {
			const booleanType = ts.factory.createKeywordTypeNode(ts.SyntaxKind.BooleanKeyword);
			const schema = generator.generateParameterSchema(booleanType);
			expect(schema).toEqual({ type: 'boolean' });
		});

		it('should handle generateParameterSchema without type', () => {
			const schema = generator.generateParameterSchema(null);
			expect(schema).toEqual({
				type: 'string',
				description: 'Parameter schema not available'
			});
		});
	});
});
