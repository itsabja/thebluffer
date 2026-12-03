extends Control

@onready var menu_card: PanelContainer = %MenuCard
@onready var welcome_label: Label = %WelcomeLabel
@onready var version_label: Label = %VersionLabel

@onready var start_button: Button = %StartButton
@onready var about_button: Button = %AboutButton
@onready var settings_button: Button = %SettingsButton
@onready var exit_button: Button = %ExitButton

@onready var about_popup: ColorRect = %AboutPopup
@onready var about_card: PanelContainer = %AboutCard
@onready var close_about_button: Button = %CloseAboutButton

@onready var settings_popup: ColorRect = %SettingsPopup
@onready var settings_card: PanelContainer = %SettingsCard
@onready var sound_toggle_button: Button = %SoundToggleButton
@onready var music_toggle_button: Button = %MusicToggleButton
@onready var offline_toggle_button: Button = %OfflineToggleButton
@onready var new_character_button: Button = %NewCharacterButton
@onready var close_settings_button: Button = %CloseSettingsButton

var _popup_tween: Tween
var _is_popup_animating: bool = false


func _ready() -> void:
	about_popup.visible = false
	settings_popup.visible = false

	var menu_data := GameDataManager.get_menu_data()
	var menu_text := str(menu_data.get("text", "")).strip_edges()
	if menu_text != "":
		welcome_label.text = menu_text

	version_label.text = "نسخه " + GameConfig.to_persian_digits(GameConfig.APP_VERSION)
	if GameDataManager.is_running_offline:
		version_label.text += "  •  حالت آفلاین"

	_refresh_start_button_state()

	sound_toggle_button.set_pressed_no_signal(SaveManager.is_sound_enabled())
	music_toggle_button.set_pressed_no_signal(SaveManager.is_music_enabled())
	offline_toggle_button.set_pressed_no_signal(SaveManager.is_offline_mode())
	_update_settings_texts()

	start_button.pressed.connect(_on_start_pressed)
	about_button.pressed.connect(_on_about_pressed)
	settings_button.pressed.connect(_on_settings_pressed)
	exit_button.pressed.connect(_on_exit_pressed)

	close_about_button.pressed.connect(func() -> void:
		AudioManager.play_click_sfx()
		_close_popup(about_popup, about_card)
	)
	close_settings_button.pressed.connect(func() -> void:
		AudioManager.play_click_sfx()
		_close_popup(settings_popup, settings_card)
	)

	about_popup.gui_input.connect(func(ev: InputEvent) -> void:
		if _is_backdrop_tap(ev):
			_close_popup(about_popup, about_card)
	)
	settings_popup.gui_input.connect(func(ev: InputEvent) -> void:
		if _is_backdrop_tap(ev):
			_close_popup(settings_popup, settings_card)
	)

	sound_toggle_button.toggled.connect(_on_sound_toggled)
	music_toggle_button.toggled.connect(_on_music_toggled)
	offline_toggle_button.toggled.connect(_on_offline_toggled)
	new_character_button.pressed.connect(_on_new_character_pressed)

	AudioManager.start_menu_bgm()
	AudioManager.restore_menu_bgm()
	_play_intro_animation()


func _is_backdrop_tap(ev: InputEvent) -> bool:
	if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
		return true
	if ev is InputEventScreenTouch and ev.pressed and ev.index == 0:
		return true
	return false


func _refresh_start_button_state() -> void:
	if SaveManager.has_active_game():
		var session := SaveManager.get_session()
		var cid := str(session.get("character_id", ""))
		var cdata := GameDataManager.get_character_data(cid)
		var cname := str(cdata.get("name", cid))
		start_button.text = "ادامه بازی (" + cname + ")"
		new_character_button.visible = true
	else:
		start_button.text = "شروع بازی"
		new_character_button.visible = false


