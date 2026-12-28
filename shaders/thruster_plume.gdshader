shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled;

uniform vec4 ink : source_color = vec4(0.36, 0.92, 1.0, 1.0);
uniform float clock = 0.0;
uniform float power = 1.0;

void fragment() {
	float along = clamp(1.0 - UV.y, 0.0, 1.0);
	float rim = abs(dot(normalize(NORMAL), normalize(VIEW)));
	float cells = 0.72 + 0.28 * cos(along * 22.0 - clock * 26.0);
	float core = exp(-along * 3.1) * pow(rim, 1.25) * cells;
	float sheath = (1.0 - along) * (1.0 - along) * pow(rim, 0.55);
	vec3 col = mix(ink.rgb, vec3(1.0), clamp(core * 1.15, 0.0, 1.0));
	float alpha = clamp((core * 0.95 + sheath * 0.52) * power * smoothstep(0.0, 0.12, 1.0 - along), 0.0, 1.0);
	ALBEDO = col * 1.8;
	ALPHA = alpha;
}
