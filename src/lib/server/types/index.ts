// Core server-side types and interfaces

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';

export interface RouteInfo {
	path: string;
	methods: HttpMethod[];
	parameters: ParameterInfo[];
	requestSchema?: JSONSchema;
	responseSchema?: JSONSchema;
	description?: string;
	tags?: string[];
}

export interface ParameterInfo {
	name: string;
	type: 'path' | 'query' | 'header' | 'body';
	schema: JSONSchema;
	required: boolean;
	description?: string;
}

export interface SwaggerConfig {
	title?: string;
	version?: string;
	description?: string;
	baseUrl?: string;
	routePath?: string; // Default: '/api-docs'
	includePatterns?: string[];
	excludePatterns?: string[];
	enableDevMode?: boolean;
}

export interface PackageJsonConfig {
	name?: string;
	version?: string;
	description?: string;
	swagger?: Partial<SwaggerConfig>;
}

export interface ConfigValidationError {
	field: string;
	message: string;
	value?: any;
}

export interface OpenAPISpec {
	openapi: '3.0.0';
	info: InfoObject;
	paths: PathsObject;
	components?: ComponentsObject;
}

export interface InfoObject {
	title: string;
	version: string;
	description?: string;
}

export interface PathsObject {
	[path: string]: PathItemObject;
}

export interface PathItemObject {
	get?: OperationObject;
	post?: OperationObject;
	put?: OperationObject;
	delete?: OperationObject;
	patch?: OperationObject;
	head?: OperationObject;
	options?: OperationObject;
}

export interface OperationObject {
	summary?: string;
	description?: string;
	parameters?: ParameterObject[];
	requestBody?: RequestBodyObject;
	responses: ResponsesObject;
	tags?: string[];
}

export interface ParameterObject {
	name: string;
	in: 'path' | 'query' | 'header' | 'cookie';
	required?: boolean;
	schema: JSONSchema;
	description?: string;
}

export interface RequestBodyObject {
	description?: string;
	content: {
		[mediaType: string]: MediaTypeObject;
	};
	required?: boolean;
}

export interface MediaTypeObject {
	schema: JSONSchema;
}

export interface ResponsesObject {
	[statusCode: string]: ResponseObject;
}

export interface ResponseObject {
	description: string;
	content?: {
		[mediaType: string]: MediaTypeObject;
	};
	headers?: {
		[headerName: string]: HeaderObject;
	};
}

export interface HeaderObject {
	description?: string;
	schema: JSONSchema;
}

export interface ComponentsObject {
	schemas?: {
		[schemaName: string]: JSONSchema;
	};
}

export interface JSONSchema {
	type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'null';
	properties?: {
		[propertyName: string]: JSONSchema;
	};
	items?: JSONSchema;
	required?: string[];
	enum?: any[];
	format?: string;
	description?: string;
	example?: any;
	$ref?: string;
	allOf?: JSONSchema[];
	oneOf?: JSONSchema[];
	anyOf?: JSONSchema[];
}

export interface RouteScanner {
	scanRoutes(rootDir: string): Promise<RouteInfo[]>;
	watchForChanges(callback: (routes: RouteInfo[]) => void): void;
	parseServerFile(filePath: string): Promise<RouteInfo>;
	destroy(): void;
}

export interface OpenAPIGenerator {
	generateSpec(routes: RouteInfo[], config: SwaggerConfig): OpenAPISpec;
	convertTypeToSchema(type: any): JSONSchema;
	extractJSDocInfo(node: any): DocumentationInfo;
}

export interface DocumentationInfo {
	summary?: string;
	description?: string;
	tags?: string[];
	deprecated?: boolean;
}

export interface SwaggerGenerator {
	initialize(config?: SwaggerConfig): Promise<void>;
	getOpenAPISpec(): OpenAPISpec;
	refreshSpec(): Promise<void>;
}
