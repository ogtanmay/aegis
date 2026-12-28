shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled;

uniform vec4 outer_color : source_color = vec4(0.24, 0.62, 1.0, 1.0);
uniform vec4 core_color : source_color = vec4(0.92, 0.96, 1.0, 1.0);
uniform float intensity = 1.0;

void fragment() {
	vec2 uv = UV * 2.0 - 1.0;
	float r = length(uv);
	float a = atan(uv.y, uv.x);
	float swirl = sin(a * 6.0 - r * 14.0 + TIME * 2.8) * 0.5 + 0.5;
	float ring = exp(-pow(r - 0.72, 2.0) * 42.0);
	float veil = smoothstep(0.98, 0.08, r) * (0.35 + 0.65 * swirl);
	vec3 col = mix(outer_color.rgb, core_color.rgb, clamp(ring * 1.1 + (1.0 - r) * 0.35, 0.0, 1.0));
	float alpha = clamp((ring * 0.95 + veil * 0.55) * intensity * smoothstep(1.0, 0.86, r), 0.0, 1.0);
	ALBEDO = col * 2.2;
	ALPHA = alpha;
}
