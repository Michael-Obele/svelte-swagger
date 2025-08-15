import type {
	SwaggerGenerator as ISwaggerGenerator,
	SwaggerConfig,
	OpenAPISpec
} from './types/index.js';
import { RouteScanner } from './scanner/RouteScanner.js';
import { OpenAPIGenerator } from './generator/OpenAPIGenerator.js';
import { ConfigManager } from './config/ConfigManager.js';

export class SwaggerGenerator implements ISwaggerGenerator {
	private routeScanner: RouteScanner;
	private openAPIGenerator: OpenAPIGenerator;
	private config: Required<SwaggerConfig>;
	private currentSpec?: OpenAPISpec;

	constructor(config: Partial<SwaggerConfig> = {}, projectRoot?: string) {
		this.config = ConfigManager.mergeConfigs(config, projectRoot);
		this.routeScanner = new RouteScanner();
		this.openAPIGenerator = new OpenAPIGenerator();
	}

	async initialize(config?: Partial<SwaggerConfig>): Promise<void> {
		if (config) {
			this.config = ConfigManager.mergeConfigs(config);
		}
		// Implementation will be completed in task 8.1
		throw new Error('Not implemented yet');
	}

	getOpenAPISpec(): OpenAPISpec {
		if (!this.currentSpec) {
			throw new Error('Specification not generated yet. Call initialize() first.');
		}
		return this.currentSpec;
	}

	async refreshSpec(): Promise<void> {
		// Implementation will be completed in task 8.1
		throw new Error('Not implemented yet');
	}
}
