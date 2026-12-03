extends Node

signal sync_progress(completed: int, total: int, status_text: String)

var _api: ApiClient
var _manifest: Dictionary = {}
var _image_key_to_rel: Dictionary = {}
var _music_key_to_rel: Dictionary = {}

var _texture_cache: Dictionary = {}
var _audio_cache: Dictionary = {}
var _fallback_texture: Texture2D
var _prefer_uploads_prefix: bool = false


func _ready() -> void:
	GameConfig.ensure_directories()
	_api = ApiClient.new()
	add_child(_api)
	_load_manifest()
	if ResourceLoader.exists(GameConfig.FALLBACK_PORTRAIT_PATH):
		_fallback_texture = ResourceLoader.load(GameConfig.FALLBACK_PORTRAIT_PATH)


func _safe_dict(val) -> Dictionary:
	if typeof(val) == TYPE_DICTIONARY:
		return val
	return {}


func _load_manifest() -> void:
	_manifest = {}
	if not FileAccess.file_exists(GameConfig.ASSET_MANIFEST_PATH):
		return
	var file: FileAccess = FileAccess.open_encrypted_with_pass(
		GameConfig.ASSET_MANIFEST_PATH,
		FileAccess.READ,
		GameConfig.ENCRYPTION_PASS
	)
	if file == null:
		return
	var parsed = JSON.parse_string(file.get_as_text())
	file.close()
	if typeof(parsed) == TYPE_DICTIONARY:
		for k in parsed.keys():
			if typeof(parsed[k]) == TYPE_DICTIONARY:
				_manifest[str(k)] = parsed[k]


func _save_manifest() -> void:
	GameConfig.ensure_directories()
	var file: FileAccess = FileAccess.open_encrypted_with_pass(
		GameConfig.ASSET_MANIFEST_PATH,
		FileAccess.WRITE,
		GameConfig.ENCRYPTION_PASS
	)
	if file == null:
		return
	file.store_string(JSON.stringify(_manifest))
	file.close()


func register_asset_maps(raw_assets) -> void:
	_image_key_to_rel.clear()
	_music_key_to_rel.clear()

	var assets_dict: Dictionary = _safe_dict(raw_assets)
	var images: Dictionary = _safe_dict(assets_dict.get("images", {}))
	for key in images.keys():
		_image_key_to_rel[str(key)] = _sanitize_rel_path(str(images[key]))

	var music: Dictionary = _safe_dict(assets_dict.get("music", {}))
	for key in music.keys():
		_music_key_to_rel[str(key)] = _sanitize_rel_path(str(music[key]))


func _sanitize_rel_path(raw_path: String) -> String:
	var p: String = raw_path.strip_edges().replace("\\", "/")
	if p.begins_with("http://") or p.begins_with("https://"):
		return p
	while p.begins_with("/"):
		p = p.substr(1)
	p = p.replace("../", "").replace("./", "")
	return p


func get_local_path_for_rel(rel_path: String) -> String:
	var clean: String = rel_path
	if clean.begins_with("http://") or clean.begins_with("https://"):
		var idx: int = clean.find("://")
		clean = clean.substr(idx + 3)
		var slash_idx: int = clean.find("/")
		if slash_idx != -1:
			clean = clean.substr(slash_idx + 1)
	clean = _sanitize_rel_path(clean)
	return GameConfig.CACHE_ASSETS_DIR.path_join(clean)


func _build_candidate_urls(rel_path: String, base_override: String = "") -> Array[String]:
	if rel_path.begins_with("http://") or rel_path.begins_with("https://"):
		return [rel_path]

	var clean: String = rel_path.trim_prefix("/")
	var base: String = base_override if base_override != "" else str(GameConfig.ASSET_BASE_URL)
	if not base.ends_with("/"):
		base += "/"

	var direct_url: String = base + clean
	var uploads_candidates: Array[String] = []
	if not clean.begins_with("uploads/"):
		uploads_candidates.append(base + "uploads/" + clean)
		if clean.begins_with("sounds/") or clean.begins_with("assets/music/") or clean.begins_with("music/"):
			uploads_candidates.append(base + "uploads/audio/" + clean.get_file())
		elif clean.begins_with("images/"):
			uploads_candidates.append(base + "uploads/images/" + clean.get_file())

	var candidates: Array[String] = []
	if _prefer_uploads_prefix and not uploads_candidates.is_empty():
		candidates.append_array(uploads_candidates)
		candidates.append(direct_url)
	else:
		candidates.append(direct_url)
		candidates.append_array(uploads_candidates)
	return candidates


