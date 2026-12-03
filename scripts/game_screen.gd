extends Control

const COLOR_STAT_GOLD := Color(0.95, 0.78, 0.30, 1.0)
const COLOR_STAT_UP := Color(0.24, 0.88, 0.30, 1.0)
const COLOR_STAT_DOWN := Color(0.95, 0.20, 0.22, 1.0)

@onready var back_to_menu_button: Button = %BackToMenuButton
@onready var character_badge_label: Label = %CharacterBadgeLabel
@onready var steps_badge_label: Label = %StepsBadgeLabel

@onready var stat_images: Dictionary = {
	"popularity": %PopImage,
	"power": %PowImage,
	"wealth": %WeaImage,
	"security": %SecImage
}

@onready var dialogue_content: VBoxContainer = %DialogueContent
@onready var card_title: Label = %CardTitle
@onready var card_text: Label = %CardText

@onready var image_box: MarginContainer = %ImageBox
@onready var card_image: TextureRect = %CardImage

@onready var two_buttons_row: HBoxContainer = %TwoButtonsRow
@onready var single_button_container: PanelContainer = %SingleButtonContainer
@onready var single_button_text: Label = %SingleButtonText
@onready var auto_container: VBoxContainer = %AutoContainer
@onready var auto_progress_bar: ProgressBar = %AutoProgressBar

var _char_id: String = ""
var _card_id: String = ""
var _stats: Dictionary = {}
var _scale_max: float = 10.0
var _steps_count: int = 0

var _current_card: Dictionary = {}
var _current_type: String = "auto"
var _is_locked: bool = false

var _stat_tweens: Dictionary = {}
var _auto_tween: Tween
var _dialogue_tween: Tween
var _single_btn_style: StyleBoxFlat
var _single_pressing: bool = false


func _ready() -> void:
	_ensure_unique_shader_materials()
	_setup_single_button()

	back_to_menu_button.pressed.connect(_on_back_to_menu_pressed)

	image_box.swipe_started.connect(_on_swipe_started)
	image_box.swipe_progress.connect(_on_swipe_progress)
	image_box.swiped.connect(_on_swipe_committed)
	image_box.swipe_exit_finished.connect(_on_swipe_exit_finished)
	image_box.swipe_cancelled.connect(_on_swipe_cancelled)
	image_box.button_hovered.connect(_on_two_button_hovered)
	image_box.button_unhovered.connect(_on_button_unhovered)

	_load_active_session()


func _as_dict(val) -> Dictionary:
	return val if typeof(val) == TYPE_DICTIONARY else {}


func _ensure_unique_shader_materials() -> void:
	for k in stat_images.keys():
		var rect: TextureRect = stat_images[k]
		if rect.material is ShaderMaterial:
			rect.material = rect.material.duplicate()
		rect.pivot_offset = rect.size * 0.5
		rect.resized.connect(func() -> void:
			rect.pivot_offset = rect.size * 0.5
		)


func _setup_single_button() -> void:
	single_button_container.mouse_filter = Control.MOUSE_FILTER_STOP
	single_button_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	single_button_text.clip_text = false

	var orig: StyleBox = single_button_container.get_theme_stylebox("panel")
	if orig is StyleBoxFlat:
		_single_btn_style = orig.duplicate()
		single_button_container.add_theme_stylebox_override("panel", _single_btn_style)

	single_button_container.mouse_entered.connect(func() -> void:
		if _is_locked or _current_type != "single_button" or image_box.is_busy():
			return
		var btn_data: Dictionary = _as_dict(_current_card.get("button", {}))
		_show_effects_preview(_as_dict(btn_data.get("effects", {})), 1.0)
		_animate_single_button_scale(Vector2(1.02, 1.02))
	)
	single_button_container.mouse_exited.connect(func() -> void:
		if _is_locked or _current_type != "single_button" or image_box.is_busy():
			return
		_reset_stat_previews()
		_animate_single_button_scale(Vector2.ONE)
	)
	single_button_container.gui_input.connect(_on_single_button_gui_input)


