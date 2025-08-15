import type {
	OpenAPIGenerator as IOpenAPIGenerator,
	OpenAPISpec,
	RouteInfo,
	SwaggerConfig,
	JSONSchema,
	DocumentationInfo
} from '../types/index.js';

export class OpenAPIGenerator implements IOpenAPIGenerator {
	generateSpec(routes: RouteInfo[], config: SwaggerConfig): OpenAPISpec {
		// Implementation will be added in task 6.1
		throw new Error('Not implemented yet');
	}

	convertTypeToSchema(type: any): JSONSchema {
		// Implementation will be added in task 5
		throw new Error('Not implemented yet');
	}

	extractJSDocInfo(node: any): DocumentationInfo {
		// Implementation will be added in task 3
		throw new Error('Not implemented yet');
	}
}
