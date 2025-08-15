// Main library exports - this is the default export for the package
// For specific server/client functionality, use the dedicated exports

// Re-export common types that might be needed by both server and client
export type {
	SwaggerConfig,
	OpenAPISpec,
	RouteInfo,
	ParameterInfo,
	HttpMethod
} from './server/types/index.js';

// Note: Server and client functionality should be imported via separate entry points:
// - Server: import { ... } from 'svelte-swagger/server'
// - Client: import { SwaggerUI } from 'svelte-swagger/client'
