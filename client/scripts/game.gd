extends MarginContainer

enum SwipeMode { NONE, TWO_BUTTON, SINGLE_BUTTON }

signal swipe_started(direction: String)
signal swipe_progress(direction: String, progress: float)
signal swiped(direction: String)
signal swipe_exit_finished(direction: String)
signal swipe_cancelled()
signal button_hovered(direction: String)
signal button_unhovered()

@export var left_button: PanelContainer
@export var right_button: PanelContainer
@export var single_button: PanelContainer
@export var max_drag_distance: float = 290.0
@export_range(0.5, 0.98, 0.01) var trigger_threshold: float = 0.78
@export var max_tilt_degrees: float = 7.0
@export var preview_auto_reset: bool = false
@export var preview_reset_delay: float = 0.55

@export_group("Idle Swipe Hint")
@export var idle_hint_enabled: bool = true
@export var initial_hint_delay: float = 1.0
@export var idle_hint_interval: float = 5.0
@export var hint_offset_distance: float = 50.0

var swipe_mode: SwipeMode = SwipeMode.TWO_BUTTON

@onready var card_stage: Control = $CardStage
@onready var card_panel: PanelContainer = $CardStage/PanelContainer
@onready var aura_tint: ColorRect = %AuraTint

var _card_style: StyleBoxFlat
var _card_base_border_color: Color = Color(0.3725, 0.2863, 0.1451, 1.0)

var _buttons_hbox: HBoxContainer
var _base_separation: int = 8

var _left_style: StyleBoxFlat
var _right_style: StyleBoxFlat
var _left_base_style: Dictionary = {}
var _right_base_style: Dictionary = {}
var _left_margin: MarginContainer
var _right_margin: MarginContainer
var _left_base_margins: Vector4i
var _right_base_margins: Vector4i
var _left_label: Label
var _right_label: Label

var _left_accent_color: Color = Color(0.92, 0.12, 0.24, 1.0)
var _right_accent_color: Color = Color(0.35, 0.88, 0.15, 1.0)
var _single_accent_color: Color = Color(0.84, 0.69, 0.28, 1.0)

var _is_dragging: bool = false
var _is_animating: bool = false
var _drag_start_x: float = 0.0
var _current_dx: float = 0.0
var _current_dir: int = 0
var _emitted_single_start: bool = false
var _active_tween: Tween
var _left_pressing: bool = false
var _right_pressing: bool = false

var _idle_timer: Timer
var _hint_tween: Tween
var _is_playing_hint: bool = false
var _has_played_initial_hint: bool = false


func _ready() -> void:
	_setup_card_visuals()
	_setup_buttons()
	_setup_idle_hint()
	card_stage.resized.connect(_sync_card_layout)
	call_deferred("_sync_card_layout")
	_reset_visuals_immediate()
	_schedule_idle_hint(initial_hint_delay)


func is_busy() -> bool:
	return _is_dragging or _is_animating


func set_swipe_mode(mode: SwipeMode) -> void:
	var prev_mode: SwipeMode = swipe_mode
	swipe_mode = mode
	if swipe_mode == SwipeMode.NONE:
		_stop_hint(true)
		_stop_idle_timer()
	elif prev_mode == SwipeMode.NONE:
		_schedule_idle_hint(initial_hint_delay if not _has_played_initial_hint else idle_hint_interval)


func configure_single_button_visual(color_name: String) -> void:
	var c: String = color_name.to_lower().strip_edges()
	match c:
		"green":
			_single_accent_color = _make_vibrant_color(Color(0.27136284, 0.42451987, 0.0, 1.0))
		"red":
			_single_accent_color = _make_vibrant_color(Color(0.50341094, 0.014572115, 0.10430328, 1.0))
		_:
			_single_accent_color = Color(0.88, 0.72, 0.30, 1.0)


func _setup_idle_hint() -> void:
	_idle_timer = Timer.new()
	_idle_timer.one_shot = true
	_idle_timer.timeout.connect(_on_idle_timer_timeout)
	add_child(_idle_timer)


