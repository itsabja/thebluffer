extends Node

var _api: ApiClient
var game_data: Dictionary = {}
var alarm_info: Dictionary = {}
var ending_context: Dictionary = {}
var is_running_offline: bool = false

const STAT_KEYS := ["popularity", "power", "wealth", "security"]

const CHARACTER_PRESETS := {
	"trump": {
		"short_name": "ترامپ",
		"full_name": "دونالد ترامپ",
		"tagline": "لاشخور قدرت؛ همیشه در کمین یک معامله پرسود",
		"portrait_path": "res://assets/image/Trump.jpg",
		"preview_stats": {"popularity": 55, "power": 65, "wealth": 85, "security": 45}
	},
	"netanyahu": {
		"short_name": "نتانیاهو",
		"full_name": "بنیامین نتانیاهو",
		"tagline": "خون‌خوار جنگ‌طلب؛ سیاست‌مداری که بحران را فرصتی برای بقا می‌بیند",
		"portrait_path": "res://assets/image/Netanyahu.jpg",
		"preview_stats": {"popularity": 35, "power": 70, "wealth": 55, "security": 80}
	},
	"bolton": {
		"short_name": "بولتون",
		"full_name": "جان بولتون",
		"tagline": "جنگ‌طلب تمام‌عیار؛ دیپلماتی با چهره‌ای همیشه آماده برای جنگ",
		"portrait_path": "res://assets/image/JohnBolton.jpg",
		"preview_stats": {"popularity": 40, "power": 75, "wealth": 50, "security": 75}
	}
}

func _ready() -> void:
	_api = ApiClient.new()
	add_child(_api)


func _as_dict(val) -> Dictionary:
	return val if typeof(val) == TYPE_DICTIONARY else {}


func _as_array(val) -> Array:
	return val if typeof(val) == TYPE_ARRAY else []


