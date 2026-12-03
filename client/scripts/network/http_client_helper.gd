class_name HttpClientHelper
extends Node

var _client: HTTPClient = null
var _conn_host: String = ""
var _conn_port: int = 0
var _conn_https: bool = false


func request_bytes(url: String, headers: PackedStringArray = PackedStringArray(), timeout: float = 12.0) -> Dictionary:
	var final_headers := _prepare_headers(headers)
	var current_url := url.strip_edges()
	var deadline_ms := Time.get_ticks_msec() + int(timeout * 1000.0)

	for _redirect in range(5):
		var parsed := _parse_url(current_url)
		if not parsed["ok"]:
			return {
				"request_err": ERR_INVALID_PARAMETER,
				"result_code": HTTPRequest.RESULT_CANT_RESOLVE,
				"http_code": 0,
				"headers": PackedStringArray(),
				"body": PackedByteArray()
			}

		var resp := await _execute_httpclient(parsed, final_headers, deadline_ms)

		var rc := int(resp.get("result_code", HTTPRequest.RESULT_CANT_CONNECT))
		if int(resp.get("request_err", OK)) != OK or rc != HTTPRequest.RESULT_SUCCESS:
			push_warning("[HttpClientHelper] HTTPClient failed (rc=%d), falling back to HTTPRequest: %s" % [rc, current_url])
			_close_cached_client()
			resp = await _execute_httprequest_fallback(current_url, final_headers, minf(timeout, 12.0))
			rc = int(resp.get("result_code", HTTPRequest.RESULT_CANT_CONNECT))

		var code := int(resp.get("http_code", 0))
		if rc == HTTPRequest.RESULT_SUCCESS and code in [301, 302, 303, 307, 308]:
			var loc := _find_header(resp.get("headers", PackedStringArray()), "location")
			if loc != "":
				current_url = _resolve_redirect_url(parsed, loc)
				continue

		if int(resp.get("request_err", OK)) != OK or rc != HTTPRequest.RESULT_SUCCESS or code >= 400:
			print("[HttpClientHelper] ERROR URL=", current_url, " | req_err=", resp.get("request_err", -1), " | result=", rc, " | http=", code)

		return resp

	return {
		"request_err": OK,
		"result_code": HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED,
		"http_code": 0,
		"headers": PackedStringArray(),
		"body": PackedByteArray()
	}


func _execute_httpclient(parsed: Dictionary, headers: PackedStringArray, deadline_ms: int) -> Dictionary:
	var host: String = parsed["host"]
	var port: int = parsed["port"]
	var is_https: bool = parsed["https"]
	var path: String = parsed["path"]

	if _can_reuse_connection(host, port, is_https):
		var reused := await _send_on_client(_client, path, headers, deadline_ms)
		if int(reused.get("result_code", -1)) == HTTPRequest.RESULT_SUCCESS:
			return reused
		_close_cached_client()

	var conn_res := await _connect_fresh(host, port, is_https, false, deadline_ms)
	if not conn_res["ok"] and is_https and int(conn_res.get("result_code", 0)) == HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR:
		conn_res = await _connect_fresh(host, port, is_https, true, deadline_ms)

	if not conn_res["ok"]:
		return {
			"request_err": int(conn_res.get("err", OK)),
			"result_code": int(conn_res.get("result_code", HTTPRequest.RESULT_CANT_CONNECT)),
			"http_code": 0,
			"headers": PackedStringArray(),
			"body": PackedByteArray()
		}

	var resp := await _send_on_client(_client, path, headers, deadline_ms)
	if int(resp.get("result_code", -1)) != HTTPRequest.RESULT_SUCCESS:
		_close_cached_client()
	return resp


func _can_reuse_connection(host: String, port: int, is_https: bool) -> bool:
	if _client == null:
		return false
	if _conn_host != host or _conn_port != port or _conn_https != is_https:
		_close_cached_client()
		return false
	_client.poll()
	if _client.get_status() != HTTPClient.STATUS_CONNECTED:
		_close_cached_client()
		return false
	return true


func _close_cached_client() -> void:
	if _client != null:
		_client.close()
	_client = null
	_conn_host = ""
	_conn_port = 0