func _schedule_idle_hint(delay: float) -> void:
	if not idle_hint_enabled or not _idle_timer or not is_inside_tree():
		return
	if swipe_mode == SwipeMode.NONE:
		return
	_idle_timer.start(maxf(0.05, delay))


func _stop_idle_timer() -> void:
	if _idle_timer:
		_idle_timer.stop()


func _on_idle_timer_timeout() -> void:
	if not idle_hint_enabled or not is_inside_tree():
		return
	if swipe_mode == SwipeMode.NONE:
		return
	if _is_dragging or _is_animating or _left_pressing or _right_pressing:
		_schedule_idle_hint(idle_hint_interval)
		return
	if not is_visible_in_tree() or not card_panel or not card_panel.visible or card_panel.modulate.a < 0.95:
		return
	_play_idle_hint_animation()


func _play_idle_hint_animation() -> void:
	_stop_hint(false)
	_sync_card_layout()
	_has_played_initial_hint = true
	_is_playing_hint = true

	var offset: float = minf(hint_offset_distance, max_drag_distance * 0.35)
	_hint_tween = create_tween()
	_hint_tween.tween_method(_apply_hint_offset, 0.0, -offset, 0.38).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	_hint_tween.tween_method(_apply_hint_offset, -offset, offset, 0.68).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	_hint_tween.tween_method(_apply_hint_offset, offset, 0.0, 0.38).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	_hint_tween.finished.connect(_on_hint_finished)


func _apply_hint_offset(dx: float) -> void:
	_current_dx = dx
	if not card_panel:
		return
	var norm_dx: float = clampf(dx / max_drag_distance, -1.0, 1.0)
	card_panel.position = Vector2(dx, absf(norm_dx) * 6.0)
	card_panel.rotation = norm_dx * deg_to_rad(max_tilt_degrees)
	if _card_style:
		var p: float = clampf(absf(dx) / max_drag_distance, 0.0, 1.0)
		var accent: Color = _single_accent_color if swipe_mode == SwipeMode.SINGLE_BUTTON else (_right_accent_color if dx >= 0.0 else _left_accent_color)
		_card_style.border_color = _card_base_border_color.lerp(accent, p * 0.65)


func _on_hint_finished() -> void:
	_is_playing_hint = false
	_hint_tween = null
	_apply_hint_offset(0.0)
	_schedule_idle_hint(idle_hint_interval)


func _stop_hint(reset_visuals: bool = true) -> void:
	var was_playing: bool = _is_playing_hint
	_is_playing_hint = false
	if _hint_tween and _hint_tween.is_valid():
		_hint_tween.kill()
	_hint_tween = null
	if reset_visuals and was_playing:
		_apply_hint_offset(0.0)


func _setup_card_visuals() -> void:
	var orig_card: StyleBox = card_panel.get_theme_stylebox("panel")
	if orig_card is StyleBoxFlat:
		_card_style = orig_card.duplicate()
		_card_base_border_color = _card_style.border_color
		card_panel.add_theme_stylebox_override("panel", _card_style)