func initialize_game_data(progress_cb: Callable = Callable()) -> Dictionary:
	alarm_info.clear()

	if SaveManager.is_offline_mode():
		if progress_cb.is_valid():
			progress_cb.call("حالت آفلاین فعال است؛ در حال بارگذاری اطلاعات ذخیره شده...")
		return _load_from_offline_backup(true)

	if progress_cb.is_valid():
		progress_cb.call("در حال اتصال به سرور...")

	var resp: Dictionary = _as_dict(await _api.fetch_json())
	if not bool(resp.get("ok", false)):
		print("[GameDataManager] fetch_json failed: ", resp.get("error", ""))
		if SaveManager.has_server_backup():
			if progress_cb.is_valid():
				progress_cb.call("اتصال برقرار نشد؛ ورود هوشمند با نسخه ذخیره شده...")
			var offline_res := _load_from_offline_backup(false)
			return offline_res

		var err_str := str(resp.get("error", ""))
		var is_server_reply := err_str.contains("پاسخ ناموفق") or err_str.contains("ساختار معتبر")
		alarm_info = {
			"type": "download_failed" if is_server_reply else "no_internet",
			"title": "خطا در پاسخ سرور" if is_server_reply else "اتصال به اینترنت برقرار نیست",
			"message": "سرور پاسخ معتبری ارسال نکرد. بررسی کنید فایل game_data.json در پنل مدیریت به درستی ذخیره شده باشد." if is_server_reply else "برای اولین ورود به بازی «بلوف زن»، دریافت اطلاعات، تصاویر و موسیقی‌ها از سرور ضروری است. پس از دریافت اولیه، می‌توانید بازی را به صورت آفلاین هم تجربه کنید.",
			"detail": err_str,
			"can_disable_offline": false,
			"update_url": ""
		}
		return {"status": "alarm", "mode": "error"}

	var parsed: Dictionary = _as_dict(resp.get("data", {}))
	var raw_text: String = str(resp.get("raw_text", ""))

	var server_game_version := str(parsed.get("game_version", ""))
	if not GameConfig.is_app_version_compatible(server_game_version):
		alarm_info = {
			"type": "update_required",
			"title": "بروزرسانی نسخه جدید",
			"message": "نسخه فعلی برنامه (%s) قدیمی شده است. برای ادامه و دسترسی به جدیدترین کارت‌ها و رویدادها، لطفاً بازی را به نسخه %s بروزرسانی کنید." % [
				GameConfig.to_persian_digits(GameConfig.APP_VERSION),
				GameConfig.to_persian_digits(server_game_version)
			],
			"detail": "",
			"can_disable_offline": false,
			"update_url": str(parsed.get("update_url", "https://myket.ir/ir.thebluffer"))
		}
		return {"status": "alarm", "mode": "update"}

	var server_json_version := str(parsed.get("json_version", ""))
	var saved_json_version := SaveManager.get_saved_json_version()
	if server_json_version != "" and server_json_version != saved_json_version:
		SaveManager.reset_session_for_new_json_version(server_json_version)

	SaveManager.save_server_backup(raw_text)
	game_data = parsed
	is_running_offline = false

	var assets_dict: Dictionary = _as_dict(parsed.get("assets", {}))
	var base_override := str(parsed.get("asset_base_url", ""))

	var on_asset_progress := func(_done: int, _tot: int, txt: String) -> void:
		if progress_cb.is_valid():
			progress_cb.call(txt)

	AssetManager.sync_progress.connect(on_asset_progress)
	var sync_res: Dictionary = _as_dict(await AssetManager.sync_assets(assets_dict, base_override))
	if AssetManager.sync_progress.is_connected(on_asset_progress):
		AssetManager.sync_progress.disconnect(on_asset_progress)

	if not bool(sync_res.get("ok", false)):
		if not AssetManager.verify_offline_assets(assets_dict):
			alarm_info = {
				"type": "download_failed",
				"title": "اختلال در دانلود فایل‌های بازی",
				"message": "برخی از تصاویر یا موسیقی‌های بازی به طور کامل دریافت نشدند. لطفاً اتصال اینترنت خود را بررسی کرده و دوباره تلاش کنید.",
				"detail": str(sync_res.get("error", "")),
				"can_disable_offline": false,
				"update_url": ""
			}
			return {"status": "alarm", "mode": "error"}

	return {"status": "ok", "mode": "online"}


func _load_from_offline_backup(from_setting: bool) -> Dictionary:
	var backup: Dictionary = _as_dict(SaveManager.load_server_backup())
	if not bool(backup.get("ok", false)):
		alarm_info = {
			"type": "no_internet",
			"title": "نیاز به دریافت اولیه اطلاعات",
			"message": "حالت آفلاین فعال است اما هنوز فایل‌های بازی دانلود نشده‌اند. برای بار اول باید به اینترنت متصل شوید و اطلاعات را دریافت کنید.",
			"detail": "",
			"can_disable_offline": from_setting,
			"update_url": ""
		}
		return {"status": "alarm", "mode": "error"}

	var parsed: Dictionary = _as_dict(backup.get("data", {}))
	var server_game_version := str(parsed.get("game_version", ""))
	if not GameConfig.is_app_version_compatible(server_game_version):
		alarm_info = {
			"type": "update_required",
			"title": "بروزرسانی نسخه جدید",
			"message": "نسخه فعلی برنامه (%s) با داده‌های بازی (%s) سازگار نیست. لطفاً بازی را بروزرسانی کنید." % [
				GameConfig.to_persian_digits(GameConfig.APP_VERSION),
				GameConfig.to_persian_digits(server_game_version)
			],
			"detail": "",
			"can_disable_offline": false,
			"update_url": str(parsed.get("update_url", "https://myket.ir/ir.thebluffer"))
		}
		return {"status": "alarm", "mode": "update"}

	var backup_json_version := str(parsed.get("json_version", ""))
	if backup_json_version != "" and backup_json_version != SaveManager.get_saved_json_version():
		SaveManager.reset_session_for_new_json_version(backup_json_version)

	var assets_dict: Dictionary = _as_dict(parsed.get("assets", {}))
	if not AssetManager.verify_offline_assets(assets_dict):
		alarm_info = {
			"type": "no_internet",
			"title": "فایل‌های بازی کامل نیستند",
			"message": "بخشی از فایل‌های صوتی یا تصویری بازی روی دستگاه یافت نشد. لطفاً یک بار با اینترنت وارد شوید تا فایل‌های ناقص دریافت شوند.",
			"detail": "",
			"can_disable_offline": from_setting,
			"update_url": ""
		}
		return {"status": "alarm", "mode": "error"}

	game_data = parsed
	is_running_offline = true
	return {"status": "ok", "mode": "offline"}