func _play_intro_animation() -> void:
	menu_card.modulate.a = 0.0
	menu_card.scale = Vector2(0.97, 0.97)
	await get_tree().process_frame
	if not is_inside_tree():
		return
	menu_card.pivot_offset = menu_card.size * 0.5
	var tw := create_tween().set_parallel(true)
	tw.tween_property(menu_card, "modulate:a", 1.0, 0.35).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	tw.tween_property(menu_card, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)


func _open_popup(overlay: ColorRect, card: PanelContainer) -> void:
	if _is_popup_animating:
		return
	if _popup_tween and _popup_tween.is_valid():
		_popup_tween.kill()

	_is_popup_animating = true
	overlay.visible = true
	overlay.modulate.a = 0.0
	card.modulate.a = 0.0
	card.scale = Vector2(0.86, 0.86)

	await get_tree().process_frame
	if not is_inside_tree():
		_is_popup_animating = false
		return

	card.pivot_offset = card.size * 0.5
	_popup_tween = create_tween().set_parallel(true)
	_popup_tween.tween_property(overlay, "modulate:a", 1.0, 0.22).set_trans(Tween.TRANS_SINE)
	_popup_tween.tween_property(card, "modulate:a", 1.0, 0.22).set_trans(Tween.TRANS_SINE)
	_popup_tween.tween_property(card, "scale", Vector2.ONE, 0.32).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	await _popup_tween.finished
	_is_popup_animating = false


func _close_popup(overlay: ColorRect, card: PanelContainer) -> void:
	if not overlay.visible or _is_popup_animating:
		return
	if _popup_tween and _popup_tween.is_valid():
		_popup_tween.kill()

	_is_popup_animating = true
	card.pivot_offset = card.size * 0.5
	_popup_tween = create_tween().set_parallel(true)
	_popup_tween.tween_property(overlay, "modulate:a", 0.0, 0.20).set_trans(Tween.TRANS_SINE)
	_popup_tween.tween_property(card, "modulate:a", 0.0, 0.18).set_trans(Tween.TRANS_SINE)
	_popup_tween.tween_property(card, "scale", Vector2(0.88, 0.88), 0.20).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	await _popup_tween.finished
	if is_instance_valid(overlay):
		overlay.visible = false
	_is_popup_animating = false


func _on_start_pressed() -> void:
	AudioManager.play_click_sfx()
	if SaveManager.has_active_game():
		SceneManager.change_scene(GameConfig.SCENE_GAME)
	else:
		SceneManager.change_scene(GameConfig.SCENE_SELECT)


func _on_about_pressed() -> void:
	AudioManager.play_click_sfx()
	_open_popup(about_popup, about_card)


func _on_settings_pressed() -> void:
	AudioManager.play_click_sfx()
	_open_popup(settings_popup, settings_card)


func _on_sound_toggled(toggled_on: bool) -> void:
	SaveManager.set_sound_enabled(toggled_on)
	AudioManager.play_click_sfx()
	_update_settings_texts()


func _on_music_toggled(toggled_on: bool) -> void:
	AudioManager.play_click_sfx()
	SaveManager.set_music_enabled(toggled_on)
	AudioManager.apply_settings()
	_update_settings_texts()


func _on_offline_toggled(toggled_on: bool) -> void:
	AudioManager.play_click_sfx()
	SaveManager.set_offline_mode(toggled_on)
	_update_settings_texts()


func _on_new_character_pressed() -> void:
	AudioManager.play_click_sfx()
	SaveManager.clear_active_session()
	await _close_popup(settings_popup, settings_card)
	SceneManager.change_scene(GameConfig.SCENE_SELECT)


func _update_settings_texts() -> void:
	sound_toggle_button.text = "صدای بازی: روشن" if SaveManager.is_sound_enabled() else "صدای بازی: خاموش"
	music_toggle_button.text = "موسیقی: روشن" if SaveManager.is_music_enabled() else "موسیقی: خاموش"
	offline_toggle_button.text = "ورود آفلاین خودکار: روشن" if SaveManager.is_offline_mode() else "ورود آفلاین خودکار: خاموش"


func _on_exit_pressed() -> void:
	AudioManager.play_click_sfx()
	get_tree().quit()