func _setup_buttons() -> void:
	if left_button and left_button.get_parent() is HBoxContainer:
		_buttons_hbox = left_button.get_parent() as HBoxContainer
		_base_separation = _buttons_hbox.get_theme_constant("separation")

	if left_button:
		left_button.clip_contents = true
		left_button.mouse_filter = Control.MOUSE_FILTER_STOP
		var orig_left: StyleBox = left_button.get_theme_stylebox("panel")
		if orig_left is StyleBoxFlat:
			_left_style = orig_left.duplicate()
			_left_base_style = _capture_style(_left_style)
			left_button.add_theme_stylebox_override("panel", _left_style)
			_left_accent_color = _make_vibrant_color(_left_style.bg_color)
		_left_margin = _find_margin_child(left_button)
		if _left_margin:
			_left_base_margins = _capture_margins(_left_margin)
		_left_label = _find_label_descendant(left_button)
		if _left_label:
			_left_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_left_label.clip_text = false

		left_button.gui_input.connect(_on_two_btn_gui_input.bind("left"))
		left_button.mouse_entered.connect(_on_two_btn_mouse_entered.bind("left"))
		left_button.mouse_exited.connect(_on_two_btn_mouse_exited)

	if right_button:
		right_button.clip_contents = true
		right_button.mouse_filter = Control.MOUSE_FILTER_STOP
		var orig_right: StyleBox = right_button.get_theme_stylebox("panel")
		if orig_right is StyleBoxFlat:
			_right_style = orig_right.duplicate()
			_right_base_style = _capture_style(_right_style)
			right_button.add_theme_stylebox_override("panel", _right_style)
			_right_accent_color = _make_vibrant_color(_right_style.bg_color)
		_right_margin = _find_margin_child(right_button)
		if _right_margin:
			_right_base_margins = _capture_margins(_right_margin)
		_right_label = _find_label_descendant(right_button)
		if _right_label:
			_right_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_right_label.clip_text = false

		right_button.gui_input.connect(_on_two_btn_gui_input.bind("right"))
		right_button.mouse_entered.connect(_on_two_btn_mouse_entered.bind("right"))
		right_button.mouse_exited.connect(_on_two_btn_mouse_exited)


func configure_two_buttons(left_text: String, left_color_name: String, right_text: String, right_color_name: String) -> void:
	if _left_label:
		_left_label.text = left_text
		_left_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_left_label.clip_text = false
	if _right_label:
		_right_label.text = right_text
		_right_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_right_label.clip_text = false

	if _left_style:
		_apply_named_color_to_style(_left_style, left_color_name, true)
		_left_base_style = _capture_style(_left_style)
		_left_accent_color = _make_vibrant_color(_left_style.bg_color)

	if _right_style:
		_apply_named_color_to_style(_right_style, right_color_name, false)
		_right_base_style = _capture_style(_right_style)
		_right_accent_color = _make_vibrant_color(_right_style.bg_color)

	_reset_visuals_immediate()


func _apply_named_color_to_style(style: StyleBoxFlat, color_name: String, is_left: bool) -> void:
	var c: String = color_name.to_lower().strip_edges()
	match c:
		"green":
			style.bg_color = Color(0.27136284, 0.42451987, 0.0, 1.0)
			style.border_color = Color(0.17398193, 0.28154293, 0.0, 1.0)
		"brown":
			style.bg_color = Color(0.2627451, 0.19215687, 0.09803922, 1.0)
			style.border_color = Color(0.4117647, 0.3254902, 0.17254902, 1.0)
		_:
			style.bg_color = Color(0.50341094, 0.014572115, 0.10430328, 1.0)
			style.border_color = Color(0.30996448, 0.0057169767, 0.05043926, 1.0)

	style.border_width_left = 10
	style.border_width_top = 10
	style.border_width_right = 10
	style.border_width_bottom = 10
	if is_left:
		style.corner_radius_top_left = 20
		style.corner_radius_bottom_left = 20
		style.corner_radius_top_right = 0
		style.corner_radius_bottom_right = 0
	else:
		style.corner_radius_top_left = 0
		style.corner_radius_bottom_left = 0
		style.corner_radius_top_right = 20
		style.corner_radius_bottom_right = 20


func _on_two_btn_mouse_entered(side: String) -> void:
	if swipe_mode != SwipeMode.TWO_BUTTON or _is_animating or _is_dragging:
		return
	_stop_hint(true)
	if _has_played_initial_hint:
		_schedule_idle_hint(idle_hint_interval)
	button_hovered.emit(side)


func _on_two_btn_mouse_exited() -> void:
	if swipe_mode != SwipeMode.TWO_BUTTON or _is_animating or _is_dragging:
		return
	button_unhovered.emit()


