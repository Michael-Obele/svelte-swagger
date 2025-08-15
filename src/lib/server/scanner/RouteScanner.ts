import type { RouteInfo, RouteScanner as IRouteScanner } from '../types/index.js';

export class RouteScanner implements IRouteScanner {
	async scanRoutes(rootDir: string): Promise<RouteInfo[]> {
		// Implementation will be added in task 4.1
		throw new Error('Not implemented yet');
	}

	watchForChanges(callback: (routes: RouteInfo[]) => void): void {
		// Implementation will be added in task 4.3
		throw new Error('Not implemented yet');
	}

	async parseServerFile(filePath: string): Promise<RouteInfo> {
		// Implementation will be added in task 4.2
		throw new Error('Not implemented yet');
	}
}
