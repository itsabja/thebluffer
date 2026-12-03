extends Node

const APP_VERSION := "1.0.0"
const API_URL := "https://cybarg.ir/game/api/game-data"
const ASSET_BASE_URL := "https://cybarg.ir/game/"
const CLIENT_KEY := "THE_GAMBLER_CLIENT_KEY_3746934_ABUL48"
const API_TIMEOUT := 20.0
const ASSET_TIMEOUT := 25.0

const SAVE_DIR := "user://data/"
const CACHE_ASSETS_DIR := "user://cache/assets/"
const SERVER_BACKUP_PATH := "user://data/server_cache.dat"
const PLAYER_SAVE_PATH := "user://data/player_save.dat"
const ASSET_MANIFEST_PATH := "user://data/asset_manifest.dat"

const ENCRYPTION_PASS := "BluffZan_Cybarg_2026_SecureKey_3746934"

const SCENE_START := "res://scenes/start.tscn"
const SCENE_ALARM := "res://scenes/alarm.tscn"
const SCENE_MENU := "res://scenes/menu.tscn"
const SCENE_SELECT := "res://scenes/select.tscn"
const SCENE_GAME := "res://scenes/game.tscn"
const SCENE_ENDING := "res://scenes/ending.tscn"

const FALLBACK_PORTRAIT_PATH := "res://assets/image/images.webp"

const FADE_BG_COLOR := Color(0.13333334, 0.09019608, 0.047058824, 1.0)


static func ensure_directories() -> void:
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)
	DirAccess.make_dir_recursive_absolute(CACHE_ASSETS_DIR)


static func to_persian_digits(input_text: String) -> String:
	var eng := ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]
	var per := ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"]
	var result := input_text
	for i in range(10):
		result = result.replace(eng[i], per[i])
	return result


static func is_app_version_compatible(server_version: String) -> bool:
	var clean_server := server_version.strip_edges()
	if clean_server == "":
		return true
	return clean_server == APP_VERSION
