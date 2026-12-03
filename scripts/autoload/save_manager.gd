extends Node

var _data: Dictionary = {}


func _ready() -> void:
	GameConfig.ensure_directories()
	load_save()


func _default_save() -> Dictionary:
	return {
		"save_version": 1,
		"json_version": "",
		"settings": {
			"sound_enabled": true,
			"music_enabled": true,
			"offline_mode": false
		},
		"session": {
			"has_active_game": false,
			"character_id": "",
			"card_id": "",
			"steps_count": 0,
			"stats": {
				"popularity": 5.0,
				"power": 5.0,
				"security": 5.0,
				"wealth": 5.0
			}
		},
		"history": {
			"games_played": 0,
			"wins": 0,
			"losses": 0,
			"best_scores": {}
		}
	}


func load_save() -> void:
	_data = _default_save()
	if not FileAccess.file_exists(GameConfig.PLAYER_SAVE_PATH):
		save_to_disk()
		return

	var file := FileAccess.open_encrypted_with_pass(
		GameConfig.PLAYER_SAVE_PATH,
		FileAccess.READ,
		GameConfig.ENCRYPTION_PASS
	)
	if file == null:
		push_warning("SaveManager: Unable to decrypt player save, resetting to defaults.")
		save_to_disk()
		return

	var raw_text := file.get_as_text()
	file.close()

	var parsed = JSON.parse_string(raw_text)
	if typeof(parsed) == TYPE_DICTIONARY:
		_merge_defaults(_data, parsed)
	else:
		save_to_disk()


func _merge_defaults(target: Dictionary, source: Dictionary) -> void:
	for key in source.keys():
		if target.has(key) and typeof(target[key]) == TYPE_DICTIONARY and typeof(source[key]) == TYPE_DICTIONARY:
			_merge_defaults(target[key], source[key])
		else:
			target[key] = source[key]


func save_to_disk() -> bool:
	GameConfig.ensure_directories()
	var file := FileAccess.open_encrypted_with_pass(
		GameConfig.PLAYER_SAVE_PATH,
		FileAccess.WRITE,
		GameConfig.ENCRYPTION_PASS
	)
	if file == null:
		push_error("SaveManager: Failed to write encrypted save file.")
		return false

	file.store_string(JSON.stringify(_data))
	file.close()
	return true


func save_server_backup(raw_json_text: String) -> bool:
	GameConfig.ensure_directories()
	var file := FileAccess.open_encrypted_with_pass(
		GameConfig.SERVER_BACKUP_PATH,
		FileAccess.WRITE,
		GameConfig.ENCRYPTION_PASS
	)
	if file == null:
		push_error("SaveManager: Failed to write encrypted server backup.")
		return false

	file.store_string(raw_json_text)
	file.close()
	return true


func has_server_backup() -> bool:
	return FileAccess.file_exists(GameConfig.SERVER_BACKUP_PATH)


func load_server_backup() -> Dictionary:
	if not has_server_backup():
		return {"ok": false, "data": {}}

	var file := FileAccess.open_encrypted_with_pass(
		GameConfig.SERVER_BACKUP_PATH,
		FileAccess.READ,
		GameConfig.ENCRYPTION_PASS
	)
	if file == null:
		return {"ok": false, "data": {}}

	var raw_text := file.get_as_text()
	file.close()

	var parsed = JSON.parse_string(raw_text)
	if typeof(parsed) != TYPE_DICTIONARY:
		return {"ok": false, "data": {}}

	return {"ok": true, "data": parsed}


func is_sound_enabled() -> bool:
	return bool(_data["settings"].get("sound_enabled", true))


func set_sound_enabled(enabled: bool) -> void:
	_data["settings"]["sound_enabled"] = enabled
	save_to_disk()


func is_music_enabled() -> bool:
	return bool(_data["settings"].get("music_enabled", true))


func set_music_enabled(enabled: bool) -> void:
	_data["settings"]["music_enabled"] = enabled
	save_to_disk()


func is_offline_mode() -> bool:
	return bool(_data["settings"].get("offline_mode", false))


func set_offline_mode(enabled: bool) -> void:
	_data["settings"]["offline_mode"] = enabled
	save_to_disk()


func get_saved_json_version() -> String:
	return str(_data.get("json_version", ""))


func set_saved_json_version(ver: String) -> void:
	_data["json_version"] = ver
	save_to_disk()


func reset_session_for_new_json_version(new_json_version: String) -> void:
	_data["json_version"] = new_json_version
	_data["session"] = {
		"has_active_game": false,
		"character_id": "",
		"card_id": "",
		"steps_count": 0,
		"stats": {
			"popularity": 5.0,
			"power": 5.0,
			"security": 5.0,
			"wealth": 5.0
		}
	}
	save_to_disk()


func has_active_game() -> bool:
	var s: Dictionary = _data["session"]
	return bool(s.get("has_active_game", false)) and str(s.get("character_id", "")) != "" and str(s.get("card_id", "")) != ""


func get_session() -> Dictionary:
	return _data["session"].duplicate(true)


func start_new_character_session(character_id: String, start_card_id: String, initial_stats: Dictionary) -> void:
	_data["session"] = {
		"has_active_game": true,
		"character_id": character_id,
		"card_id": start_card_id,
		"steps_count": 0,
		"stats": initial_stats.duplicate(true)
	}
	save_to_disk()


func update_session_progress(card_id: String, stats: Dictionary, steps_count: int) -> void:
	_data["session"]["has_active_game"] = true
	_data["session"]["card_id"] = card_id
	_data["session"]["stats"] = stats.duplicate(true)
	_data["session"]["steps_count"] = steps_count
	save_to_disk()


func clear_active_session() -> void:
	_data["session"]["has_active_game"] = false
	_data["session"]["character_id"] = ""
	_data["session"]["card_id"] = ""
	_data["session"]["steps_count"] = 0
	save_to_disk()


func record_game_result(character_id: String, outcome: String, score: int) -> void:
	var hist: Dictionary = _data["history"]
	hist["games_played"] = int(hist.get("games_played", 0)) + 1
	if outcome == "win":
		hist["wins"] = int(hist.get("wins", 0)) + 1
	elif outcome == "lose":
		hist["losses"] = int(hist.get("losses", 0)) + 1

	var best_scores: Dictionary = hist.get("best_scores", {})
	var prev_best := int(best_scores.get(character_id, 0))
	if score > prev_best:
		best_scores[character_id] = score
	hist["best_scores"] = best_scores
	save_to_disk()


func get_best_score(character_id: String) -> int:
	var best_scores: Dictionary = _data["history"].get("best_scores", {})
	return int(best_scores.get(character_id, 0))
