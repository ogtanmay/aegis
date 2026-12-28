shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled;

uniform float progress : hint_range(0.0, 1.0) = 0.0;
uniform vec4 ink : source_color = vec4(0.14, 0.66, 1.0, 1.0);

varying vec2 v_p;

float hash1(float f) {
	return fract(sin(f * 84.93) * 1567.75);
}

float band(float r, float w) {
	return exp(-abs(r) / max(w, 0.0001));
}

void vertex() {
	v_p = VERTEX.xy;
}

void fragment() {
	float a = atan(v_p.y, v_p.x);
	float r = length(v_p);
	float u = progress;
	float phase = 5.0 * a - 3.1 * u;
	float eddy = 0.48 * sin(phase) + 0.29 * sin(11.0 * a + 7.0 * u) + 0.17 * sin(23.0 * a - 13.0 * u) + 0.06 * sin(47.0 * a + u);
	float edge = r - 0.68 + (0.034 + 0.078 * u) * eddy;
	float breakup = smoothstep(-0.4, 0.61, eddy + 0.29 * cos(3.0 * a + 2.6 * u));
	float mist = band(edge, 0.10 + 0.09 * u) * (0.16 + 0.48 * breakup);
	float spray = band(edge + 0.05, 0.027 + 0.01 * u) * breakup * 0.29;
	float sector = (a / 6.2831853 + 0.5) * 64.0;
	float i = floor(sector);
	float fleck = band((fract(sector) - 0.5) * r, 0.042 + 0.015 * hash1(i + 43.5))
		* band(r - (0.3 + 0.38 * hash1(i)) * (0.71 + 0.86 * u), 0.062)
		* step(0.66, hash1(i + 9.0));
	float alpha = (mist + spray + 0.55 * fleck) * smoothstep(0.18, 0.45, r) * (1.0 - smoothstep(0.78, 0.97, r)) * (1.0 - smoothstep(0.10, 1.0, u)) * 0.48;
	ALBEDO = mix(ink.rgb, vec3(0.84, 0.94, 1.0), 0.62) * alpha * 2.0;
	ALPHA = alpha;
}
