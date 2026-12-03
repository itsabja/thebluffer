extends Node

var _canvas: CanvasLayer
var _fade_rect: ColorRect
var _is_transitioning: bool = false


func _ready() -> void:
	_canvas = CanvasLayer.new()
	_canvas.layer = 128
	add_child(_canvas)

	_fade_rect = ColorRect.new()
	_fade_rect.color = GameConfig.FADE_BG_COLOR
	_fade_rect.color.a = 0.0
	_fade_rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	_fade_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_canvas.add_child(_fade_rect)


func is_transitioning() -> bool:
	return _is_transitioning


func change_scene(target_path: String, fade_out_time: float = 0.24, fade_in_time: float = 0.30) -> void:
	if _is_transitioning:
		return
	if not ResourceLoader.exists(target_path):
		push_error("SceneManager: Target scene not found: " + target_path)
		return

	_is_transitioning = true
	_fade_rect.mouse_filter = Control.MOUSE_FILTER_STOP

	var out_tween := create_tween()
	out_tween.tween_property(_fade_rect, "color:a", 1.0, fade_out_time).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	await out_tween.finished

	var err := get_tree().change_scene_to_file(target_path)
	if err != OK:
		push_error("SceneManager: Failed changing scene to " + target_path)

	await get_tree().process_frame
	await get_tree().create_timer(0.05).timeout

	var in_tween := create_tween()
	in_tween.tween_property(_fade_rect, "color:a", 0.0, fade_in_time).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	await in_tween.finished

	_fade_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_is_transitioning = false
