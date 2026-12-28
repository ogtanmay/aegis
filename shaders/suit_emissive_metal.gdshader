shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;

uniform float metallic_amount : hint_range(0.0, 1.0) = 0.68;
uniform float roughness_amount : hint_range(0.0, 1.0) = 0.26;
uniform float emissive_gain : hint_range(0.0, 6.0) = 2.6;

void fragment() {
	vec3 c = COLOR.rgb;
	float peak = max(c.r, max(c.g, c.b));
	float glow_mask = smoothstep(1.05, 1.8, peak);
	ALBEDO = clamp(c, vec3(0.0), vec3(1.0));
	METALLIC = mix(metallic_amount, 0.0, glow_mask);
	ROUGHNESS = mix(roughness_amount, 0.08, glow_mask);
	EMISSION = c * glow_mask * emissive_gain;
}
