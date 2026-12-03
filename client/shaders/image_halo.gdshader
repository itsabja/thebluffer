shader_type canvas_item;

uniform vec4 halo_color : source_color = vec4(0.3, 0.85, 0.2, 1.0);
uniform float intensity : hint_range(0.0, 1.0) = 0.0;
uniform vec2 card_size = vec2(900.0, 991.0);
uniform float padding = 72.0;
uniform float corner_radius = 28.0;
uniform float pulse_speed = 4.6;
uniform float swipe_dir = 0.0;

float sd_rounded_box(vec2 p, vec2 b, float r) {
	vec2 q = abs(p) - b + vec2(r);
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void fragment() {
	vec2 total_size = card_size + vec2(padding * 2.0);
	vec2 p = (UV - 0.5) * total_size;
	p.x -= swipe_dir * padding * 0.22 * intensity;
	float dist = sd_rounded_box(p, card_size * 0.5, corner_radius);

	float outer = exp(-max(dist, 0.0) * 0.045) * smoothstep(padding, -8.0, dist);
	float rim = exp(-abs(dist) * 0.16) * 1.05;
	float core = exp(-abs(dist) * 0.55) * 0.55;
	float pulse = 1.0 + 0.18 * sin(TIME * pulse_speed) * intensity;

	float alpha = clamp((outer * 0.85 + rim * 0.72 + core) * intensity * pulse, 0.0, 1.0);
	COLOR = vec4(halo_color.rgb, alpha * halo_color.a);
}
