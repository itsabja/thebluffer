extends Control

@onready var back_button: Button = %BackButton
@onready var card_stage: Control = %CardStage
@onready var hero_card: PanelContainer = %HeroCard
@onready var portrait_rect: TextureRect = %PortraitRect
@onready var name_label: Label = %NameLabel
@onready var tagline_label: Label = %TaglineLabel

@onready var pop_bar: ProgressBar = %PopBar
@onready var pow_bar: ProgressBar = %PowBar
@onready var wea_bar: ProgressBar = %WeaBar
@onready var sec_bar: ProgressBar = %SecBar

@onready var tab_buttons: Array[Button] = [%BtnTrump, %BtnNetanyahu, %BtnBolton]
@onready var start_button: Button = %StartButton

var characters: Array[Dictionary] = []
var current_index: int = 0

var active_tab_style: StyleBoxFlat
var inactive_tab_style: StyleBoxEmpty

var card_tween: Tween
var stats_tween: Tween
var btn_tween: Tween

var is_dragging: bool = false
var drag_start_x: float = 0.0
var drag_offset_x: float = 0.0
const SWIPE_THRESHOLD: float = 90.0


func _ready() -> void:
	_setup_data()
	_setup_tab_styles()
	_sync_tabs_with_characters()

	back_button.pressed.connect(_on_back_pressed)
	start_button.pressed.connect(_on_start_pressed)
	card_stage.gui_input.connect(_on_stage_gui_input)

	for i in range(tab_buttons.size()):
		tab_buttons[i].pressed.connect(_on_tab_pressed.bind(i))

	if not characters.is_empty():
		_apply_character(0, false)

	AudioManager.restore_menu_bgm()


func _setup_data() -> void:
	characters = GameDataManager.get_characters_list()
	if characters.is_empty():
		characters = [
			{
				"id": "trump",
				"short_name": "ترامپ",
				"name": "دونالد ترامپ",
				"tagline": "لاشخور قدرت؛ همیشه در کمین یک معامله پرسود",
				"image_key": "trump_intro",
				"portrait_path": "res://assets/image/Trump.jpg",
				"stats": {"popularity": 55, "power": 65, "wealth": 90, "security": 50}
			}
		]


func _sync_tabs_with_characters() -> void:
	for i in range(tab_buttons.size()):
		if i < characters.size():
			tab_buttons[i].visible = true
			tab_buttons[i].text = str(characters[i].get("short_name", ""))
		else:
			tab_buttons[i].visible = false


func _setup_tab_styles() -> void:
	active_tab_style = StyleBoxFlat.new()
	active_tab_style.bg_color = Color(0.6, 0.5019608, 0.2627451, 1)
	active_tab_style.border_color = Color(0.85, 0.72, 0.36, 1)
	active_tab_style.set_border_width_all(4)
	active_tab_style.set_corner_radius_all(14)

	inactive_tab_style = StyleBoxEmpty.new()


func _on_tab_pressed(index: int) -> void:
	if index >= characters.size() or index == current_index:
		return
	AudioManager.play_swipe_sfx()
	var dir: int = -1 if index > current_index else 1
	_switch_character(index, dir)


func _switch_character(new_index: int, slide_dir: int) -> void:
	current_index = posmod(new_index, characters.size())
	_animate_card_switch(slide_dir)


func _apply_character(index: int, animate_bars: bool = true) -> void:
	current_index = posmod(index, characters.size())
	var data: Dictionary = characters[current_index]

	var portrait_path := str(data.get("portrait_path", ""))
	var tex := _load_portrait_texture(portrait_path)
	if tex == null:
		tex = AssetManager.get_image_texture(str(data.get("image_key", "")))
	portrait_rect.texture = tex

	name_label.text = str(data.get("name", ""))
	tagline_label.text = str(data.get("tagline", ""))
	start_button.text = "شروع با " + str(data.get("short_name", ""))

	for i in range(tab_buttons.size()):
		var is_active := (i == current_index)
		tab_buttons[i].add_theme_stylebox_override("normal", active_tab_style if is_active else inactive_tab_style)
		tab_buttons[i].add_theme_stylebox_override("hover", active_tab_style if is_active else inactive_tab_style)
		tab_buttons[i].add_theme_stylebox_override("pressed", active_tab_style)
		tab_buttons[i].modulate = Color.WHITE if is_active else Color(0.75, 0.7, 0.6, 0.85)

	var stats: Dictionary = data.get("stats", {}) if typeof(data.get("stats", {})) == TYPE_DICTIONARY else {}
	_animate_stats(stats, animate_bars)
	if animate_bars:
		_pulse_start_button()


func _load_portrait_texture(path: String) -> Texture2D:
	if path.is_empty():
		return null
	if path.begins_with("res://"):
		if ResourceLoader.exists(path):
			return load(path) as Texture2D
		return null
	
	if FileAccess.file_exists(path):
		var img := Image.load_from_file(path)
		if img != null:
			return ImageTexture.create_from_image(img)
	return null
	