func get_menu_data() -> Dictionary:
	return _as_dict(game_data.get("menu", {}))


func get_characters_dict() -> Dictionary:
	return _as_dict(game_data.get("characters", {}))


func get_character_data(char_id: String) -> Dictionary:
	return _as_dict(get_characters_dict().get(char_id, {}))


func get_card_data(char_id: String, card_id: String) -> Dictionary:
	var c := get_character_data(char_id)
	var cards := _as_dict(c.get("cards", {}))
	return _as_dict(cards.get(card_id, {}))


func get_characters_list() -> Array[Dictionary]:
	var chars := get_characters_dict()
	var preferred_order := ["trump", "netanyahu", "bolton"]
	var ordered_ids: Array[String] = []
	
	for pid in preferred_order:
		if chars.has(pid):
			ordered_ids.append(pid)
	for any_id in chars.keys():
		var sid := str(any_id)
		if not ordered_ids.has(sid):
			ordered_ids.append(sid)

	var list: Array[Dictionary] = []
	for cid in ordered_ids:
		var cdata := _as_dict(chars.get(cid, {}))
		var preset := _as_dict(CHARACTER_PRESETS.get(cid, {}))
		var start_id := str(cdata.get("start", "intro"))
		var cards := _as_dict(cdata.get("cards", {}))
		var start_card := _as_dict(cards.get(start_id, {}))

		var image_key := str(cdata.get("avatar", cdata.get("image", start_card.get("image", ""))))
		var portrait_path := str(cdata.get("portrait_path", preset.get("portrait_path", "")))
		var short_name := str(cdata.get("name", preset.get("short_name", cid)))
		var full_name := str(cdata.get("full_name", preset.get("full_name", short_name)))
		var tagline := str(cdata.get("tagline", cdata.get("description", preset.get("tagline", "تصمیم‌های حساس • مدیریت ۴ شاخص کلیدی"))))
		var json_preview := _as_dict(cdata.get("preview_stats", {}))
		var preset_preview := _as_dict(preset.get("preview_stats", {"popularity": 50, "power": 50, "wealth": 50, "security": 50}))
		var preview_stats := json_preview if not json_preview.is_empty() else preset_preview

		list.append({
			"id": cid,
			"short_name": short_name,
			"name": full_name,
			"tagline": tagline,
			"image_key": image_key,
			"portrait_path": portrait_path,
			"stats": preview_stats
		})

	return list



func detect_stat_scale_max(char_id: String) -> float:
	var c := get_character_data(char_id)
	var max_val := 0.0

	var conditions := _as_array(c.get("conditions", []))
	for raw_cond in conditions:
		var cond := _as_dict(raw_cond)
		var when_node := _as_dict(cond.get("when", {}))
		for raw_rule in _as_array(when_node.get("rules", [])):
			var rule := _as_dict(raw_rule)
			max_val = maxf(max_val, absf(float(rule.get("value", 0))))

	var cards := _as_dict(c.get("cards", {}))
	for raw_card in cards.values():
		var card := _as_dict(raw_card)
		if card.is_empty():
			continue
		if card.has("button"):
			var b := _as_dict(card.get("button", {}))
			max_val = maxf(max_val, _max_effect_abs(_as_dict(b.get("effects", {}))))
		if card.has("buttons"):
			var btns := _as_dict(card.get("buttons", {}))
			for raw_btn in btns.values():
				var btn := _as_dict(raw_btn)
				if not btn.is_empty():
					max_val = maxf(max_val, _max_effect_abs(_as_dict(btn.get("effects", {}))))

	if max_val > 15.0:
		return 100.0
	return 10.0


