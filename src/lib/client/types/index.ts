// Client-side types and interfaces

import type { OpenAPISpec, SwaggerConfig } from '../../server/types/index.js';

export interface SwaggerUIProps {
	spec: OpenAPISpec;
	config: SwaggerConfig;
}

export { type OpenAPISpec, type SwaggerConfig } from '../../server/types/index.js';
