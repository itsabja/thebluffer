extends Control

const MIN_SPLASH_TIME := 1.85

@onready var status_label: Label = %StatusLabel
@onready var version_label: Label = %VersionLabel
@onready var loading_fill: Panel = %LoadingFill
@onready var ambient_anim: AnimationPlayer = %AmbientAnim
@onready var anim_player: AnimationPlayer = %AnimationPlayer

var _elapsed := 0.0
var _boot_finished := false
var _boot_result := {}
var _transition_started := false


func _ready() -> void:
	version_label.text = "نسخه " + GameConfig.to_persian_digits(GameConfig.APP_VERSION)
	anim_player.play("scale")
	_run_boot_sequence()


func _process(delta: float) -> void:
	_elapsed += delta
	if _boot_finished and not _transition_started and _elapsed >= MIN_SPLASH_TIME:
		_transition_started = true
		_navigate_after_boot()


func _run_boot_sequence() -> void:
	await get_tree().create_timer(0.35).timeout
	if not is_inside_tree():
		return

	AssetManager.sync_progress.connect(_on_download_progress)
	_boot_result = await GameDataManager.initialize_game_data(_on_status_update)
	if AssetManager.sync_progress.is_connected(_on_download_progress):
		AssetManager.sync_progress.disconnect(_on_download_progress)

	if not is_inside_tree():
		return

	if _boot_result.get("status", "alarm") == "ok":
		_on_status_update("در حال ورود به بازی...")
		_show_full_bar()
	else:
		_on_status_update("بررسی وضعیت اتصال...")

	await get_tree().create_timer(0.20).timeout
	_boot_finished = true


func _on_status_update(text: String) -> void:
	if is_instance_valid(status_label):
		status_label.text = text


func _on_download_progress(completed: int, total: int, status_text: String) -> void:
	_on_status_update(status_text)
	if total > 0 and is_instance_valid(loading_fill):
		if ambient_anim.is_playing():
			ambient_anim.stop()
		status_label.modulate = Color(0.95, 0.88, 0.7, 1.0)
		var pct := clampf(float(completed) / float(total), 0.08, 1.0)
		loading_fill.position.x = 0.0
		var tw := create_tween()
		tw.tween_property(loading_fill, "size:x", 460.0 * pct, 0.22).set_trans(Tween.TRANS_SINE)


func _show_full_bar() -> void:
	if ambient_anim.is_playing():
		ambient_anim.stop()
	status_label.modulate = Color(0.95, 0.88, 0.7, 1.0)
	loading_fill.position.x = 0.0
	var tw := create_tween()
	tw.tween_property(loading_fill, "size:x", 460.0, 0.25).set_trans(Tween.TRANS_CUBIC)


func _navigate_after_boot() -> void:
	set_process(false)
	anim_player.play("fade")
	await get_tree().create_timer(0.28).timeout
	if not is_inside_tree():
		return

	if _boot_result.get("status", "alarm") == "ok":
		SceneManager.change_scene(GameConfig.SCENE_MENU, 0.18, 0.35)
	else:
		SceneManager.change_scene(GameConfig.SCENE_ALARM, 0.18, 0.35)
