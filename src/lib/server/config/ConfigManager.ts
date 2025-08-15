import type { SwaggerConfig, PackageJsonConfig, ConfigValidationError } from '../types/index.js';
import { readFileSync } from 'fs';
import { join } from 'path';

export class ConfigManager {
	private static readonly DEFAULT_CONFIG: Required<SwaggerConfig> = {
		title: 'API Documentation',
		version: '1.0.0',
		description: 'Generated API documentation',
		baseUrl: '',
		routePath: '/api-docs',
		includePatterns: ['**/+page.server.ts', '**/+server.ts'],
		excludePatterns: [],
		enableDevMode: true
	};

	/**
	 * Loads configuration from package.json if available
	 */
	static loadPackageJsonConfig(projectRoot: string = process.cwd()): Partial<SwaggerConfig> {
		try {
			const packageJsonPath = join(projectRoot, 'package.json');
			const packageJsonContent = readFileSync(packageJsonPath, 'utf-8');
			const packageJson: PackageJsonConfig = JSON.parse(packageJsonContent);

			const config: Partial<SwaggerConfig> = {};

			// Use package.json fields as fallbacks
			if (packageJson.name && !config.title) {
				config.title = this.formatTitle(packageJson.name);
			}
			if (packageJson.version) {
				config.version = packageJson.version;
			}
			if (packageJson.description) {
				config.description = packageJson.description;
			}

			// Merge with explicit swagger config if present
			if (packageJson.swagger) {
				Object.assign(config, packageJson.swagger);
			}

			return config;
		} catch (error) {
			// If package.json doesn't exist or is invalid, return empty config
			return {};
		}
	}

	/**
	 * Validates configuration and returns validation errors
	 */
	static validateConfig(config: Partial<SwaggerConfig>): ConfigValidationError[] {
		const errors: ConfigValidationError[] = [];

		// Validate title
		if (config.title !== undefined) {
			if (typeof config.title !== 'string') {
				errors.push({
					field: 'title',
					message: 'Title must be a string',
					value: config.title
				});
			} else if (config.title.trim().length === 0) {
				errors.push({
					field: 'title',
					message: 'Title cannot be empty',
					value: config.title
				});
			}
		}

		// Validate version
		if (config.version !== undefined) {
			if (typeof config.version !== 'string') {
				errors.push({
					field: 'version',
					message: 'Version must be a string',
					value: config.version
				});
			} else if (!this.isValidVersion(config.version)) {
				errors.push({
					field: 'version',
					message: 'Version must follow semantic versioning (e.g., 1.0.0)',
					value: config.version
				});
			}
		}

		// Validate description
		if (config.description !== undefined && typeof config.description !== 'string') {
			errors.push({
				field: 'description',
				message: 'Description must be a string',
				value: config.description
			});
		}

		// Validate baseUrl
		if (config.baseUrl !== undefined) {
			if (typeof config.baseUrl !== 'string') {
				errors.push({
					field: 'baseUrl',
					message: 'Base URL must be a string',
					value: config.baseUrl
				});
			} else if (config.baseUrl && !this.isValidUrl(config.baseUrl)) {
				errors.push({
					field: 'baseUrl',
					message: 'Base URL must be a valid URL or empty string',
					value: config.baseUrl
				});
			}
		}

		// Validate routePath
		if (config.routePath !== undefined) {
			if (typeof config.routePath !== 'string') {
				errors.push({
					field: 'routePath',
					message: 'Route path must be a string',
					value: config.routePath
				});
			} else if (!config.routePath.startsWith('/')) {
				errors.push({
					field: 'routePath',
					message: 'Route path must start with "/"',
					value: config.routePath
				});
			}
		}

		// Validate includePatterns
		if (config.includePatterns !== undefined) {
			if (!Array.isArray(config.includePatterns)) {
				errors.push({
					field: 'includePatterns',
					message: 'Include patterns must be an array',
					value: config.includePatterns
				});
			} else {
				config.includePatterns.forEach((pattern, index) => {
					if (typeof pattern !== 'string') {
						errors.push({
							field: `includePatterns[${index}]`,
							message: 'Include pattern must be a string',
							value: pattern
						});
					}
				});
			}
		}

		// Validate excludePatterns
		if (config.excludePatterns !== undefined) {
			if (!Array.isArray(config.excludePatterns)) {
				errors.push({
					field: 'excludePatterns',
					message: 'Exclude patterns must be an array',
					value: config.excludePatterns
				});
			} else {
				config.excludePatterns.forEach((pattern, index) => {
					if (typeof pattern !== 'string') {
						errors.push({
							field: `excludePatterns[${index}]`,
							message: 'Exclude pattern must be a string',
							value: pattern
						});
					}
				});
			}
		}

		// Validate enableDevMode
		if (config.enableDevMode !== undefined && typeof config.enableDevMode !== 'boolean') {
			errors.push({
				field: 'enableDevMode',
				message: 'Enable dev mode must be a boolean',
				value: config.enableDevMode
			});
		}

		return errors;
	}

	/**
	 * Merges user config with package.json config and defaults
	 */
	static mergeConfigs(
		userConfig: Partial<SwaggerConfig> = {},
		projectRoot?: string
	): Required<SwaggerConfig> {
		const packageJsonConfig = this.loadPackageJsonConfig(projectRoot);

		// Merge in order: defaults < package.json < user config
		const mergedConfig = {
			...this.DEFAULT_CONFIG,
			...packageJsonConfig,
			...userConfig
		};

		// Validate the merged configuration
		const validationErrors = this.validateConfig(mergedConfig);
		if (validationErrors.length > 0) {
			const errorMessages = validationErrors.map((err) => `${err.field}: ${err.message}`);
			throw new Error(`Configuration validation failed:\n${errorMessages.join('\n')}`);
		}

		return mergedConfig;
	}

	/**
	 * Gets the default configuration
	 */
	static getDefaultConfig(): Required<SwaggerConfig> {
		return { ...this.DEFAULT_CONFIG };
	}

	/**
	 * Formats a package name into a readable title
	 */
	private static formatTitle(packageName: string): string {
		return packageName
			.replace(/^@[^/]+\//, '') // Remove scope prefix
			.replace(/[-_]/g, ' ') // Replace hyphens and underscores with spaces
			.replace(/\b\w/g, (l) => l.toUpperCase()) // Capitalize first letter of each word
			.concat(' API');
	}

	/**
	 * Validates if a string is a valid semantic version
	 */
	private static isValidVersion(version: string): boolean {
		const semverRegex =
			/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
		return semverRegex.test(version);
	}

	/**
	 * Validates if a string is a valid URL
	 */
	private static isValidUrl(url: string): boolean {
		try {
			const parsedUrl = new URL(url);
			// Only allow http and https protocols for API base URLs
			return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
		} catch {
			return false;
		}
	}
}