func _max_effect_abs(effects: Dictionary) -> float:
	var m := 0.0
	for v in effects.values():
		m = maxf(m, absf(float(v)))
	return m


func get_initial_stats(char_id: String) -> Dictionary:
	var scale_max := detect_stat_scale_max(char_id)
	var half := scale_max * 0.5
	var c := get_character_data(char_id)
	var preset := _as_dict(CHARACTER_PRESETS.get(char_id, {}))

	var custom_init := _as_dict(c.get("initial_stats", {}))
	var json_preview := _as_dict(c.get("preview_stats", {}))
	var preset_preview := _as_dict(preset.get("preview_stats", {}))
	var preview_stats := json_preview if not json_preview.is_empty() else preset_preview

	var out := {}
	for k in STAT_KEYS:
		if custom_init.has(k):
			out[k] = clampf(float(custom_init[k]), 0.0, scale_max)
		elif preview_stats.has(k):
			var pct := clampf(float(preview_stats[k]) / 100.0, 0.0, 1.0)
			out[k] = pct * scale_max
		else:
			out[k] = half
	return out


func preview_effects_on_stats(char_id: String, raw_current_stats, raw_effects) -> Dictionary:
	var current_stats := _as_dict(raw_current_stats)
	var effects := _as_dict(raw_effects)
	var scale_max := detect_stat_scale_max(char_id)
	var next_stats := current_stats.duplicate(true)
	var deltas := {}

	for k in STAT_KEYS:
		var old_v := float(current_stats.get(k, scale_max * 0.5))
		var new_v := old_v

		if effects.has(k):
			var raw = effects[k]
			if typeof(raw) == TYPE_STRING:
				var s := str(raw).strip_edges()
				if s.begins_with("+") or s.begins_with("-"):
					new_v = old_v + float(s)
				else:
					new_v = float(s)
			else:
				new_v = float(raw)

		new_v = clampf(new_v, 0.0, scale_max)
		next_stats[k] = new_v
		deltas[k] = new_v - old_v

	return {"next_stats": next_stats, "deltas": deltas}


func evaluate_conditions(char_id: String, raw_stats) -> String:
	var stats := _as_dict(raw_stats)
	var c := get_character_data(char_id)
	var conditions := _as_array(c.get("conditions", []))
	for raw_cond in conditions:
		var cond := _as_dict(raw_cond)
		if cond.is_empty():
			continue
		var when_node := _as_dict(cond.get("when", {}))
		if _evaluate_when_node(when_node, stats):
			return str(cond.get("goto", ""))
	return ""


func _evaluate_when_node(when_node: Dictionary, stats: Dictionary) -> bool:
	var op := str(when_node.get("op", "and")).to_lower()
	var rules := _as_array(when_node.get("rules", []))
	if rules.is_empty():
		return false

	if op == "or":
		for raw_rule in rules:
			if _evaluate_single_rule(_as_dict(raw_rule), stats):
				return true
		return false
	elif op == "not":
		for raw_rule in rules:
			if _evaluate_single_rule(_as_dict(raw_rule), stats):
				return false
		return true
	else:
		for raw_rule in rules:
			if not _evaluate_single_rule(_as_dict(raw_rule), stats):
				return false
		return true


func _evaluate_single_rule(rule: Dictionary, stats: Dictionary) -> bool:
	if rule.has("op") and rule.has("rules"):
		return _evaluate_when_node(rule, stats)

	var stat_name := str(rule.get("stat", ""))
	var cmp := str(rule.get("cmp", "==")).strip_edges()
	var target := float(rule.get("value", 0.0))
	var actual := float(stats.get(stat_name, 0.0))

	match cmp:
		"<=":
			return actual <= target
		">=":
			return actual >= target
		"<":
			return actual < target
		">":
			return actual > target
		"==", "=":
			return is_equal_approx(actual, target)
		"!=":
			return not is_equal_approx(actual, target)
	return false


