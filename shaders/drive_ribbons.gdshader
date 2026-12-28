shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled;

uniform vec4 shape = vec4(3.0, 0.0, 0.2, 0.11);
uniform vec4 tint : source_color = vec4(0.48, 0.89, 1.0, 1.0);
uniform float clock = 0.0;
uniform float rate = 11.0;

varying vec3 v_data;

void vertex() {
	float side = VERTEX.x;
	float x = VERTEX.y;
	float lane = VERTEX.z;
	float count = max(1.0, shape.x);
	float pulse = clock * rate;
	float angle = (lane + x * 0.82) * 6.2831853 / count + pulse * 0.41;
	float q = 0.5 + 0.5 * sin(pulse * 0.9 + lane * 2.0);
	float taper = sin(x * 3.1415926);
	float drum = sin(angle * (2.0 + floor(count * 0.6)) - pulse);
	float radius = 0.108 * (0.74 + 0.28 * q + 0.22 * shape.z * drum) + side * (0.012 + 0.033 * shape.w) * (0.53 + 0.47 * taper);
	vec3 p = vec3(radius * cos(angle), radius * sin(angle), -0.038 - q * 0.037 - 0.017 * x * shape.y);
	if (lane >= count) {
		p = vec3(0.0);
	}
	VERTEX = p;
	v_data = vec3(side, 0.98 + 0.91 * q, 0.22 + 0.78 * taper);
}

void fragment() {
	float fade = max(0.0, 1.0 - v_data.x * v_data.x) * max(v_data.y, 0.0) * clamp(v_data.z, 0.0, 1.0);
	ALBEDO = mix(tint.rgb, vec3(1.0), 0.14 * clamp(v_data.z, 0.0, 1.0)) * fade;
	ALPHA = fade;
}