func _load_active_session() -> void:
	if not bool(SaveManager.has_active_game()):
		SceneManager.change_scene(GameConfig.SCENE_SELECT)
		return

	var raw_session = SaveManager.get_session()
	var session: Dictionary = _as_dict(raw_session)
	_char_id = str(session.get("character_id", ""))
	_card_id = str(session.get("card_id", ""))
	_steps_count = int(session.get("steps_count", 0))
	_stats = _as_dict(session.get("stats", {}))
	_scale_max = float(GameDataManager.detect_stat_scale_max(_char_id))

	var raw_cdata = GameDataManager.get_character_data(_char_id)
	var cdata: Dictionary = _as_dict(raw_cdata)
	if cdata.is_empty():
		SaveManager.clear_active_session()
		SceneManager.change_scene(GameConfig.SCENE_SELECT)
		return

	var preset: Dictionary = _as_dict(GameDataManager.CHARACTER_PRESETS.get(_char_id, {}))
	character_badge_label.text = str(preset.get("full_name", cdata.get("name", _char_id)))

	if _stats.is_empty():
		_stats = _as_dict(GameDataManager.get_initial_stats(_char_id))

	_apply_stats_to_shaders_immediate()
	_present_card(_card_id, false)


func _present_card(card_id: String, animate_enter: bool = true) -> void:
	_kill_auto_tween()
	_card_id = card_id
	_current_card = _as_dict(GameDataManager.get_card_data(_char_id, _card_id))

	if _current_card.is_empty():
		_finish_game(_card_id)
		return

	SaveManager.update_session_progress(_card_id, _stats, _steps_count)
	steps_badge_label.text = "تصمیم " + GameConfig.to_persian_digits(str(_steps_count + 1))

	_current_type = str(_current_card.get("type", "auto"))

	var title_str: String = str(_current_card.get("title", ""))
	var text_str: String = str(_current_card.get("text", ""))
	var img_key: String = str(_current_card.get("image", ""))
	var music_key: String = str(_current_card.get("music", ""))

	card_image.texture = AssetManager.get_image_texture(img_key)
	_animate_dialogue_change(title_str, text_str, animate_enter)

	if music_key != "":
		AudioManager.play_card_music(music_key)
	else:
		AudioManager.restore_menu_bgm()

	_configure_card_controls()

	if animate_enter:
		await image_box.play_card_enter_animation()
		if not is_inside_tree():
			return

	_is_locked = false

	if _current_type == "auto":
		_start_auto_card_timer()


func _animate_dialogue_change(new_title: String, new_text: String, animate: bool) -> void:
	if _dialogue_tween and _dialogue_tween.is_valid():
		_dialogue_tween.kill()

	card_title.text = new_title
	card_text.text = new_text

	if not animate:
		dialogue_content.modulate.a = 1.0
		return

	dialogue_content.modulate.a = 0.0
	_dialogue_tween = create_tween()
	_dialogue_tween.tween_property(dialogue_content, "modulate:a", 1.0, 0.28).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)


func _configure_card_controls() -> void:
	two_buttons_row.visible = false
	single_button_container.visible = false
	auto_container.visible = false
	image_box.set_swipe_mode(image_box.SwipeMode.NONE)

	match _current_type:
		"two_button":
			two_buttons_row.visible = true
			image_box.set_swipe_mode(image_box.SwipeMode.TWO_BUTTON)
			var btns: Dictionary = _as_dict(_current_card.get("buttons", {}))
			var left_b: Dictionary = _as_dict(btns.get("left", {}))
			var right_b: Dictionary = _as_dict(btns.get("right", {}))
			image_box.configure_two_buttons(
				str(left_b.get("label", "انتخاب چپ")),
				str(left_b.get("color", "red")),
				str(right_b.get("label", "انتخاب راست")),
				str(right_b.get("color", "green"))
			)
		"single_button":
			single_button_container.visible = true
			single_button_container.scale = Vector2.ONE
			single_button_container.modulate = Color.WHITE
			var btn_data: Dictionary = _as_dict(_current_card.get("button", {}))
			var label_str: String = str(btn_data.get("label", "ادامه"))
			var color_str: String = str(btn_data.get("color", "brown"))
			single_button_text.text = label_str
			single_button_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			single_button_text.clip_text = false
			_apply_single_button_color(color_str)
			image_box.configure_single_button_visual(color_str)
			image_box.set_swipe_mode(image_box.SwipeMode.SINGLE_BUTTON)
		_:
			auto_container.visible = true
			auto_progress_bar.value = 0.0


