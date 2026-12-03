shader_type canvas_item;

const vec4 BASE_COLOR = vec4(0x67, 0x52, 0x2B, 0xFF) / 255.0;

uniform float percent : hint_range(0.0, 1.0) = 0.0;
uniform vec4 overlay_color : source_color = vec4(0.0, 0.0, 0.0, 0.0);

void fragment() {
    vec4 tex = texture(TEXTURE, UV);

    vec4 base = vec4(BASE_COLOR.rgb, tex.a * BASE_COLOR.a);

    float from_bottom = 1.0 - UV.y;

    if (from_bottom <= percent) {
        COLOR = vec4(overlay_color.rgb, base.a * overlay_color.a);
    } else {
        COLOR = base;
    }
}