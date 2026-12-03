class_name ApiClient
extends Node

const API_URL := "https://cybarg.ir/game/api/game-data"
const CLIENT_KEY := "THE_GAMBLER_CLIENT_KEY_3746934_ABUL48"
const API_TIMEOUT := 10.0

var _http: HttpClientHelper


func _ready() -> void:
	_http = HttpClientHelper.new()
	add_child(_http)


func fetch_json(mode: String = "") -> Dictionary:
	var headers := PackedStringArray([
		"X-Game-Client: " + CLIENT_KEY,
		"Accept: application/json"
	])

	var url := API_URL
	if mode != "":
		url += "?mode=" + mode.uri_encode()

	var resp := await _http.request_bytes(url, headers, API_TIMEOUT)
	if resp["request_err"] != OK:
		return {"ok": false, "error": "خطا در ایجاد درخواست شبکه: " + str(resp["request_err"])}

	if resp["result_code"] != HTTPRequest.RESULT_SUCCESS:
		return {"ok": false, "error": "خطای اتصال شبکه: کد وضعیت " + str(resp["result_code"])}

	var http_code: int = resp["http_code"]
	if http_code < 200 or http_code >= 300:
		return {"ok": false, "error": "پاسخ ناموفق از سرور: کد " + str(http_code)}

	var body: PackedByteArray = resp["body"]
	var raw_text := body.get_string_from_utf8()
	var parsed = JSON.parse_string(raw_text)

	if typeof(parsed) != TYPE_DICTIONARY:
		return {"ok": false, "error": "داده‌های دریافت شده از سرور ساختار معتبر ندارند."}

	return {
		"ok": true,
		"raw_text": raw_text,
		"data": parsed,
		"error": ""
	}


func fetch_asset_bytes(full_url: String, timeout: float = 25.0) -> Dictionary:
	var headers := PackedStringArray([
		"X-Game-Client: " + CLIENT_KEY
	])
	return await _http.request_bytes(full_url, headers, timeout)
