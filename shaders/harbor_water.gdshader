shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

uniform vec4 deep_color : source_color = vec4(0.04, 0.14, 0.25, 1.0);
uniform vec4 shallow_color : source_color = vec4(0.11, 0.34, 0.48, 1.0);
uniform float wave_speed = 0.85;
uniform float wave_height = 0.28;

varying vec3 v_world;

void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float h = sin(w.x * 0.08 + TIME * wave_speed) * 0.5
		+ cos(w.z * 0.065 - TIME * wave_speed * 0.8) * 0.5;
	VERTEX.y += h * wave_height;
	v_world = w;
}

void fragment() {
	float nx = cos(v_world.x * 0.19 + TIME * wave_speed * 1.3) * 0.06
		+ sin(v_world.z * 0.31 - TIME * wave_speed * 1.1) * 0.04;
	float nz = sin(v_world.z * 0.21 - TIME * wave_speed * 1.05) * 0.06;
	NORMAL = normalize(NORMAL + vec3(nx, 0.0, nz));
	float fresnel = pow(1.0 - max(dot(NORMAL, VIEW), 0.0), 3.0);
	ALBEDO = mix(deep_color.rgb, shallow_color.rgb, fresnel * 0.72 + 0.14);
	METALLIC = 0.18;
	ROUGHNESS = 0.14;
	SPECULAR = 0.82;
}
