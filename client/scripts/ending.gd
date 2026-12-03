extends Control

@onready var ending_card: PanelContainer = %EndingCard
@onready var status_badge_label: Label = %StatusBadgeLabel
@onready var character_name_label: Label = %CharacterNameLabel
@onready var ending_title_label: Label = %EndingTitleLabel
@onready var ending_image: TextureRect = %EndingImage
@onready var ending_text_label: Label = %EndingTextLabel

@onready var score_value_label: Label = %ScoreValueLabel
@onready var rank_badge_label: Label = %RankBadgeLabel
@onready var title_nickname_label: Label = %TitleNicknameLabel
@onready var best_score_label: Label = %BestScoreLabel

@onready var end_pop_bar: ProgressBar = %EndPopBar
@onready var end_pow_bar: ProgressBar = %EndPowBar
@onready var end_wea_bar: ProgressBar = %EndWeaBar
@onready var end_sec_bar: ProgressBar = %EndSecBar

@onready var end_pop_label: Label = %EndPopLabel
@onready var end_pow_label: Label = %EndPowLabel
@onready var end_wea_label: Label = %EndWeaLabel
@onready var end_sec_label: Label = %EndSecLabel

@onready var play_again_select_button: Button = %PlayAgainSelectButton
@onready var back_menu_button: Button = %BackMenuButton

var _target_score: int = 0


func _ready() -> void:
	play_again_select_button.pressed.connect(_on_play_again_pressed)
	back_menu_button.pressed.connect(_on_back_menu_pressed)

	_populate_ending_data()
	_play_entrance_and_count_up()


func _populate_ending_data() -> void:
	var ctx := GameDataManager.ending_context
	if ctx.is_empty():
		SceneManager.change_scene(GameConfig.SCENE_SELECT)
		return

	var char_id := str(ctx.get("character_id", ""))
	var outcome := str(ctx.get("outcome", "neutral"))
	_target_score = int(ctx.get("score", 50))
	var steps := int(ctx.get("steps_count", 0))
	var raw_stats = ctx.get("stats_100", {})
	var stats_100: Dictionary = raw_stats if typeof(raw_stats) == TYPE_DICTIONARY else {}

	character_name_label.text = str(ctx.get("character_name", ""))
	ending_title_label.text = str(ctx.get("title", "پایان بازی"))
	ending_text_label.text = str(ctx.get("text", ""))
	ending_image.texture = AssetManager.get_image_texture(str(ctx.get("image_key", "")))

	var music_key := str(ctx.get("music_key", ""))
	if music_key != "":
		AudioManager.play_card_music(music_key)

	var badge_style := status_badge_label.get_theme_stylebox("normal").duplicate() as StyleBoxFlat
	match outcome:
		"win":
			status_badge_label.text = "پایان پیروزمندانه"
			badge_style.bg_color = Color(0.20, 0.45, 0.04, 1.0)
			ending_title_label.add_theme_color_override("font_color", Color(0.68, 0.96, 0.48, 1.0))
		"lose":
			status_badge_label.text = "سقوط و شکست"
			badge_style.bg_color = Color(0.55, 0.03, 0.12, 1.0)
			ending_title_label.add_theme_color_override("font_color", Color(1.0, 0.56, 0.54, 1.0))
		_:
			status_badge_label.text = "پایان فصل"
			badge_style.bg_color = Color(0.45, 0.33, 0.12, 1.0)
	status_badge_label.add_theme_stylebox_override("normal", badge_style)

	var rank_info := _compute_rank(_target_score, outcome)
	rank_badge_label.text = "رتبه " + str(rank_info["rank"])
	rank_badge_label.add_theme_color_override("font_color", rank_info["color"])
	title_nickname_label.text = "لقب: " + str(rank_info["nickname"])

	var best := SaveManager.get_best_score(char_id)
	best_score_label.text = "تعداد تصمیم‌ها: %s   •   بهترین نمره با این شخصیت: %s" % [
		GameConfig.to_persian_digits(str(steps)),
		GameConfig.to_persian_digits(str(best))
	]

	end_pop_bar.value = 0.0
	end_pow_bar.value = 0.0
	end_wea_bar.value = 0.0
	end_sec_bar.value = 0.0

	end_pop_label.text = GameConfig.to_persian_digits(str(int(stats_100.get("popularity", 50))))
	end_pow_label.text = GameConfig.to_persian_digits(str(int(stats_100.get("power", 50))))
	end_wea_label.text = GameConfig.to_persian_digits(str(int(stats_100.get("wealth", 50))))
	end_sec_label.text = GameConfig.to_persian_digits(str(int(stats_100.get("security", 50))))


func _compute_rank(score: int, outcome: String) -> Dictionary:
	if outcome == "win" and score >= 90:
		return {"rank": "S", "nickname": "اسطوره بی‌رقیب بلوف", "color": Color(1.0, 0.86, 0.25, 1.0)}
	elif score >= 76:
		return {"rank": "A", "nickname": "سیاستمدار کارکشته", "color": Color(0.42, 0.94, 0.40, 1.0)}
	elif score >= 58:
		return {"rank": "B", "nickname": "بلوف‌زن ریسک‌پذیر", "color": Color(0.55, 0.85, 0.95, 1.0)}
	elif score >= 38:
		return {"rank": "C", "nickname": "بازیگر محتاط", "color": Color(0.95, 0.72, 0.30, 1.0)}
	else:
		return {"rank": "D", "nickname": "لو رفته در صحنه", "color": Color(0.96, 0.36, 0.36, 1.0)}


func _play_entrance_and_count_up() -> void:
	var ctx := GameDataManager.ending_context
	var raw_stats = ctx.get("stats_100", {})
	var stats_100: Dictionary = raw_stats if typeof(raw_stats) == TYPE_DICTIONARY else {}

	ending_card.modulate.a = 0.0
	ending_card.scale = Vector2(0.93, 0.93)
	await get_tree().process_frame
	if not is_inside_tree():
		return

	ending_card.pivot_offset = ending_card.size * 0.5
	var tw := create_tween().set_parallel(true)
	tw.tween_property(ending_card, "modulate:a", 1.0, 0.35).set_trans(Tween.TRANS_SINE)
	tw.tween_property(ending_card, "scale", Vector2.ONE, 0.42).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

	tw.tween_method(func(v: float) -> void:
		score_value_label.text = "نمره: %s از ۱۰۰" % GameConfig.to_persian_digits(str(roundi(v))),
		0.0, float(_target_score), 0.95
	).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)

	tw.tween_property(end_pop_bar, "value", float(stats_100.get("popularity", 50)), 0.7).set_trans(Tween.TRANS_CUBIC)
	tw.tween_property(end_pow_bar, "value", float(stats_100.get("power", 50)), 0.7).set_trans(Tween.TRANS_CUBIC)
	tw.tween_property(end_wea_bar, "value", float(stats_100.get("wealth", 50)), 0.7).set_trans(Tween.TRANS_CUBIC)
	tw.tween_property(end_sec_bar, "value", float(stats_100.get("security", 50)), 0.7).set_trans(Tween.TRANS_CUBIC)


func _on_play_again_pressed() -> void:
	if SceneManager.is_transitioning():
		return
	AudioManager.play_click_sfx()
	AudioManager.restore_menu_bgm()
	SceneManager.change_scene(GameConfig.SCENE_SELECT)


func _on_back_menu_pressed() -> void:
	if SceneManager.is_transitioning():
		return
	AudioManager.play_click_sfx()
	AudioManager.restore_menu_bgm()
	SceneManager.change_scene(GameConfig.SCENE_MENU)
