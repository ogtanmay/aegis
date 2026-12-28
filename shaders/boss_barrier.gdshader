shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled;

uniform vec4 ink : source_color = vec4(1.0, 0.55, 0.24, 1.0);
uniform float clock = 0.0;
uniform float flash = 0.0;

varying vec3 v_local;

void vertex() {
	v_local = VERTEX;
}

void fragment() {
	float ndv = abs(dot(normalize(NORMAL), normalize(VIEW)));
	float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.35);
	vec3 p = normalize(v_local) * 9.5;
	float lat = abs(sin(p.x + sin(p.y * 1.15 + clock * 2.2))) * abs(sin(p.z + cos(p.y * 1.15 - clock * 1.9)));
	float grid = smoothstep(0.16, 0.02, lat);
	float scan = 0.5 + 0.5 * sin(v_local.y * 7.0 - clock * 6.5);
	float energy = fresnel * (0.68 + 0.32 * scan) + grid * (0.16 + 0.28 * fresnel) + flash * 0.45;
	vec3 col = mix(ink.rgb, vec3(1.0, 0.92, 0.88), clamp(fresnel * 0.45 + grid * 0.35 + flash * 0.5, 0.0, 1.0));
	ALBEDO = col;
	ALPHA = clamp(energy * 0.78, 0.0, 0.92);
}