func _on_two_btn_gui_input(event: InputEvent, side: String) -> void:
	if swipe_mode != SwipeMode.TWO_BUTTON or _is_animating or _is_dragging:
		return

	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_has_played_initial_hint = true
			_stop_hint(true)
			_stop_idle_timer()
			if side == "left":
				_left_pressing = true
			else:
				_right_pressing = true
			button_hovered.emit(side)
			accept_event()
		else:
			var was_pressing: bool = _left_pressing if side == "left" else _right_pressing
			_left_pressing = false
			_right_pressing = false
			if was_pressing:
				var target_btn: PanelContainer = left_button if side == "left" else right_button
				var local_rect: Rect2 = Rect2(Vector2.ZERO, target_btn.size)
				if local_rect.has_point(event.position):
					trigger_button_choice(side)
				else:
					button_unhovered.emit()
					_schedule_idle_hint(idle_hint_interval)
				accept_event()
	elif event is InputEventScreenTouch and event.index == 0:
		if event.pressed:
			_has_played_initial_hint = true
			_stop_hint(true)
			_stop_idle_timer()
			if side == "left":
				_left_pressing = true
			else:
				_right_pressing = true
			button_hovered.emit(side)
			accept_event()
		else:
			var was_pressing: bool = _left_pressing if side == "left" else _right_pressing
			_left_pressing = false
			_right_pressing = false
			if was_pressing:
				var target_btn: PanelContainer = left_button if side == "left" else right_button
				var local_rect: Rect2 = Rect2(Vector2.ZERO, target_btn.size)
				if local_rect.has_point(event.position):
					trigger_button_choice(side)
				else:
					button_unhovered.emit()
					_schedule_idle_hint(idle_hint_interval)
				accept_event()


func trigger_button_choice(side: String) -> void:
	if swipe_mode != SwipeMode.TWO_BUTTON or _is_animating or _is_dragging:
		return

	_has_played_initial_hint = true
	_stop_hint(true)
	_stop_idle_timer()

	_is_animating = true
	_sync_card_layout()
	var dir: int = -1 if side == "left" else 1
	_current_dir = dir
	AudioManager.play_swipe_sfx()
	swipe_started.emit(side)

	_kill_tween()
	_active_tween = create_tween()
	_active_tween.tween_method(
		func(p: float) -> void:
			_current_dx = float(dir) * max_drag_distance * p
			_apply_visual_state(_current_dx, dir, p)
			swipe_progress.emit(side, p),
		0.0,
		trigger_threshold,
		0.22
	).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)

	await _active_tween.finished
	if not is_inside_tree():
		return

	await _commit_swipe(dir, trigger_threshold)


func _make_vibrant_color(base: Color) -> Color:
	var c: Color = base.lightened(0.24)
	c.s = clampf(c.s * 1.15, 0.0, 1.0)
	c.v = clampf(maxf(c.v, 0.85), 0.0, 1.0)
	c.a = 1.0
	return c


func _find_margin_child(btn: Control) -> MarginContainer:
	for child in btn.get_children():
		if child is MarginContainer:
			return child
	return null


func _find_label_descendant(node: Node) -> Label:
	for child in node.get_children():
		if child is Label:
			return child
		var found: Label = _find_label_descendant(child)
		if found:
			return found
	return null


func _capture_style(s: StyleBoxFlat) -> Dictionary:
	return {
		"border_left": s.border_width_left,
		"border_top": s.border_width_top,
		"border_right": s.border_width_right,
		"border_bottom": s.border_width_bottom,
		"corner_tl": s.corner_radius_top_left,
		"corner_tr": s.corner_radius_top_right,
		"corner_br": s.corner_radius_bottom_right,
		"corner_bl": s.corner_radius_bottom_left,
	}


func _capture_margins(m: MarginContainer) -> Vector4i:
	return Vector4i(
		m.get_theme_constant("margin_left"),
		m.get_theme_constant("margin_top"),
		m.get_theme_constant("margin_right"),
		m.get_theme_constant("margin_bottom")
	)


func _sync_card_layout() -> void:
	if not card_stage or not card_panel:
		return
	var stage_size: Vector2 = card_stage.size
	if stage_size.x <= 0.0 or stage_size.y <= 0.0:
		return
	card_panel.size = stage_size
	card_panel.pivot_offset = stage_size * 0.5


