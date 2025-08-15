import * as ts from 'typescript';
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
						const name = declaration.name.getText();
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
		const name = parameter.name.getText();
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

		const typeText = typeNode.getText();
		return typeText.includes('RequestEvent') || typeText.includes('Request');
	}

	convertTypeToSchema(type: any): JSONSchema {
		// Implementation will be added in task 5
		throw new Error('Not implemented yet');
	}
}