func is_ending_card(char_id: String, card_id: String, from_condition: bool = false) -> bool:
	if card_id == "":
		return true
	if from_condition:
		return true

	var lower_id := card_id.to_lower()
	if lower_id.begins_with("ending") or lower_id.contains("_end") or lower_id.ends_with("_win") or lower_id.ends_with("_lose"):
		return true

	var cdata := get_character_data(char_id)
	var cards := _as_dict(cdata.get("cards", {}))
	if not cards.has(card_id):
		return true

	var start_id := str(cdata.get("start", "intro"))
	var card := _as_dict(cards.get(card_id, {}))
	var ctype := str(card.get("type", "auto"))

	if ctype == "auto":
		var g := str(card.get("goto", ""))
		if g == "" or not cards.has(g) or (card_id != start_id and g == start_id):
			return true
	elif ctype == "single_button":
		var btn := _as_dict(card.get("button", {}))
		var g := str(btn.get("goto", ""))
		if g == "" or not cards.has(g) or (card_id != start_id and g == start_id):
			return true
	elif ctype == "two_button":
		var btns := _as_dict(card.get("buttons", {}))
		var left_g := str(_as_dict(btns.get("left", {})).get("goto", ""))
		var right_g := str(_as_dict(btns.get("right", {})).get("goto", ""))
		if (left_g == "" or not cards.has(left_g)) and (right_g == "" or not cards.has(right_g)):
			return true

	return false


func build_ending_context(char_id: String, ending_card_id: String, raw_final_stats, steps_count: int) -> Dictionary:
	var final_stats := _as_dict(raw_final_stats)
	var cdata := get_character_data(char_id)
	var card := get_card_data(char_id, ending_card_id)
	var scale_max := detect_stat_scale_max(char_id)

	var lower_id := ending_card_id.to_lower()
	var outcome := "neutral"
	if lower_id.contains("win"):
		outcome = "win"
	elif lower_id.contains("lose") or lower_id.contains("fail"):
		outcome = "lose"
	else:
		var any_zero := false
		for k in STAT_KEYS:
			if float(final_stats.get(k, 0.0)) <= 0.0:
				any_zero = true
				break
		if any_zero:
			outcome = "lose"

	var stats_100 := {}
	var sum_100 := 0.0
	for k in STAT_KEYS:
		var pct := clampf(float(final_stats.get(k, 0.0)) / scale_max, 0.0, 1.0)
		var val_100 := roundi(pct * 100.0)
		stats_100[k] = val_100
		sum_100 += float(val_100)

	var avg_100 := sum_100 / 4.0
	var outcome_bonus := 30.0 if outcome == "win" else (16.0 if outcome == "neutral" else 4.0)
	var steps_bonus := minf(float(steps_count) * 2.5, 15.0)
	var score := clampi(roundi(avg_100 * 0.55 + outcome_bonus + steps_bonus), 12, 100)
	if outcome == "lose":
		score = mini(score, 58)
	elif outcome == "win":
		score = maxi(score, 68)

	var char_name := str(cdata.get("name", char_id))
	var preset := _as_dict(CHARACTER_PRESETS.get(char_id, {}))
	var full_char_name := str(preset.get("full_name", char_name))

	var default_title := "پایان بازی"
	if outcome == "win":
		default_title = "پیروزی " + char_name
	elif outcome == "lose":
		default_title = "شکست " + char_name

	ending_context = {
		"character_id": char_id,
		"character_name": full_char_name,
		"card_id": ending_card_id,
		"outcome": outcome,
		"title": str(card.get("title", default_title)),
		"text": str(card.get("text", "سرنوشت این دوره از بازی رقم خورد.")),
		"image_key": str(card.get("image", "win" if outcome == "win" else "lose")),
		"music_key": str(card.get("music", "win" if outcome == "win" else "sad")),
		"stats_100": stats_100,
		"steps_count": steps_count,
		"score": score
	}
	return ending_context