func _animate_card_switch(slide_dir: int) -> void:
	if card_tween and card_tween.is_valid():
		card_tween.kill()

	hero_card.pivot_offset = hero_card.size / 2.0
	var out_x: float = slide_dir * 260.0
	var in_x: float = -slide_dir * 260.0

	card_tween = create_tween()
	card_tween.set_parallel(true)
	card_tween.tween_property(hero_card, "position:x", out_x, 0.12).set_ease(Tween.EASE_IN)
	card_tween.tween_property(hero_card, "rotation_degrees", slide_dir * 6.0, 0.12)
	card_tween.tween_property(hero_card, "modulate:a", 0.0, 0.12)

	card_tween.chain().tween_callback(func() -> void:
		_apply_character(current_index, true)
		hero_card.position.x = in_x
		hero_card.rotation_degrees = -slide_dir * 6.0
		hero_card.scale = Vector2(0.94, 0.94)
	)
	card_tween.chain().set_parallel(true)
	card_tween.tween_property(hero_card, "position:x", 0.0, 0.28).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	card_tween.tween_property(hero_card, "rotation_degrees", 0.0, 0.28).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	card_tween.tween_property(hero_card, "scale", Vector2.ONE, 0.28).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	card_tween.tween_property(hero_card, "modulate:a", 1.0, 0.2)


func _animate_stats(stats: Dictionary, animate: bool) -> void:
	if stats_tween and stats_tween.is_valid():
		stats_tween.kill()

	var pop_v := float(stats.get("popularity", 50))
	var pow_v := float(stats.get("power", 50))
	var wea_v := float(stats.get("wealth", 50))
	var sec_v := float(stats.get("security", 50))

	if not animate:
		pop_bar.value = pop_v
		pow_bar.value = pow_v
		wea_bar.value = wea_v
		sec_bar.value = sec_v
		return

	stats_tween = create_tween().set_parallel(true)
	stats_tween.tween_property(pop_bar, "value", pop_v, 0.3).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	stats_tween.tween_property(pow_bar, "value", pow_v, 0.3).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	stats_tween.tween_property(wea_bar, "value", wea_v, 0.3).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	stats_tween.tween_property(sec_bar, "value", sec_v, 0.3).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)


func _pulse_start_button() -> void:
	if btn_tween and btn_tween.is_valid():
		btn_tween.kill()
	start_button.pivot_offset = start_button.size / 2.0
	btn_tween = create_tween()
	btn_tween.tween_property(start_button, "scale", Vector2(1.04, 1.04), 0.1).set_trans(Tween.TRANS_SINE)
	btn_tween.tween_property(start_button, "scale", Vector2.ONE, 0.15).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _on_stage_gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			_start_drag(event.position.x)
		elif is_dragging:
			_end_drag()
	elif event is InputEventMouseMotion and is_dragging:
		_update_drag(event.position.x)
	elif event is InputEventScreenTouch:
		if event.pressed and event.index == 0:
			_start_drag(event.position.x)
		elif not event.pressed and event.index == 0 and is_dragging:
			_end_drag()
	elif event is InputEventScreenDrag and event.index == 0 and is_dragging:
		_update_drag(event.position.x)


func _input(event: InputEvent) -> void:
	if not is_dragging:
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		_end_drag()
	elif event is InputEventScreenTouch and not event.pressed and event.index == 0:
		_end_drag()


func _start_drag(x: float) -> void:
	if is_dragging:
		return
	if card_tween and card_tween.is_valid():
		card_tween.kill()
	is_dragging = true
	drag_start_x = x
	drag_offset_x = 0.0
	hero_card.pivot_offset = hero_card.size / 2.0


func _update_drag(x: float) -> void:
	drag_offset_x = x - drag_start_x
	hero_card.position.x = drag_offset_x * 0.75
	hero_card.rotation_degrees = clampf(drag_offset_x * 0.03, -8.0, 8.0)


func _end_drag() -> void:
	if not is_dragging:
		return
	is_dragging = false
	if drag_offset_x > SWIPE_THRESHOLD:
		AudioManager.play_swipe_sfx()
		_switch_character(current_index - 1, 1)
	elif drag_offset_x < -SWIPE_THRESHOLD:
		AudioManager.play_swipe_sfx()
		_switch_character(current_index + 1, -1)
	else:
		card_tween = create_tween().set_parallel(true)
		card_tween.tween_property(hero_card, "position:x", 0.0, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		card_tween.tween_property(hero_card, "rotation_degrees", 0.0, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _on_start_pressed() -> void:
	if SceneManager.is_transitioning():
		return
	AudioManager.play_click_sfx()
	var char_id := str(characters[current_index]["id"])
	var cdata := GameDataManager.get_character_data(char_id)
	var start_card_id := str(cdata.get("start", "intro"))
	var initial_stats := GameDataManager.get_initial_stats(char_id)

	SaveManager.start_new_character_session(char_id, start_card_id, initial_stats)
	SceneManager.change_scene(GameConfig.SCENE_GAME)


func _on_back_pressed() -> void:
	if SceneManager.is_transitioning():
		return
	AudioManager.play_click_sfx()
	SceneManager.change_scene(GameConfig.SCENE_MENU)
