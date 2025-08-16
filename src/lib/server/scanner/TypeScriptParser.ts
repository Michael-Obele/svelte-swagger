import ts from 'typescript';
import * as fs from 'fs';
import * as path from 'path';
import type { JSONSchema, DocumentationInfo, HttpMethod } from '../types/index.js';

export interface FunctionExport {
	name: string;
	node: ts.FunctionDeclaration | ts.VariableDeclaration;
	parameters: ts.ParameterDeclaration[];
	returnType?: ts.TypeNode;
	jsDoc?: DocumentationInfo;
}

export class TypeScriptParser {
	private program: ts.Program | null = null;
	private checker: ts.TypeChecker | null = null;

	/**
	 * Parse a TypeScript file and return the source file AST
	 */
	parseFile(filePath: string): ts.SourceFile {
		if (!fs.existsSync(filePath)) {
			throw new Error(`File not found: ${filePath}`);
		}

		const fileContent = fs.readFileSync(filePath, 'utf-8');
		const sourceFile = ts.createSourceFile(
			path.basename(filePath),
			fileContent,
			ts.ScriptTarget.Latest,
			true
		);

		// Create a program for type checking if we don't have one
		if (!this.program) {
			this.program = ts.createProgram([filePath], {
				target: ts.ScriptTarget.Latest,
				module: ts.ModuleKind.ESNext,
				moduleResolution: ts.ModuleResolutionKind.Node10,
				allowJs: true,
				declaration: true,
				esModuleInterop: true,
				skipLibCheck: true
			});
			this.checker = this.program.getTypeChecker();
		}

		return sourceFile;
	}

	/**
	 * Extract function exports from a source file, focusing on HTTP method handlers
	 */
	extractFunctionExports(sourceFile: ts.SourceFile): FunctionExport[] {
		const exports: FunctionExport[] = [];
		const httpMethods: HttpMethod[] = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'];

		const visit = (node: ts.Node) => {
			// Check for exported function declarations
			if (ts.isFunctionDeclaration(node) && this.isExported(node)) {
				const name = node.name?.text;
				if (name && httpMethods.includes(name as HttpMethod)) {
					exports.push({
						name,
						node,
						parameters: Array.from(node.parameters),
						returnType: node.type,
						jsDoc: this.extractJSDocComments(node)
					});
				}
			}

			// Check for exported variable declarations (arrow functions)
			if (ts.isVariableStatement(node) && this.isExported(node)) {
				node.declarationList.declarations.forEach((declaration) => {
					if (ts.isVariableDeclaration(declaration) && declaration.name) {
						const name = ts.isIdentifier(declaration.name)
							? declaration.name.text
							: declaration.name.getText();
						if (httpMethods.includes(name as HttpMethod)) {
							// Check if it's an arrow function or function expression
							if (
								declaration.initializer &&
								(ts.isArrowFunction(declaration.initializer) ||
									ts.isFunctionExpression(declaration.initializer))
							) {
								const func = declaration.initializer;
								exports.push({
									name,
									node: declaration,
									parameters: Array.from(func.parameters),
									returnType: func.type,
									jsDoc: this.extractJSDocComments(node)
								});
							}
						}
					}
				});
			}

			ts.forEachChild(node, visit);
		};

		visit(sourceFile);
		return exports;
	}

	/**
	 * Extract JSDoc comments from a TypeScript node
	 */
	extractJSDocComments(node: ts.Node): DocumentationInfo {
		const jsDocTags = ts.getJSDocTags(node);
		const jsDocComments = ts.getJSDocCommentsAndTags(node);

		let summary: string | undefined;
		let description: string | undefined;
		let tags: string[] = [];
		let deprecated = false;

		// Extract main comment text
		for (const comment of jsDocComments) {
			if (ts.isJSDoc(comment)) {
				const commentText = comment.comment;
				if (typeof commentText === 'string') {
					if (!summary) {
						// First line becomes summary, rest becomes description
						const lines = commentText.split('\n');
						summary = lines[0]?.trim();
						if (lines.length > 1) {
							description = lines.slice(1).join('\n').trim();
						}
					}
				}
			}
		}

		// Extract JSDoc tags
		for (const tag of jsDocTags) {
			switch (tag.tagName.text) {
				case 'summary':
					if (tag.comment && typeof tag.comment === 'string') {
						summary = tag.comment;
					}
					break;
				case 'description':
					if (tag.comment && typeof tag.comment === 'string') {
						description = tag.comment;
					}
					break;
				case 'tag':
					if (tag.comment && typeof tag.comment === 'string') {
						tags.push(tag.comment);
					}
					break;
				case 'deprecated':
					deprecated = true;
					break;
			}
		}

		return {
			summary,
			description,
			tags: tags.length > 0 ? tags : undefined,
			deprecated: deprecated || undefined
		};
	}

