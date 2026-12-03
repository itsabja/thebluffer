shader_type canvas_item;

uniform vec4 aura_color : source_color = vec4(0.3, 0.85, 0.2, 1.0);
uniform float intensity : hint_range(0.0, 1.0) = 0.0;
uniform float swipe_dir = 0.0;
uniform float pulse_speed = 4.2;

void fragment() {
	float dx = min(UV.x, 1.0 - UV.x);
	float dy = min(UV.y, 1.0 - UV.y);
	float edge_dist = min(dx, dy);
	float corner_dist = length(vec2(max(0.30 - dx, 0.0), max(0.30 - dy, 0.0)));

	float inner_rim = exp(-edge_dist * 22.0) * 0.92;
	float soft_vignette = smoothstep(0.42, 0.0, edge_dist) * 0.55 + smoothstep(0.38, 0.0, corner_dist) * 0.22;

	float side = mix(UV.x, 1.0 - UV.x, step(0.0, swipe_dir));
	float wash = smoothstep(0.05, 0.92, side) * 0.34;

	float pulse = 1.0 + 0.12 * sin(TIME * pulse_speed) * intensity;
	float alpha = clamp((inner_rim + soft_vignette + wash) * intensity * pulse, 0.0, 0.88);
	COLOR = vec4(aura_color.rgb, alpha);
}