func _apply_single_button_color(color_name: String) -> void:
	if _single_btn_style == null:
		return
	match color_name.to_lower().strip_edges():
		"green":
			_single_btn_style.bg_color = Color(0.27136284, 0.42451987, 0.0, 1.0)
			_single_btn_style.border_color = Color(0.17398193, 0.28154293, 0.0, 1.0)
		"red":
			_single_btn_style.bg_color = Color(0.50341094, 0.014572115, 0.10430328, 1.0)
			_single_btn_style.border_color = Color(0.30996448, 0.0057169767, 0.05043926, 1.0)
		_:
			_single_btn_style.bg_color = Color(0.2627451, 0.19215687, 0.09803922, 1.0)
			_single_btn_style.border_color = Color(0.4117647, 0.3254902, 0.17254902, 1.0)


func _start_auto_card_timer() -> void:
	var delay_sec: float = maxf(float(_current_card.get("delay", 3.0)), 1.0)
	auto_progress_bar.value = 0.0
	_kill_auto_tween()

	_auto_tween = create_tween()
	_auto_tween.tween_property(auto_progress_bar, "value", 1.0, delay_sec).set_trans(Tween.TRANS_LINEAR)
	await _auto_tween.finished
	if not is_inside_tree() or _is_locked:
		return

	_is_locked = true
	await image_box.play_single_exit_animation()
	if not is_inside_tree():
		return

	var next_id: String = str(_current_card.get("goto", ""))
	_advance_to_next_card(next_id, false)


func _on_single_button_gui_input(event: InputEvent) -> void:
	if _is_locked or _current_type != "single_button" or image_box.is_busy():
		return

	var btn_data: Dictionary = _as_dict(_current_card.get("button", {}))
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			if _single_pressing:
				return
			_single_pressing = true
			_show_effects_preview(_as_dict(btn_data.get("effects", {})), 1.0)
			_animate_single_button_scale(Vector2(0.97, 0.97))
			accept_event()
		elif _single_pressing:
			_single_pressing = false
			if Rect2(Vector2.ZERO, single_button_container.size).has_point(event.position):
				_commit_single_button_choice()
			else:
				_reset_stat_previews()
				_animate_single_button_scale(Vector2.ONE)
			accept_event()
	elif event is InputEventScreenTouch and event.index == 0:
		if event.pressed:
			if _single_pressing:
				return
			_single_pressing = true
			_show_effects_preview(_as_dict(btn_data.get("effects", {})), 1.0)
			_animate_single_button_scale(Vector2(0.97, 0.97))
			accept_event()
		elif _single_pressing:
			_single_pressing = false
			if Rect2(Vector2.ZERO, single_button_container.size).has_point(event.position):
				_commit_single_button_choice()
			else:
				_reset_stat_previews()
				_animate_single_button_scale(Vector2.ONE)
			accept_event()


func _animate_single_button_scale(target: Vector2) -> void:
	single_button_container.pivot_offset = single_button_container.size * 0.5
	var tw: Tween = create_tween()
	tw.tween_property(single_button_container, "scale", target, 0.12).set_trans(Tween.TRANS_SINE)


func _commit_single_button_choice() -> void:
	_is_locked = true
	AudioManager.play_click_sfx()

	single_button_container.pivot_offset = single_button_container.size * 0.5
	var pulse: Tween = create_tween()
	pulse.tween_property(single_button_container, "scale", Vector2(1.03, 1.04), 0.09).set_trans(Tween.TRANS_QUAD)
	pulse.tween_property(single_button_container, "scale", Vector2.ONE, 0.14).set_trans(Tween.TRANS_BACK)

	var btn_data: Dictionary = _as_dict(_current_card.get("button", {}))
	var effects: Dictionary = _as_dict(btn_data.get("effects", {}))
	var raw_goto: String = str(btn_data.get("goto", ""))

	_apply_effects_and_animate_stats(effects)
	await image_box.play_single_exit_animation()
	if not is_inside_tree():
		return

	_steps_count += 1
	_resolve_next_after_choice(raw_goto)