func _gui_input(event: InputEvent) -> void:
	if swipe_mode == SwipeMode.NONE or _is_animating:
		return

	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_begin_drag(event.position.x)
			accept_event()
		elif _is_dragging:
			_end_drag()
			accept_event()
	elif event is InputEventScreenTouch:
		if event.pressed and event.index == 0:
			_begin_drag(event.position.x)
			accept_event()
		elif not event.pressed and event.index == 0 and _is_dragging:
			_end_drag()
			accept_event()
	elif event is InputEventMouseMotion and _is_dragging:
		_update_drag(event.position.x)
		accept_event()
	elif event is InputEventScreenDrag and event.index == 0 and _is_dragging:
		_update_drag(event.position.x)
		accept_event()


func _input(event: InputEvent) -> void:
	if not _is_dragging:
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		_end_drag()
	elif event is InputEventScreenTouch and not event.pressed and event.index == 0:
		_end_drag()


func _begin_drag(local_x: float) -> void:
	if _is_dragging:
		return
	_has_played_initial_hint = true
	_stop_hint(false)
	_stop_idle_timer()
	_kill_tween()
	_sync_card_layout()
	_is_dragging = true
	_drag_start_x = local_x - _current_dx
	_current_dir = 0
	_emitted_single_start = false


func _update_drag(local_x: float) -> void:
	var raw_dx: float = local_x - _drag_start_x
	if absf(raw_dx) > max_drag_distance:
		var excess: float = absf(raw_dx) - max_drag_distance
		_current_dx = signf(raw_dx) * (max_drag_distance + excess * 0.25)
	else:
		_current_dx = raw_dx

	var dir: int = 0
	if _current_dx > 4.0:
		dir = 1
	elif _current_dx < -4.0:
		dir = -1

	var progress: float = clampf(absf(_current_dx) / max_drag_distance, 0.0, 1.0)

	if swipe_mode == SwipeMode.SINGLE_BUTTON:
		if dir != 0:
			_current_dir = dir
			if not _emitted_single_start:
				_emitted_single_start = true
				swipe_started.emit("single")
		_apply_visual_state(_current_dx, _current_dir, progress)
		if dir != 0:
			swipe_progress.emit("single", progress)
	else:
		if dir != 0 and dir != _current_dir:
			_current_dir = dir
			swipe_started.emit("right" if dir > 0 else "left")
		_apply_visual_state(_current_dx, dir, progress)
		if dir != 0:
			swipe_progress.emit("right" if dir > 0 else "left", progress)


func _end_drag() -> void:
	if not _is_dragging:
		return
	_is_dragging = false
	var progress: float = clampf(absf(_current_dx) / max_drag_distance, 0.0, 1.0)
	if progress >= trigger_threshold and _current_dir != 0:
		AudioManager.play_swipe_sfx()
		_commit_swipe(_current_dir, progress)
	else:
		_cancel_swipe()


func _apply_visual_state(dx: float, dir: int, progress: float) -> void:
	var norm_dx: float = clampf(dx / max_drag_distance, -1.2, 1.2)
	card_panel.position = Vector2(dx, absf(norm_dx) * 8.0)
	card_panel.rotation = norm_dx * deg_to_rad(max_tilt_degrees)
	card_panel.scale = Vector2.ONE * lerpf(1.0, 1.02, progress)

	if swipe_mode == SwipeMode.SINGLE_BUTTON:
		if _card_style:
			_card_style.border_color = _card_base_border_color.lerp(_single_accent_color, ease(progress, 0.72))
		if aura_tint:
			aura_tint.color = Color(_single_accent_color.r, _single_accent_color.g, _single_accent_color.b, ease(progress, 0.85) * 0.16)
		_apply_single_button_progress(progress)
		return

	var accent: Color = _right_accent_color if dir >= 0 else _left_accent_color
	if _card_style:
		_card_style.border_color = _card_base_border_color.lerp(accent, ease(progress, 0.72))
	if aura_tint:
		aura_tint.color = Color(accent.r, accent.g, accent.b, ease(progress, 0.85) * 0.16)

	_apply_button_progress(dir, progress)