	/**
	 * Check if a node is exported
	 */
	private isExported(node: ts.Node): boolean {
		return (
			node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false
		);
	}

	/**
	 * Get parameter information from a function parameter
	 */
	getParameterInfo(parameter: ts.ParameterDeclaration): {
		name: string;
		type?: ts.TypeNode;
		optional: boolean;
		jsDoc?: DocumentationInfo;
	} {
		const name = ts.isIdentifier(parameter.name) ? parameter.name.text : parameter.name.getText();
		const optional = !!parameter.questionToken;
		const type = parameter.type;
		const jsDoc = this.extractJSDocComments(parameter);

		return {
			name,
			type,
			optional,
			jsDoc
		};
	}

	/**
	 * Check if a type node represents a SvelteKit RequestEvent
	 */
	isRequestEvent(typeNode?: ts.TypeNode): boolean {
		if (!typeNode) return false;

		const typeText = typeNode.getText ? typeNode.getText() : String(typeNode);
		return typeText.includes('RequestEvent') || typeText.includes('Request');
	}

	/**
	 * Analyze RequestEvent usage in function body to extract parameter information
	 */
	analyzeRequestEventUsage(
		functionNode: ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression
	): {
		pathParams: string[];
		queryParams: string[];
		bodyUsed: boolean;
		headersUsed: boolean;
	} {
		const result = {
			pathParams: [] as string[],
			queryParams: [] as string[],
			bodyUsed: false,
			headersUsed: false
		};

		if (!functionNode.body) return result;

		const visit = (node: ts.Node) => {
			// Look for params.paramName access
			if (ts.isPropertyAccessExpression(node)) {
				const text = node.getText ? node.getText() : String(node);

				// Check for params access: params.id, params.slug, etc.
				const paramsMatch = text.match(/params\.(\w+)/);
				if (paramsMatch && !result.pathParams.includes(paramsMatch[1])) {
					result.pathParams.push(paramsMatch[1]);
				}

				// Check for request body usage
				if (
					text.includes('request.json') ||
					text.includes('request.text') ||
					text.includes('request.formData')
				) {
					result.bodyUsed = true;
				}

				// Check for headers usage
				if (text.includes('request.headers') || text.includes('headers.get')) {
					result.headersUsed = true;
				}
			}

			// Look for searchParams.get() calls
			if (ts.isCallExpression(node)) {
				const text = node.getText ? node.getText() : String(node);

				// Check for URL searchParams access: url.searchParams.get('param')
				const queryMatch = text.match(/(?:url\.)?searchParams\.get\(['"`](\w+)['"`]\)/);
				if (queryMatch && !result.queryParams.includes(queryMatch[1])) {
					result.queryParams.push(queryMatch[1]);
				}
			}

			ts.forEachChild(node, visit);
		};

		visit(functionNode.body);
		return result;
	}

	/**
	 * Extract response type information from function return statements
	 */
	analyzeResponseType(
		functionNode: ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression
	): {
		statusCodes: number[];
		contentTypes: string[];
		hasJsonResponse: boolean;
	} {
		const result = {
			statusCodes: [] as number[],
			contentTypes: [] as string[],
			hasJsonResponse: false
		};

		if (!functionNode.body) return result;

		const visit = (node: ts.Node) => {
			// Look for Response constructor calls
			if (
				ts.isNewExpression(node) &&
				(node.expression.getText ? node.expression.getText() : String(node.expression)) ===
					'Response'
			) {
				// Default status is 200
				if (!result.statusCodes.includes(200)) {
					result.statusCodes.push(200);
				}

				// Check for JSON.stringify in response body
				if (node.arguments && node.arguments.length > 0) {
					const firstArg = node.arguments[0];
					if (
						(firstArg.getText ? firstArg.getText() : String(firstArg)).includes('JSON.stringify')
					) {
						result.hasJsonResponse = true;
						if (!result.contentTypes.includes('application/json')) {
							result.contentTypes.push('application/json');
						}
					}
				}
			}

			// Look for json() helper function calls (SvelteKit pattern)
			if (
				ts.isCallExpression(node) &&
				(node.expression.getText ? node.expression.getText() : String(node.expression)) === 'json'
			) {
				result.hasJsonResponse = true;
				if (!result.statusCodes.includes(200)) {
					result.statusCodes.push(200);
				}
				if (!result.contentTypes.includes('application/json')) {
					result.contentTypes.push('application/json');
				}
			}

			// Look for error() helper function calls
			if (
				ts.isCallExpression(node) &&
				(node.expression.getText ? node.expression.getText() : String(node.expression)) === 'error'
			) {
				if (node.arguments && node.arguments.length > 0) {
					const statusArg = node.arguments[0];
					if (ts.isNumericLiteral(statusArg)) {
						const status = parseInt(statusArg.text);
						if (!result.statusCodes.includes(status)) {
							result.statusCodes.push(status);
						}
					}
				}
			}

			ts.forEachChild(node, visit);
		};

		visit(functionNode.body);

		// If no status codes found, assume 200
		if (result.statusCodes.length === 0) {
			result.statusCodes.push(200);
		}

		return result;
	}

	/**
	 * Get the function node from a FunctionExport
	 */
	getFunctionNode(
		functionExport: FunctionExport
	): ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression | null {
		if (ts.isFunctionDeclaration(functionExport.node)) {
			return functionExport.node;
		}

		if (ts.isVariableDeclaration(functionExport.node) && functionExport.node.initializer) {
			const initializer = functionExport.node.initializer;
			if (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer)) {
				return initializer;
			}
		}

		return null;
	}

	/**
	 * Convert TypeScript type node to JSON Schema
	 */
	convertTypeToSchema(typeNode: ts.TypeNode | ts.Type | undefined): JSONSchema {
		if (!typeNode) {
			return { type: 'object', description: 'Unknown type' };
		}

		// Handle TypeScript TypeNode AST nodes first - these have kind property
		if ('kind' in typeNode && typeof (typeNode as any).kind === 'number') {
			return this.convertTypeNodeToSchema(typeNode as ts.TypeNode);
		}

		// Handle TypeScript Type objects (from type checker) - these have flags property
		if ('flags' in typeNode && typeof (typeNode as any).flags === 'number') {
			return this.convertTypeObjectToSchema(typeNode as ts.Type);
		}

		// Fallback for unknown type structure
		return { type: 'object', description: 'Unknown type structure' };
	}

	/**
	 * Convert TypeScript Type object to JSON Schema
	 */
	private convertTypeObjectToSchema(type: ts.Type): JSONSchema {
		if (!this.checker) {
			return { type: 'object', description: 'Type checker not available' };
		}

		// Primitive types
		if (type.flags & ts.TypeFlags.String) {
			return { type: 'string' };
		}
		if (type.flags & ts.TypeFlags.Number) {
			return { type: 'number' };
		}
		if (type.flags & ts.TypeFlags.Boolean) {
			return { type: 'boolean' };
		}
		if (type.flags & ts.TypeFlags.Null) {
			return { type: 'null' };
		}
		if (type.flags & ts.TypeFlags.Undefined) {
			return { type: 'null' };
		}

		// Array types
		if (this.checker.isArrayType(type)) {
			const elementType = this.checker.getTypeArguments(type as ts.TypeReference)[0];
			return {
				type: 'array',
				items: elementType ? this.convertTypeObjectToSchema(elementType) : { type: 'object' }
			};
		}

		// Union types
		if (type.flags & ts.TypeFlags.Union) {
			const unionType = type as ts.UnionType;
			const schemas = unionType.types.map((t) => this.convertTypeObjectToSchema(t));

			// If all types are the same primitive type, just return that type
			const uniqueTypes = [...new Set(schemas.map((s) => s.type))];
			if (uniqueTypes.length === 1 && uniqueTypes[0] !== 'object') {
				return { type: uniqueTypes[0] as any };
			}

			return { oneOf: schemas };
		}

		// Object types
		if (type.flags & ts.TypeFlags.Object) {
			const properties: { [key: string]: JSONSchema } = {};
			const required: string[] = [];

			const symbol = type.getSymbol();
			if (symbol) {
				const members = this.checker.getPropertiesOfType(type);
				for (const member of members) {
					const memberType = this.checker.getTypeOfSymbolAtLocation(
						member,
						member.valueDeclaration!
					);
					const memberName = member.getName();

					properties[memberName] = this.convertTypeObjectToSchema(memberType);

					// Check if property is required (not optional)
					if (!(member.flags & ts.SymbolFlags.Optional)) {
						required.push(memberName);
					}
				}
			}

			return {
				type: 'object',
				properties,
				...(required.length > 0 && { required })
			};
		}

		// Fallback for unknown types
		return { type: 'object', description: 'Unknown type' };
	}

	/**
	 * Convert TypeScript TypeNode to JSON Schema
	 */
	private convertTypeNodeToSchema(typeNode: ts.TypeNode): JSONSchema {
		switch (typeNode.kind) {
			case ts.SyntaxKind.StringKeyword:
				return { type: 'string' };

			case ts.SyntaxKind.NumberKeyword:
				return { type: 'number' };

			case ts.SyntaxKind.BooleanKeyword:
				return { type: 'boolean' };

			case ts.SyntaxKind.NullKeyword:
				return { type: 'null' };

			case ts.SyntaxKind.UndefinedKeyword:
				return { type: 'null' };

			case ts.SyntaxKind.ArrayType:
				const arrayType = typeNode as ts.ArrayTypeNode;
				return {
					type: 'array',
					items: this.convertTypeNodeToSchema(arrayType.elementType)
				};

			case ts.SyntaxKind.UnionType:
				const unionType = typeNode as ts.UnionTypeNode;
				const schemas = unionType.types.map((t) => this.convertTypeNodeToSchema(t));

				// If all types are the same primitive type, just return that type
				const uniqueTypes = [...new Set(schemas.map((s) => s.type))];
				if (uniqueTypes.length === 1 && uniqueTypes[0] !== 'object') {
					return { type: uniqueTypes[0] as any };
				}

				return { oneOf: schemas };

			case ts.SyntaxKind.TypeLiteral:
				const typeLiteral = typeNode as ts.TypeLiteralNode;
				const properties: { [key: string]: JSONSchema } = {};
				const required: string[] = [];

				for (const member of typeLiteral.members) {
					if (ts.isPropertySignature(member) && member.name) {
						const propertyName = ts.isIdentifier(member.name)
							? member.name.text
							: member.name.getText();
						const propertyType = member.type;

						if (propertyType) {
							properties[propertyName] = this.convertTypeNodeToSchema(propertyType);
						} else {
							properties[propertyName] = { type: 'object' };
						}

						// Check if property is required (no question token)
						if (!member.questionToken) {
							required.push(propertyName);
						}
					}
				}

				return {
					type: 'object',
					properties,
					...(required.length > 0 && { required })
				};

			case ts.SyntaxKind.TypeReference:
				const typeRef = typeNode as ts.TypeReferenceNode;
				const typeName = typeRef.typeName.getText();

				// Handle built-in types
				switch (typeName) {
					case 'Array':
						if (typeRef.typeArguments && typeRef.typeArguments.length > 0) {
							return {
								type: 'array',
								items: this.convertTypeNodeToSchema(typeRef.typeArguments[0])
							};
						}
						return { type: 'array', items: { type: 'object' } };

					case 'Record':
						if (typeRef.typeArguments && typeRef.typeArguments.length === 2) {
							return {
								type: 'object',
								additionalProperties: this.convertTypeNodeToSchema(typeRef.typeArguments[1])
							};
						}
						return { type: 'object' };

					case 'Date':
						return { type: 'string', format: 'date-time' };

					case 'Promise':
						if (typeRef.typeArguments && typeRef.typeArguments.length > 0) {
							return this.convertTypeNodeToSchema(typeRef.typeArguments[0]);
						}
						return { type: 'object' };

					default:
						// For custom interfaces/types, try to resolve using type checker
						if (this.checker && this.program) {
							const symbol = this.checker.getSymbolAtLocation(typeRef.typeName);
							if (symbol) {
								const type = this.checker.getTypeOfSymbolAtLocation(symbol, typeRef);
								return this.convertTypeObjectToSchema(type);
							}
						}

						// Fallback: create a reference
						return { $ref: `#/components/schemas/${typeName}` };
				}

			case ts.SyntaxKind.LiteralType:
				const literalType = typeNode as ts.LiteralTypeNode;
				if (ts.isStringLiteral(literalType.literal)) {
					return { type: 'string', enum: [literalType.literal.text] };
				}
				if (ts.isNumericLiteral(literalType.literal)) {
					return { type: 'number', enum: [parseFloat(literalType.literal.text)] };
				}
				if (
					literalType.literal.kind === ts.SyntaxKind.TrueKeyword ||
					literalType.literal.kind === ts.SyntaxKind.FalseKeyword
				) {
					return {
						type: 'boolean',
						enum: [literalType.literal.kind === ts.SyntaxKind.TrueKeyword]
					};
				}
				break;

			default:
				// For unknown types, return a generic object schema
				return { type: 'object', description: `Unknown type: ${ts.SyntaxKind[typeNode.kind]}` };
		}

		return { type: 'object' };
	}
}