func _is_rel_cached_valid(rel_path: String) -> bool:
	var local_path: String = get_local_path_for_rel(rel_path)
	if not FileAccess.file_exists(local_path):
		return false
	if not _manifest.has(rel_path):
		return false
	var entry: Dictionary = _safe_dict(_manifest.get(rel_path, {}))
	var f: FileAccess = FileAccess.open(local_path, FileAccess.READ)
	if f == null:
		return false
	var length: int = f.get_length()
	f.close()
	var expected_size: int = int(entry.get("size", 0))
	return length > 0 and (expected_size <= 0 or length == expected_size)


func verify_offline_assets(raw_assets) -> bool:
	register_asset_maps(raw_assets)
	for rel in _image_key_to_rel.values():
		if not FileAccess.file_exists(get_local_path_for_rel(str(rel))):
			return false
	for rel in _music_key_to_rel.values():
		if not FileAccess.file_exists(get_local_path_for_rel(str(rel))):
			return false
	return true


func sync_assets(raw_assets, base_url_override: String = "") -> Dictionary:
	register_asset_maps(raw_assets)
	GameConfig.ensure_directories()

	var required_items: Array = []
	var required_local_paths: Dictionary = {}
	var seen_rel: Dictionary = {}

	for key in _image_key_to_rel.keys():
		var rel: String = str(_image_key_to_rel[key])
		if rel == "" or seen_rel.has(rel):
			continue
		seen_rel[rel] = true
		required_local_paths[get_local_path_for_rel(rel)] = true
		if not _is_rel_cached_valid(rel):
			required_items.append({"key": key, "rel": rel, "kind": "image"})

	for key in _music_key_to_rel.keys():
		var rel: String = str(_music_key_to_rel[key])
		if rel == "" or seen_rel.has(rel):
			continue
		seen_rel[rel] = true
		required_local_paths[get_local_path_for_rel(rel)] = true
		if not _is_rel_cached_valid(rel):
			required_items.append({"key": key, "rel": rel, "kind": "music"})

	_cleanup_unused_files(GameConfig.CACHE_ASSETS_DIR, required_local_paths)
	for cached_rel in _manifest.keys().duplicate():
		if not seen_rel.has(cached_rel):
			_manifest.erase(cached_rel)
			_texture_cache.erase(cached_rel)
			_audio_cache.erase(cached_rel)

	var total: int = required_items.size()
	if total == 0:
		_save_manifest()
		sync_progress.emit(1, 1, "تمام فایل‌های بازی آماده هستند")
		return {"ok": true, "downloaded": 0, "error": ""}

	var completed: int = 0
	for item in required_items:
		var rel: String = str(item["rel"])
		var kind: String = str(item["kind"])
		var label_kind: String = "تصویر" if kind == "image" else "موسیقی"
		sync_progress.emit(completed, total, "در حال دریافت %s (%s از %s)..." % [
			label_kind,
			GameConfig.to_persian_digits(str(completed + 1)),
			GameConfig.to_persian_digits(str(total))
		])

		var urls: Array[String] = _build_candidate_urls(rel, base_url_override)
		var raw_dl = await _download_and_verify_candidates(urls, rel, kind)
		var dl_res: Dictionary = _safe_dict(raw_dl)
		if not bool(dl_res.get("ok", false)):
			_save_manifest()
			return {
				"ok": false,
				"downloaded": completed,
				"error": str(dl_res.get("error", "خطای دانلود فایل"))
			}

		completed += 1
		sync_progress.emit(completed, total, "در حال آماده‌سازی...")

	_save_manifest()
	return {"ok": true, "downloaded": completed, "error": ""}