func _get_effects_for_direction(dir: String) -> Dictionary:
	if dir == "single":
		var btn_data: Dictionary = _as_dict(_current_card.get("button", {}))
		return _as_dict(btn_data.get("effects", {}))
	var btns: Dictionary = _as_dict(_current_card.get("buttons", {}))
	var dir_btn: Dictionary = _as_dict(btns.get(dir, {}))
	return _as_dict(dir_btn.get("effects", {}))


func _get_goto_for_direction(dir: String) -> String:
	if dir == "single":
		var btn_data: Dictionary = _as_dict(_current_card.get("button", {}))
		return str(btn_data.get("goto", ""))
	var btns: Dictionary = _as_dict(_current_card.get("buttons", {}))
	var dir_btn: Dictionary = _as_dict(btns.get(dir, {}))
	return str(dir_btn.get("goto", ""))


func _on_swipe_started(dir: String) -> void:
	if _is_locked:
		return
	_show_effects_preview(_get_effects_for_direction(dir), 0.25)


func _on_swipe_progress(dir: String, progress: float) -> void:
	if _is_locked:
		return
	_show_effects_preview(_get_effects_for_direction(dir), clampf(progress * 1.25, 0.0, 1.0))


func _on_two_button_hovered(dir: String) -> void:
	if _current_type != "two_button" or _is_locked:
		return
	_show_effects_preview(_get_effects_for_direction(dir), 1.0)


func _on_button_unhovered() -> void:
	if _is_locked:
		return
	_reset_stat_previews()


func _on_swipe_cancelled() -> void:
	_reset_stat_previews()


func _on_swipe_committed(dir: String) -> void:
	_is_locked = true
	_apply_effects_and_animate_stats(_get_effects_for_direction(dir))


func _on_swipe_exit_finished(dir: String) -> void:
	if not is_inside_tree():
		return
	var raw_goto: String = _get_goto_for_direction(dir)
	_steps_count += 1
	_resolve_next_after_choice(raw_goto)


func _apply_stats_to_shaders_immediate() -> void:
	for k in GameDataManager.STAT_KEYS:
		var rect: TextureRect = stat_images[k]
		var mat: ShaderMaterial = rect.material as ShaderMaterial
		if mat:
			var pct: float = clampf(float(_stats.get(k, _scale_max * 0.5)) / _scale_max, 0.0, 1.0)
			mat.set_shader_parameter("percent", pct)
			mat.set_shader_parameter("overlay_color", COLOR_STAT_GOLD)
		rect.scale = Vector2.ONE


func _show_effects_preview(effects: Dictionary, intensity: float) -> void:
	var preview: Dictionary = _as_dict(GameDataManager.preview_effects_on_stats(_char_id, _stats, effects))
	var next_stats: Dictionary = _as_dict(preview.get("next_stats", {}))
	var deltas: Dictionary = _as_dict(preview.get("deltas", {}))

	for k in GameDataManager.STAT_KEYS:
		var rect: TextureRect = stat_images[k]
		var mat: ShaderMaterial = rect.material as ShaderMaterial
		if mat == null:
			continue

		var cur_pct: float = clampf(float(_stats.get(k, 0.0)) / _scale_max, 0.0, 1.0)
		var target_pct: float = clampf(float(next_stats.get(k, 0.0)) / _scale_max, 0.0, 1.0)
		var d: float = float(deltas.get(k, 0.0))

		if d > 0.001:
			var col: Color = COLOR_STAT_GOLD.lerp(COLOR_STAT_UP, intensity)
			var vis_pct: float = lerpf(cur_pct, maxf(target_pct, 0.18), intensity)
			mat.set_shader_parameter("overlay_color", col)
			mat.set_shader_parameter("percent", vis_pct)
			rect.scale = Vector2.ONE * lerpf(1.0, 1.12, intensity)
		elif d < -0.001:
			var col: Color = COLOR_STAT_GOLD.lerp(COLOR_STAT_DOWN, intensity)
			var vis_pct: float = lerpf(cur_pct, maxf(target_pct, 0.18), intensity * 0.6)
			mat.set_shader_parameter("overlay_color", col)
			mat.set_shader_parameter("percent", vis_pct)
			rect.scale = Vector2.ONE * lerpf(1.0, 1.12, intensity)
		else:
			mat.set_shader_parameter("overlay_color", COLOR_STAT_GOLD)
			mat.set_shader_parameter("percent", cur_pct)
			rect.scale = Vector2.ONE


