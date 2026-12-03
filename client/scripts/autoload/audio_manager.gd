extends Node

const BGM_NORMAL_DB := 0.0
const BGM_DUCKED_DB := -16.0
const MUTED_DB := -80.0

var _bgm_player: AudioStreamPlayer
var _card_player: AudioStreamPlayer
var _sfx_player: AudioStreamPlayer

var _bgm_tween: Tween
var _card_tween: Tween

var _current_bgm_key: String = ""
var _bgm_started: bool = false
var _is_ducked: bool = false

var _sfx_click: AudioStreamWAV
var _sfx_swipe: AudioStreamWAV


func _ready() -> void:
	var master_idx: int = AudioServer.get_bus_index(&"Master")
	if master_idx >= 0:
		AudioServer.set_bus_mute(master_idx, false)
		if AudioServer.get_bus_volume_db(master_idx) < -20.0:
			AudioServer.set_bus_volume_db(master_idx, 0.0)

	_bgm_player = AudioStreamPlayer.new()
	_bgm_player.bus = &"Master"
	_bgm_player.volume_db = BGM_NORMAL_DB
	add_child(_bgm_player)

	_card_player = AudioStreamPlayer.new()
	_card_player.bus = &"Master"
	_card_player.volume_db = 0.0
	_card_player.finished.connect(_on_card_music_finished)
	add_child(_card_player)

	_sfx_player = AudioStreamPlayer.new()
	_sfx_player.bus = &"Master"
	_sfx_player.volume_db = -6.0
	add_child(_sfx_player)

	_generate_procedural_sfx()
	apply_settings()


func apply_settings() -> void:
	var music_on: bool = bool(SaveManager.is_music_enabled())
	if not music_on:
		if _bgm_tween and _bgm_tween.is_valid():
			_bgm_tween.kill()
		if _card_tween and _card_tween.is_valid():
			_card_tween.kill()
		_bgm_player.stop()
		_card_player.stop()
		_is_ducked = false
	else:
		if _bgm_started and not _bgm_player.playing:
			start_menu_bgm(_current_bgm_key)


func start_menu_bgm(music_key: String = "") -> void:
	var key: String = music_key
	if key == "":
		var raw_menu = GameDataManager.get_menu_data()
		var menu_data: Dictionary = raw_menu if typeof(raw_menu) == TYPE_DICTIONARY else {}
		key = str(menu_data.get("music", "menu"))

	_current_bgm_key = key
	_bgm_started = true

	if not bool(SaveManager.is_music_enabled()):
		print("[AudioManager] Music disabled in settings.")
		return

	var stream: AudioStream = AssetManager.get_music_stream(key)
	if stream == null:
		push_warning("[AudioManager] Could not load menu music stream for key: " + key)
		return

	_set_stream_loop(stream, true)

	if _bgm_player.stream == stream and _bgm_player.playing:
		if not _is_ducked:
			_tween_bgm_volume(BGM_NORMAL_DB, 0.4)
		return

	print("[AudioManager] Playing menu BGM: ", key, " | length=", snappedf(stream.get_length(), 0.1), "s")
	_bgm_player.stream = stream
	_bgm_player.volume_db = -6.0
	_bgm_player.play()
	_tween_bgm_volume(BGM_DUCKED_DB if _is_ducked else BGM_NORMAL_DB, 0.45)

	get_tree().create_timer(0.8).timeout.connect(func() -> void:
		if not is_inside_tree():
			return
		var peak: float = AudioServer.get_bus_peak_volume_left_db(0, 0)
		print("[AudioManager] Check -> playing=", _bgm_player.playing,
			" | pos=", snappedf(_bgm_player.get_playback_position(), 0.01), "s",
			" | vol_db=", snappedf(_bgm_player.volume_db, 0.1),
			" | bus_mute=", AudioServer.is_bus_mute(0),
			" | peak_db=", snappedf(peak, 0.1),
			" | device=", AudioServer.output_device)
	)


