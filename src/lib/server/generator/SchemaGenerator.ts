import ts from 'typescript';
import type { JSONSchema } from '../types/index.js';
import { TypeScriptParser } from '../scanner/TypeScriptParser.js';

export class SchemaGenerator {
	private parser: TypeScriptParser;

	constructor() {
		this.parser = new TypeScriptParser();
	}

	/**
	 * Convert TypeScript type to JSON Schema
	 */
	convertTypeToSchema(type: ts.TypeNode | ts.Type | undefined): JSONSchema {
		return this.parser.convertTypeToSchema(type);
	}

	/**
	 * Generate schema for primitive TypeScript types
	 */
	generatePrimitiveSchema(typeName: string): JSONSchema {
		switch (typeName.toLowerCase()) {
			case 'string':
				return { type: 'string' };
			case 'number':
				return { type: 'number' };
			case 'integer':
				return { type: 'integer' };
			case 'boolean':
				return { type: 'boolean' };
			case 'null':
				return { type: 'null' };
			case 'date':
				return { type: 'string', format: 'date-time' };
			default:
				return { type: 'object', description: `Unknown primitive type: ${typeName}` };
		}
	}

	/**
	 * Generate schema for array types
	 */
	generateArraySchema(itemType: ts.TypeNode | JSONSchema): JSONSchema {
		let items: JSONSchema;

		if ('type' in itemType) {
			// Already a JSONSchema
			items = itemType;
		} else {
			// TypeScript TypeNode
			items = this.convertTypeToSchema(itemType);
		}

		return {
			type: 'array',
			items
		};
	}

	/**
	 * Generate schema for object types with properties
	 */
	generateObjectSchema(
		properties: Record<string, JSONSchema>,
		requiredFields?: string[]
	): JSONSchema {
		const schema: JSONSchema = {
			type: 'object',
			properties
		};

		if (requiredFields && requiredFields.length > 0) {
			schema.required = requiredFields;
		}

		return schema;
	}

	/**
	 * Generate schema for union types (oneOf)
	 */
	generateUnionSchema(types: JSONSchema[]): JSONSchema {
		// If all types are the same primitive type, just return that type
		const uniqueTypes = [...new Set(types.map((t) => t.type))];
		if (uniqueTypes.length === 1 && uniqueTypes[0] !== 'object') {
			return { type: uniqueTypes[0] as any };
		}

		return { oneOf: types };
	}

	/**
	 * Generate schema for enum types
	 */
	generateEnumSchema(values: any[], type: 'string' | 'number' | 'boolean' = 'string'): JSONSchema {
		return {
			type,
			enum: values
		};
	}

	/**
	 * Generate request body schema (placeholder for task 6.3)
	 */
	generateRequestSchema(type: any): JSONSchema {
		if (type) {
			return this.convertTypeToSchema(type);
		}
		return { type: 'object', description: 'Request body schema not available' };
	}

	/**
	 * Generate response schema (placeholder for task 6.3)
	 */
	generateResponseSchema(type: any): JSONSchema {
		if (type) {
			return this.convertTypeToSchema(type);
		}
		return { type: 'object', description: 'Response schema not available' };
	}

	/**
	 * Generate parameter schema (placeholder for task 6.2)
	 */
	generateParameterSchema(type: any): JSONSchema {
		if (type) {
			return this.convertTypeToSchema(type);
		}
		return { type: 'string', description: 'Parameter schema not available' };
	}
}