func _connect_fresh(host: String, port: int, is_https: bool, unsafe_tls: bool, deadline_ms: int) -> Dictionary:
	_close_cached_client()
	var client := HTTPClient.new()
	client.read_chunk_size = 262144

	var scheme := "https://" if is_https else "http://"
	var tls_opts: TLSOptions = null
	if is_https:
		tls_opts = TLSOptions.client_unsafe() if unsafe_tls else TLSOptions.client()

	var err := client.connect_to_host(scheme + host, port, tls_opts)
	if err != OK:
		return {"ok": false, "err": err, "result_code": HTTPRequest.RESULT_CANT_CONNECT}

	while true:
		client.poll()
		var st := client.get_status()
		if st == HTTPClient.STATUS_CONNECTED:
			break
		if st == HTTPClient.STATUS_CANT_RESOLVE:
			return {"ok": false, "err": OK, "result_code": HTTPRequest.RESULT_CANT_RESOLVE}
		if st == HTTPClient.STATUS_CANT_CONNECT or st == HTTPClient.STATUS_CONNECTION_ERROR or st == HTTPClient.STATUS_DISCONNECTED:
			return {"ok": false, "err": OK, "result_code": HTTPRequest.RESULT_CANT_CONNECT}
		if st == HTTPClient.STATUS_TLS_HANDSHAKE_ERROR:
			return {"ok": false, "err": OK, "result_code": HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR}
		if Time.get_ticks_msec() > deadline_ms or not is_inside_tree():
			return {"ok": false, "err": OK, "result_code": HTTPRequest.RESULT_TIMEOUT}
		await get_tree().process_frame

	_client = client
	_conn_host = host
	_conn_port = port
	_conn_https = is_https
	return {"ok": true}


func _send_on_client(client: HTTPClient, path: String, headers: PackedStringArray, deadline_ms: int) -> Dictionary:
	var err := client.request(HTTPClient.METHOD_GET, path, headers)
	if err != OK:
		return {
			"request_err": err,
			"result_code": HTTPRequest.RESULT_CONNECTION_ERROR,
			"http_code": 0,
			"headers": PackedStringArray(),
			"body": PackedByteArray()
		}

	while client.get_status() == HTTPClient.STATUS_REQUESTING:
		client.poll()
		if Time.get_ticks_msec() > deadline_ms or not is_inside_tree():
			return {
				"request_err": OK,
				"result_code": HTTPRequest.RESULT_TIMEOUT,
				"http_code": 0,
				"headers": PackedStringArray(),
				"body": PackedByteArray()
			}
		await get_tree().process_frame

	var st_after := client.get_status()
	if st_after in [HTTPClient.STATUS_CONNECTION_ERROR, HTTPClient.STATUS_CANT_CONNECT, HTTPClient.STATUS_DISCONNECTED] or not client.has_response():
		return {
			"request_err": OK,
			"result_code": HTTPRequest.RESULT_CONNECTION_ERROR,
			"http_code": 0,
			"headers": PackedStringArray(),
			"body": PackedByteArray()
		}

	var http_code := client.get_response_code()
	var resp_headers := client.get_response_headers()
	var rb := PackedByteArray()

	while client.get_status() == HTTPClient.STATUS_BODY:
		var frame_start_us := Time.get_ticks_usec()
		while client.get_status() == HTTPClient.STATUS_BODY:
			client.poll()
			var chunk := client.read_response_body_chunk()
			if chunk.size() > 0:
				rb.append_array(chunk)
				deadline_ms = Time.get_ticks_msec() + 12000
			else:
				break
			if Time.get_ticks_usec() - frame_start_us > 6000:
				break

		if client.get_status() != HTTPClient.STATUS_BODY:
			break
		if Time.get_ticks_msec() > deadline_ms or not is_inside_tree():
			return {
				"request_err": OK,
				"result_code": HTTPRequest.RESULT_TIMEOUT,
				"http_code": http_code,
				"headers": resp_headers,
				"body": rb
			}
		await get_tree().process_frame

	var conn_hdr := _find_header(resp_headers, "connection").to_lower()
	if conn_hdr == "close" or client.get_status() != HTTPClient.STATUS_CONNECTED:
		_close_cached_client()

	return {
		"request_err": OK,
		"result_code": HTTPRequest.RESULT_SUCCESS,
		"http_code": http_code,
		"headers": resp_headers,
		"body": rb
	}