func play_card_music(music_key: String) -> void:
	if music_key == "" or music_key == _current_bgm_key:
		restore_menu_bgm()
		return

	if not bool(SaveManager.is_music_enabled()):
		return

	var stream: AudioStream = AssetManager.get_music_stream(music_key)
	if stream == null:
		push_warning("[AudioManager] Could not load card music stream for key: " + music_key)
		restore_menu_bgm()
		return

	_set_stream_loop(stream, false)

	_is_ducked = true
	if _bgm_player.playing:
		_tween_bgm_volume(BGM_DUCKED_DB, 0.35)

	if _card_tween and _card_tween.is_valid():
		_card_tween.kill()

	print("[AudioManager] Playing card music: ", music_key, " | length=", snappedf(stream.get_length(), 0.1), "s")
	_card_player.stop()
	_card_player.stream = stream
	_card_player.volume_db = -6.0
	_card_player.play()

	_card_tween = create_tween()
	_card_tween.tween_property(_card_player, "volume_db", 0.0, 0.25).set_trans(Tween.TRANS_SINE)


func restore_menu_bgm() -> void:
	if _card_player.playing:
		if _card_tween and _card_tween.is_valid():
			_card_tween.kill()
		_card_tween = create_tween()
		_card_tween.tween_property(_card_player, "volume_db", MUTED_DB, 0.28)
		_card_tween.tween_callback(_card_player.stop)

	_is_ducked = false
	if bool(SaveManager.is_music_enabled()):
		if _bgm_player.playing:
			_tween_bgm_volume(BGM_NORMAL_DB, 0.5)
		elif _bgm_started:
			start_menu_bgm(_current_bgm_key)


func _on_card_music_finished() -> void:
	_is_ducked = false
	if bool(SaveManager.is_music_enabled()) and _bgm_player.playing:
		_tween_bgm_volume(BGM_NORMAL_DB, 0.65)


func _tween_bgm_volume(target_db: float, duration: float) -> void:
	if _bgm_tween and _bgm_tween.is_valid():
		_bgm_tween.kill()
	_bgm_tween = create_tween()
	_bgm_tween.tween_property(_bgm_player, "volume_db", target_db, duration).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)


func _set_stream_loop(stream: AudioStream, enable: bool) -> void:
	if stream is AudioStreamMP3:
		stream.loop = enable
	elif stream is AudioStreamOggVorbis:
		stream.loop = enable
	elif stream is AudioStreamWAV:
		stream.loop_mode = AudioStreamWAV.LOOP_FORWARD if enable else AudioStreamWAV.LOOP_DISABLED


func play_click_sfx() -> void:
	if not bool(SaveManager.is_sound_enabled()) or _sfx_click == null:
		return
	_sfx_player.stream = _sfx_click
	_sfx_player.volume_db = -9.0
	_sfx_player.play()


func play_swipe_sfx() -> void:
	if not bool(SaveManager.is_sound_enabled()) or _sfx_swipe == null:
		return
	_sfx_player.stream = _sfx_swipe
	_sfx_player.volume_db = -11.0
	_sfx_player.play()


func _generate_procedural_sfx() -> void:
	var rate: int = 22050

	var click_samples: int = int(rate * 0.045)
	var click_data: PackedByteArray = PackedByteArray()
	click_data.resize(click_samples * 2)
	for i in range(click_samples):
		var t: float = float(i) / float(rate)
		var env: float = exp(-t * 90.0)
		var sample: float = sin(TAU * 420.0 * t) * 0.5 + sin(TAU * 840.0 * t) * 0.25
		var s16: int = int(clampf(sample * env * 0.45, -1.0, 1.0) * 32767.0)
		click_data.encode_s16(i * 2, s16)
	_sfx_click = AudioStreamWAV.new()
	_sfx_click.format = AudioStreamWAV.FORMAT_16_BITS
	_sfx_click.mix_rate = rate
	_sfx_click.data = click_data

	var swipe_samples: int = int(rate * 0.11)
	var swipe_data: PackedByteArray = PackedByteArray()
	swipe_data.resize(swipe_samples * 2)
	for i in range(swipe_samples):
		var t: float = float(i) / float(rate)
		var norm: float = float(i) / float(swipe_samples)
		var env: float = sin(norm * PI) * (1.0 - norm * 0.4)
		var freq: float = lerpf(210.0, 390.0, norm)
		var sample: float = sin(TAU * freq * t) * 0.3 + randf_range(-0.18, 0.18)
		var s16: int = int(clampf(sample * env * 0.35, -1.0, 1.0) * 32767.0)
		swipe_data.encode_s16(i * 2, s16)
	_sfx_swipe = AudioStreamWAV.new()
	_sfx_swipe.format = AudioStreamWAV.FORMAT_16_BITS
	_sfx_swipe.mix_rate = rate
	_sfx_swipe.data = swipe_data