func _apply_single_button_progress(progress: float) -> void:
	if not single_button:
		return
	single_button.pivot_offset = single_button.size * 0.5
	single_button.modulate = Color(1.0 + 0.14 * progress, 1.0 + 0.14 * progress, 1.0 + 0.14 * progress, 1.0)
	single_button.scale = Vector2.ONE * lerpf(1.0, 1.03, progress)


func _apply_button_progress(dir: int, progress: float) -> void:
	if not left_button or not right_button:
		return

	if dir == 0 or progress <= 0.001:
		_reset_buttons_immediate()
		return

	var active_btn: PanelContainer = right_button if dir > 0 else left_button
	var inactive_btn: PanelContainer = left_button if dir > 0 else right_button
	var active_style: StyleBoxFlat = _right_style if dir > 0 else _left_style
	var inactive_style: StyleBoxFlat = _left_style if dir > 0 else _right_style
	var active_base: Dictionary = _right_base_style if dir > 0 else _left_base_style
	var inactive_base: Dictionary = _left_base_style if dir > 0 else _right_base_style
	var active_margin: MarginContainer = _right_margin if dir > 0 else _left_margin
	var inactive_margin: MarginContainer = _left_margin if dir > 0 else _right_margin
	var active_base_m: Vector4i = _right_base_margins if dir > 0 else _left_base_margins
	var inactive_base_m: Vector4i = _left_base_margins if dir > 0 else _right_base_margins
	var active_label: Label = _right_label if dir > 0 else _left_label
	var inactive_label: Label = _left_label if dir > 0 else _right_label

	var width_t: float = clampf(progress / 0.80, 0.0, 1.0)
	var width_fraction: float = lerpf(0.5, 1.0, ease(width_t, 0.85))
	var remaining: float = 1.0 - width_fraction

	active_btn.visible = true
	active_btn.modulate = Color(1.0 + 0.14 * progress, 1.0 + 0.14 * progress, 1.0 + 0.14 * progress, 1.0)
	active_btn.size_flags_stretch_ratio = width_fraction

	if active_label:
		active_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		active_label.clip_text = false
		active_label.visible = true
		active_label.modulate.a = 1.0
	if active_margin:
		_set_margins(active_margin, active_base_m, 1.0)
	if active_style and not active_base.is_empty():
		var round_t: float = smoothstep(0.50, 0.98, progress)
		_lerp_active_style_to_full(active_style, active_base, round_t)

	if inactive_label:
		inactive_label.clip_text = true
		inactive_label.autowrap_mode = TextServer.AUTOWRAP_OFF
		var label_alpha: float = 1.0 - smoothstep(0.0, 0.14, progress)
		inactive_label.modulate.a = label_alpha
		inactive_label.visible = label_alpha > 0.02

	if _buttons_hbox:
		var sep: int = int(roundf(lerpf(float(_base_separation), 0.0, smoothstep(0.65, 0.80, progress))))
		_buttons_hbox.add_theme_constant_override("separation", sep)

	if progress >= 0.80:
		inactive_btn.visible = false
	else:
		inactive_btn.visible = true
		inactive_btn.size_flags_stretch_ratio = maxf(0.0001, remaining)
		var fade_alpha: float = 1.0 - smoothstep(0.38, 0.68, progress)
		inactive_btn.modulate = Color(1.0, 1.0, 1.0, fade_alpha)

		var squeeze: float = clampf(remaining / 0.12, 0.0, 1.0)
		if inactive_margin:
			_set_margins(inactive_margin, inactive_base_m, squeeze)
		if inactive_style and not inactive_base.is_empty():
			_scale_style_horizontal(inactive_style, inactive_base, squeeze)


func _lerp_active_style_to_full(style: StyleBoxFlat, base: Dictionary, t: float) -> void:
	style.corner_radius_top_left = int(roundf(lerpf(float(base["corner_tl"]), 20.0, t)))
	style.corner_radius_top_right = int(roundf(lerpf(float(base["corner_tr"]), 20.0, t)))
	style.corner_radius_bottom_right = int(roundf(lerpf(float(base["corner_br"]), 20.0, t)))
	style.corner_radius_bottom_left = int(roundf(lerpf(float(base["corner_bl"]), 20.0, t)))
	style.border_width_left = int(roundf(lerpf(float(base["border_left"]), 10.0, t)))
	style.border_width_right = int(roundf(lerpf(float(base["border_right"]), 10.0, t)))