func _reset_stat_previews() -> void:
	for k in GameDataManager.STAT_KEYS:
		var rect: TextureRect = stat_images[k]
		var mat: ShaderMaterial = rect.material as ShaderMaterial
		if mat == null:
			continue
		var pct: float = clampf(float(_stats.get(k, 0.0)) / _scale_max, 0.0, 1.0)
		_tween_stat_shader(k, rect, mat, pct, COLOR_STAT_GOLD, 0.20)


func _apply_effects_and_animate_stats(effects: Dictionary) -> void:
	var res: Dictionary = _as_dict(GameDataManager.preview_effects_on_stats(_char_id, _stats, effects))
	var deltas: Dictionary = _as_dict(res.get("deltas", {}))
	_stats = _as_dict(res.get("next_stats", {}))

	for k in GameDataManager.STAT_KEYS:
		var rect: TextureRect = stat_images[k]
		var mat: ShaderMaterial = rect.material as ShaderMaterial
		if mat == null:
			continue
		var pct: float = clampf(float(_stats.get(k, 0.0)) / _scale_max, 0.0, 1.0)
		var d: float = float(deltas.get(k, 0.0))
		if absf(d) > 0.001:
			var flash_col: Color = COLOR_STAT_UP if d > 0.0 else COLOR_STAT_DOWN
			mat.set_shader_parameter("overlay_color", flash_col)
		_tween_stat_shader(k, rect, mat, pct, COLOR_STAT_GOLD, 0.42)


func _tween_stat_shader(key: String, rect: TextureRect, mat: ShaderMaterial, target_pct: float, target_col: Color, duration: float) -> void:
	if _stat_tweens.has(key) and _stat_tweens[key] is Tween and _stat_tweens[key].is_valid():
		_stat_tweens[key].kill()

	var cur_pct: float = float(mat.get_shader_parameter("percent"))
	var raw_col = mat.get_shader_parameter("overlay_color")
	var cur_col: Color = raw_col if raw_col is Color else COLOR_STAT_GOLD

	var tw: Tween = create_tween().set_parallel(true)
	tw.tween_method(func(v: float) -> void:
		mat.set_shader_parameter("percent", v),
		cur_pct, target_pct, duration
	).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)

	tw.tween_method(func(c: Color) -> void:
		mat.set_shader_parameter("overlay_color", c),
		cur_col, target_col, duration
	).set_trans(Tween.TRANS_SINE)

	tw.tween_property(rect, "scale", Vector2.ONE, duration * 0.75).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_stat_tweens[key] = tw

func _resolve_next_after_choice(raw_goto: String) -> void:
	var cond_goto: String = str(GameDataManager.evaluate_conditions(_char_id, _stats))
	if cond_goto != "":
		_advance_to_next_card(cond_goto, true)
	else:
		_advance_to_next_card(raw_goto, false)


func _advance_to_next_card(next_card_id: String, from_condition: bool) -> void:
	if bool(GameDataManager.is_ending_card(_char_id, next_card_id, from_condition)):
		_finish_game(next_card_id)
		return

	_present_card(next_card_id, true)


func _finish_game(ending_card_id: String) -> void:
	_kill_auto_tween()
	var ctx: Dictionary = _as_dict(GameDataManager.build_ending_context(_char_id, ending_card_id, _stats, _steps_count))
	SaveManager.record_game_result(_char_id, str(ctx.get("outcome", "neutral")), int(ctx.get("score", 0)))
	SaveManager.clear_active_session()
	SceneManager.change_scene(GameConfig.SCENE_ENDING, 0.28, 0.36)


func _kill_auto_tween() -> void:
	if _auto_tween and _auto_tween.is_valid():
		_auto_tween.kill()
		_auto_tween = null


func _on_back_to_menu_pressed() -> void:
	if _is_locked or SceneManager.is_transitioning():
		return
	_is_locked = true
	_kill_auto_tween()
	AudioManager.play_click_sfx()
	SaveManager.update_session_progress(_card_id, _stats, _steps_count)
	AudioManager.restore_menu_bgm()
	SceneManager.change_scene(GameConfig.SCENE_MENU)