func _download_and_verify_candidates(urls: Array[String], rel: String, kind: String) -> Dictionary:
	var last_res: Dictionary = {"ok": false, "error": "خطای ناشناخته در دانلود فایل"}
	for i in range(urls.size()):
		var url: String = urls[i]
		var t0: int = Time.get_ticks_msec()
		var raw_res = await _download_and_verify(url, rel, kind)
		last_res = _safe_dict(raw_res)
		if bool(last_res.get("ok", false)):
			if url.contains("/uploads/") and not rel.begins_with("uploads/"):
				_prefer_uploads_prefix = true
			print("[AssetManager] OK (", Time.get_ticks_msec() - t0, "ms): ", url)
			return last_res
	print("[AssetManager] Failed all URLs for ", rel, " -> ", last_res.get("error", ""))
	return last_res


func _download_and_verify(url: String, rel: String, kind: String) -> Dictionary:
	var last_error: String = "خطای ناشناخته در دانلود فایل"
	for attempt in range(2):
		var raw_resp = await _api.fetch_asset_bytes(url, 12.0)
		var resp: Dictionary = _safe_dict(raw_resp)
		if int(resp.get("request_err", ERR_CANT_CONNECT)) != OK or int(resp.get("result_code", HTTPRequest.RESULT_CANT_CONNECT)) != HTTPRequest.RESULT_SUCCESS:
			last_error = "اختلال در ارتباط با سرور هنگام دریافت فایل: " + rel
			continue

		var http_code: int = int(resp.get("http_code", 0))
		if http_code < 200 or http_code >= 300:
			last_error = "فایل در سرور یافت نشد (کد %d): %s" % [http_code, rel]
			if http_code >= 400 and http_code < 500:
				break
			continue

		var raw_body = resp.get("body", PackedByteArray())
		var body: PackedByteArray = raw_body if raw_body is PackedByteArray else PackedByteArray()
		if body.is_empty():
			last_error = "فایل دریافت‌شده خالی است: " + rel
			continue

		var valid: bool = false
		if kind == "image":
			valid = _decode_image_from_bytes(body, rel) != null
		else:
			valid = _decode_audio_from_bytes(body, rel) != null

		if not valid:
			last_error = "ساختار فایل دریافت‌شده معتبر نیست: " + rel
			break

		var local_path: String = get_local_path_for_rel(rel)
		var parent_dir: String = local_path.get_base_dir()
		DirAccess.make_dir_recursive_absolute(parent_dir)

		var tmp_path: String = local_path + ".tmp"
		var f: FileAccess = FileAccess.open(tmp_path, FileAccess.WRITE)
		if f == null:
			last_error = "امکان ذخیره فایل در حافظه دستگاه وجود ندارد."
			break
		f.store_buffer(body)
		f.close()

		if FileAccess.file_exists(local_path):
			DirAccess.remove_absolute(local_path)
		var rename_err: Error = DirAccess.rename_absolute(tmp_path, local_path)
		if rename_err != OK:
			last_error = "خطا در نهایی‌سازی فایل روی حافظه."
			break

		_manifest[rel] = {
			"kind": kind,
			"size": body.size()
		}
		_texture_cache.erase(rel)
		_audio_cache.erase(rel)
		return {"ok": true, "error": ""}

	return {"ok": false, "error": last_error}


func _cleanup_unused_files(dir_path: String, required_paths: Dictionary) -> void:
	var dir: DirAccess = DirAccess.open(dir_path)
	if dir == null:
		return
	dir.list_dir_begin()
	var item_name: String = dir.get_next()
	while item_name != "":
		if item_name != "." and item_name != "..":
			var full: String = dir_path.path_join(item_name)
			if dir.current_is_dir():
				_cleanup_unused_files(full, required_paths)
				_remove_dir_if_empty(full)
			else:
				if not required_paths.has(full):
					DirAccess.remove_absolute(full)
		item_name = dir.get_next()
	dir.list_dir_end()


func _remove_dir_if_empty(dir_path: String) -> void:
	var d: DirAccess = DirAccess.open(dir_path)
	if d == null:
		return
	d.list_dir_begin()
	var first: String = d.get_next()
	while first == "." or first == "..":
		first = d.get_next()
	d.list_dir_end()
	if first == "":
		DirAccess.remove_absolute(dir_path)