func _scale_style_horizontal(style: StyleBoxFlat, base: Dictionary, scale_x: float) -> void:
	style.border_width_left = int(roundf(float(base["border_left"]) * scale_x))
	style.border_width_right = int(roundf(float(base["border_right"]) * scale_x))
	style.corner_radius_top_left = int(roundf(float(base["corner_tl"]) * scale_x))
	style.corner_radius_top_right = int(roundf(float(base["corner_tr"]) * scale_x))
	style.corner_radius_bottom_right = int(roundf(float(base["corner_br"]) * scale_x))
	style.corner_radius_bottom_left = int(roundf(float(base["corner_bl"]) * scale_x))


func _set_margins(m: MarginContainer, base: Vector4i, scale_x: float) -> void:
	m.add_theme_constant_override("margin_left", int(roundf(float(base.x) * scale_x)))
	m.add_theme_constant_override("margin_top", base.y)
	m.add_theme_constant_override("margin_right", int(roundf(float(base.z) * scale_x)))
	m.add_theme_constant_override("margin_bottom", base.w)


func _commit_swipe(dir: int, start_progress: float) -> void:
	_stop_hint(false)
	_stop_idle_timer()
	_is_animating = true
	var is_single: bool = (swipe_mode == SwipeMode.SINGLE_BUTTON)
	var emit_key: String = "single" if is_single else ("right" if dir > 0 else "left")
	swiped.emit(emit_key)

	_kill_tween()
	_active_tween = create_tween().set_parallel(true)

	if is_single:
		if single_button:
			single_button.pivot_offset = single_button.size * 0.5
			_active_tween.tween_property(single_button, "scale", Vector2(1.03, 1.05), 0.12).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
			_active_tween.tween_property(single_button, "scale", Vector2.ONE, 0.18).set_delay(0.12).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	else:
		_active_tween.tween_method(
			func(p: float) -> void:
				_apply_button_progress(dir, p),
			start_progress,
			1.0,
			0.16
		).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)

		var active_btn: PanelContainer = right_button if dir > 0 else left_button
		if active_btn:
			active_btn.pivot_offset = active_btn.size * 0.5
			_active_tween.tween_property(active_btn, "scale", Vector2(1.02, 1.05), 0.12).set_delay(0.10).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
			_active_tween.tween_property(active_btn, "scale", Vector2.ONE, 0.18).set_delay(0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

	var fly_x: float = float(dir) * (card_stage.size.x + 220.0)
	_active_tween.tween_property(card_panel, "position:x", fly_x, 0.32).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	_active_tween.tween_property(card_panel, "rotation", float(dir) * deg_to_rad(16.0), 0.32).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	_active_tween.tween_property(card_panel, "modulate:a", 0.0, 0.26).set_delay(0.06)
	if aura_tint:
		_active_tween.tween_property(aura_tint, "color:a", 0.0, 0.25)

	await _active_tween.finished
	if not is_inside_tree():
		return

	if preview_auto_reset:
		await get_tree().create_timer(preview_reset_delay).timeout
		if not is_inside_tree():
			return
		await play_card_enter_animation()

	_is_animating = false
	swipe_exit_finished.emit(emit_key)


func _cancel_swipe() -> void:
	_is_animating = true
	var start_dx: float = _current_dx
	var start_dir: int = _current_dir
	var start_progress: float = clampf(absf(start_dx) / max_drag_distance, 0.0, 1.0)

	_kill_tween()
	_active_tween = create_tween()
	_active_tween.tween_method(
		func(t: float) -> void:
			_current_dx = lerpf(start_dx, 0.0, t)
			var p: float = lerpf(start_progress, 0.0, t)
			_apply_visual_state(_current_dx, start_dir, p),
		0.0,
		1.0,
		0.30
	).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

	await _active_tween.finished
	if not is_inside_tree():
		return
	_reset_visuals_immediate()
	swipe_cancelled.emit()
	_is_animating = false
	_schedule_idle_hint(idle_hint_interval)


func play_single_exit_animation() -> void:
	_stop_hint(false)
	_stop_idle_timer()
	_is_animating = true
	_sync_card_layout()
	_kill_tween()
	_active_tween = create_tween().set_parallel(true)
	_active_tween.tween_property(card_panel, "position:y", -75.0, 0.24).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	_active_tween.tween_property(card_panel, "scale", Vector2(0.93, 0.93), 0.24).set_trans(Tween.TRANS_CUBIC)
	_active_tween.tween_property(card_panel, "modulate:a", 0.0, 0.22)
	await _active_tween.finished
	if not is_inside_tree():
		return
	_is_animating = false


func play_card_enter_animation() -> void:
	_stop_hint(false)
	if _has_played_initial_hint:
		_stop_idle_timer()

	_is_animating = true
	_current_dx = 0.0
	_current_dir = 0
	_sync_card_layout()

	card_panel.position = Vector2(0.0, 26.0)
	card_panel.rotation = 0.0
	card_panel.scale = Vector2(0.90, 0.90)
	card_panel.modulate = Color(1.0, 1.0, 1.0, 0.0)
	if _card_style:
		_card_style.border_color = _card_base_border_color
	if aura_tint:
		aura_tint.color = Color(0, 0, 0, 0)

	_reset_buttons_immediate()

	_kill_tween()
	_active_tween = create_tween().set_parallel(true)
	_active_tween.tween_property(card_panel, "position:y", 0.0, 0.34).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(card_panel, "scale", Vector2.ONE, 0.34).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(card_panel, "modulate:a", 1.0, 0.24).set_trans(Tween.TRANS_SINE)

	await _active_tween.finished
	if not is_inside_tree():
		return
	_is_animating = false

	if _has_played_initial_hint:
		_schedule_idle_hint(idle_hint_interval)
	elif _idle_timer and _idle_timer.is_stopped():
		_schedule_idle_hint(initial_hint_delay)


func _reset_visuals_immediate() -> void:
	_stop_hint(false)
	_current_dx = 0.0
	_current_dir = 0
	if card_panel:
		card_panel.position = Vector2.ZERO
		card_panel.rotation = 0.0
		card_panel.scale = Vector2.ONE
		card_panel.modulate = Color.WHITE
	if _card_style:
		_card_style.border_color = _card_base_border_color
	if aura_tint:
		aura_tint.color = Color(0, 0, 0, 0)
	_reset_buttons_immediate()


func _reset_buttons_immediate() -> void:
	if _buttons_hbox:
		_buttons_hbox.add_theme_constant_override("separation", _base_separation)

	if left_button:
		left_button.visible = true
		left_button.modulate = Color.WHITE
		left_button.scale = Vector2.ONE
		left_button.size_flags_stretch_ratio = 1.0
		if _left_label:
			_left_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_left_label.clip_text = false
			_left_label.visible = true
			_left_label.modulate.a = 1.0
		if _left_margin:
			_set_margins(_left_margin, _left_base_margins, 1.0)
		if _left_style and not _left_base_style.is_empty():
			_scale_style_horizontal(_left_style, _left_base_style, 1.0)

	if right_button:
		right_button.visible = true
		right_button.modulate = Color.WHITE
		right_button.scale = Vector2.ONE
		right_button.size_flags_stretch_ratio = 1.0
		if _right_label:
			_right_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_right_label.clip_text = false
			_right_label.visible = true
			_right_label.modulate.a = 1.0
		if _right_margin:
			_set_margins(_right_margin, _right_base_margins, 1.0)
		if _right_style and not _right_base_style.is_empty():
			_scale_style_horizontal(_right_style, _right_base_style, 1.0)

	if single_button:
		single_button.modulate = Color.WHITE
		single_button.scale = Vector2.ONE


func _kill_tween() -> void:
	if _active_tween and _active_tween.is_valid():
		_active_tween.kill()
		_active_tween = null
