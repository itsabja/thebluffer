extends Control

@onready var alarm_card: PanelContainer = %AlarmCard
@onready var badge_label: Label = %BadgeLabel
@onready var title_label: Label = %TitleLabel
@onready var message_label: Label = %MessageLabel
@onready var detail_label: Label = %DetailLabel

@onready var primary_button: Button = %PrimaryButton
@onready var secondary_button: Button = %SecondaryButton
@onready var exit_button: Button = %ExitButton

var _alarm_type: String = "no_internet"
var _update_url: String = ""
var _can_disable_offline: bool = false


func _ready() -> void:
	var info := GameDataManager.alarm_info
	_alarm_type = str(info.get("type", "no_internet"))
	_update_url = str(info.get("update_url", ""))
	_can_disable_offline = bool(info.get("can_disable_offline", false))

	title_label.text = str(info.get("title", "خطای اتصال"))
	message_label.text = str(info.get("message", "لطفاً وضعیت اتصال خود را بررسی کنید و دوباره تلاش کنید."))

	var detail := str(info.get("detail", "")).strip_edges()
	if detail != "":
		detail_label.text = detail
		detail_label.visible = true
	else:
		detail_label.visible = false

	_configure_buttons()
	primary_button.pressed.connect(_on_primary_pressed)
	secondary_button.pressed.connect(_on_secondary_pressed)
	exit_button.pressed.connect(_on_exit_pressed)

	_play_entrance_animation()


func _configure_buttons() -> void:
	match _alarm_type:
		"update_required":
			badge_label.text = "نیاز به بروزرسانی"
			primary_button.text = "دریافت نسخه جدید"
			secondary_button.text = "بررسی مجدد نسخه"
			secondary_button.visible = true
		"download_failed":
			badge_label.text = "خطای دریافت فایل‌ها"
			primary_button.text = "تلاش مجدد برای دریافت"
			secondary_button.visible = false
		_:
			badge_label.text = "نیاز به اینترنت"
			if _can_disable_offline:
				primary_button.text = "خروج از حالت آفلاین و اتصال"
			else:
				primary_button.text = "تلاش مجدد برای اتصال"
			secondary_button.visible = false


func _play_entrance_animation() -> void:
	alarm_card.pivot_offset = alarm_card.size * 0.5
	alarm_card.scale = Vector2(0.92, 0.92)
	alarm_card.modulate.a = 0.0
	await get_tree().process_frame
	if not is_inside_tree():
		return
	alarm_card.pivot_offset = alarm_card.size * 0.5
	var tw := create_tween().set_parallel(true)
	tw.tween_property(alarm_card, "scale", Vector2.ONE, 0.38).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(alarm_card, "modulate:a", 1.0, 0.28)


func _on_primary_pressed() -> void:
	AudioManager.play_click_sfx()
	if _alarm_type == "update_required":
		if _update_url != "":
			OS.shell_open(_update_url)
		return

	if _can_disable_offline:
		SaveManager.set_offline_mode(false)
	SceneManager.change_scene(GameConfig.SCENE_START)


func _on_secondary_pressed() -> void:
	AudioManager.play_click_sfx()
	SceneManager.change_scene(GameConfig.SCENE_START)


func _on_exit_pressed() -> void:
	AudioManager.play_click_sfx()
	get_tree().quit()