func _decode_image_from_bytes(bytes: PackedByteArray, rel_path: String) -> Image:
	if bytes.size() < 8:
		return null

	var img: Image = Image.new()
	var ext: String = rel_path.get_extension().to_lower()
	var err: Error = ERR_INVALID_DATA

	if bytes[0] == 0x89 and bytes[1] == 0x50 and bytes[2] == 0x4E and bytes[3] == 0x47:
		err = img.load_png_from_buffer(bytes)
	elif bytes[0] == 0xFF and bytes[1] == 0xD8:
		err = img.load_jpg_from_buffer(bytes)
	elif bytes.size() >= 12 and bytes.slice(0, 4).get_string_from_ascii() == "RIFF" and bytes.slice(8, 12).get_string_from_ascii() == "WEBP":
		err = img.load_webp_from_buffer(bytes)
	else:
		match ext:
			"png":
				err = img.load_png_from_buffer(bytes)
			"jpg", "jpeg":
				err = img.load_jpg_from_buffer(bytes)
			"webp":
				err = img.load_webp_from_buffer(bytes)
			_:
				err = img.load_png_from_buffer(bytes)

	if err != OK or img.is_empty():
		return null
	return img


func _decode_audio_from_bytes(bytes: PackedByteArray, rel_path: String) -> AudioStream:
	if bytes.size() < 16:
		push_warning("[AssetManager] Audio buffer too small: " + rel_path)
		return null

	var head_ascii: String = bytes.slice(0, mini(15, bytes.size())).get_string_from_ascii().to_lower()
	if head_ascii.begins_with("<!doc") or head_ascii.begins_with("<html"):
		push_warning("[AssetManager] Audio file is HTML, not audio: " + rel_path)
		return null

	var ext: String = rel_path.get_extension().to_lower()
	var is_ogg: bool = bytes.slice(0, 4).get_string_from_ascii() == "OggS"
	var is_wav: bool = bytes.size() >= 12 and bytes.slice(0, 4).get_string_from_ascii() == "RIFF" and bytes.slice(8, 12).get_string_from_ascii() == "WAVE"

	if is_ogg or ext == "ogg":
		var ogg: AudioStreamOggVorbis = AudioStreamOggVorbis.load_from_buffer(bytes)
		if ogg != null and ogg.get_length() > 0.0:
			return ogg
		push_warning("[AssetManager] Failed decoding OGG: " + rel_path)
		return null

	if is_wav or ext == "wav":
		var wav: AudioStreamWAV = AudioStreamWAV.load_from_buffer(bytes)
		if wav != null:
			return wav
		push_warning("[AssetManager] Failed decoding WAV: " + rel_path)
		return null

	if ext in ["m4a", "aac", "mp4"]:
		push_warning("[AssetManager] Unsupported format for Godot runtime (%s). Use .mp3, .ogg, or .wav: %s" % [ext, rel_path])
		return null

	var mp3: AudioStreamMP3 = AudioStreamMP3.load_from_buffer(bytes)
	if mp3 == null or mp3.get_length() <= 0.0:
		push_warning("[AssetManager] Failed decoding MP3: " + rel_path)
		return null
	return mp3


func get_image_texture(image_key: String) -> Texture2D:
	if image_key == "" or not _image_key_to_rel.has(image_key):
		return _fallback_texture

	var rel: String = str(_image_key_to_rel[image_key])
	if _texture_cache.has(rel):
		return _texture_cache[rel]

	var local_path: String = get_local_path_for_rel(rel)
	if not FileAccess.file_exists(local_path):
		return _fallback_texture

	var bytes: PackedByteArray = FileAccess.get_file_as_bytes(local_path)
	var img: Image = _decode_image_from_bytes(bytes, rel)
	if img == null:
		return _fallback_texture

	var tex: ImageTexture = ImageTexture.create_from_image(img)
	_texture_cache[rel] = tex
	return tex


func get_music_stream(music_key: String) -> AudioStream:
	if music_key == "":
		return null

	var rel: String = ""
	if _music_key_to_rel.has(music_key):
		rel = str(_music_key_to_rel[music_key])
	else:
		rel = _sanitize_rel_path(music_key)

	if _audio_cache.has(rel):
		return _audio_cache[rel]

	var local_path: String = get_local_path_for_rel(rel)
	if not FileAccess.file_exists(local_path):
		push_warning("[AssetManager] Music file missing on disk for key '%s' -> %s" % [music_key, local_path])
		return null

	var bytes: PackedByteArray = FileAccess.get_file_as_bytes(local_path)
	var stream: AudioStream = _decode_audio_from_bytes(bytes, rel)
	if stream != null:
		_audio_cache[rel] = stream
	return stream
