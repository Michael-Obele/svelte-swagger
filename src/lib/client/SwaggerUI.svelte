<script lang="ts">
	import type { SwaggerUIProps } from './types/index.js';

	interface Props extends SwaggerUIProps {}

	let { spec, config }: Props = $props();
</script>

<div class="swagger-ui-container">
	<h1>{config.title || 'API Documentation'}</h1>
	<p>{config.description || 'Generated API documentation'}</p>
	<!-- Swagger UI implementation will be added in later tasks -->
	<div class="placeholder">
		<p>Swagger UI will be rendered here</p>
		<pre>{JSON.stringify(spec, null, 2)}</pre>
	</div>
</div>

<style>
	.swagger-ui-container {
		padding: 1rem;
		font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
	}

	.placeholder {
		border: 2px dashed #ccc;
		padding: 1rem;
		margin-top: 1rem;
		border-radius: 4px;
	}

	pre {
		background: #f5f5f5;
		padding: 1rem;
		border-radius: 4px;
		overflow: auto;
		max-height: 400px;
	}
</style>