func _execute_httprequest_fallback(url: String, headers: PackedStringArray, timeout: float) -> Dictionary:
	var http := HTTPRequest.new()
	http.use_threads = false
	http.download_chunk_size = 262144
	http.timeout = timeout
	http.accept_gzip = false
	http.set_tls_options(TLSOptions.client_unsafe())
	add_child(http)

	var completed := false
	var response_data := {
		"request_err": OK,
		"result_code": HTTPRequest.RESULT_TIMEOUT,
		"http_code": 0,
		"headers": PackedStringArray(),
		"body": PackedByteArray()
	}

	http.request_completed.connect(func(result: int, response_code: int, resp_headers: PackedStringArray, body: PackedByteArray) -> void:
		completed = true
		response_data = {
			"request_err": OK,
			"result_code": result,
			"http_code": response_code,
			"headers": resp_headers,
			"body": body
		}
	, CONNECT_ONE_SHOT)

	var req_err := http.request(url, headers, HTTPClient.METHOD_GET)
	if req_err != OK:
		http.queue_free()
		return {
			"request_err": req_err,
			"result_code": HTTPRequest.RESULT_CANT_CONNECT,
			"http_code": 0,
			"headers": PackedStringArray(),
			"body": PackedByteArray()
		}

	var deadline_ms := Time.get_ticks_msec() + int((timeout + 1.5) * 1000.0)
	while not completed and Time.get_ticks_msec() < deadline_ms:
		if not is_inside_tree():
			break
		await get_tree().process_frame

	if not completed:
		http.cancel_request()

	if is_instance_valid(http):
		http.queue_free()

	return response_data


func _parse_url(url: String) -> Dictionary:
	var u := url.strip_edges()
	var is_https := false
	if u.begins_with("https://"):
		is_https = true
		u = u.substr(8)
	elif u.begins_with("http://"):
		is_https = false
		u = u.substr(7)
	else:
		return {"ok": false}

	var slash_idx := u.find("/")
	var host_port := u if slash_idx == -1 else u.substr(0, slash_idx)
	var path := "/" if slash_idx == -1 else u.substr(slash_idx)

	var host := host_port
	var port := 443 if is_https else 80
	var colon_idx := host_port.find(":")
	if colon_idx != -1:
		host = host_port.substr(0, colon_idx)
		port = int(host_port.substr(colon_idx + 1))

	return {
		"ok": host != "",
		"https": is_https,
		"host": host,
		"port": port,
		"path": path
	}


func _find_header(headers: PackedStringArray, header_name: String) -> String:
	var prefix := header_name.to_lower() + ":"
	for h in headers:
		var lower := h.to_lower()
		if lower.begins_with(prefix):
			return h.substr(prefix.length()).strip_edges()
	return ""


func _resolve_redirect_url(base_parsed: Dictionary, location: String) -> String:
	if location.begins_with("http://") or location.begins_with("https://"):
		return location
	var scheme := "https://" if base_parsed["https"] else "http://"
	var host: String = base_parsed["host"]
	var port: int = base_parsed["port"]
	var port_part := "" if ((base_parsed["https"] and port == 443) or (not base_parsed["https"] and port == 80)) else (":" + str(port))
	if location.begins_with("/"):
		return scheme + host + port_part + location
	return scheme + host + port_part + "/" + location


func _prepare_headers(headers: PackedStringArray) -> PackedStringArray:
	var out := headers.duplicate()
	var has_ua := false
	var has_enc := false
	for h in out:
		var lower := h.to_lower()
		if lower.begins_with("user-agent:"):
			has_ua = true
		elif lower.begins_with("accept-encoding:"):
			has_enc = true
	if not has_ua:
		out.append("User-Agent: BluffZanGame/1.0 (Godot)")
	if not has_enc:
		out.append("Accept-Encoding: identity")
	return out
