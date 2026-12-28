extends Node
## Persists campaign progression, statistics, Suit Forge loadouts, keybinds,
## audio/visual settings, and equipped suit/outfit under user://save.json.

const SAVE_PATH := "user://save.json"

signal save_updated

var data: Dictionary = {}


func _ready() -> void:
	load_save()


func _default_data() -> Dictionary:
	return {
		"version": 2,
		"suit_index": 0,
		"tony_outfit_id": "stark_executive",
		"campaign_completed": [],
		"forge": {
			"active_slot": 0,
			"slots": [
				{"name": "Dogfighter", "grid": ["A1", "B2", "A3", "C3", "B1", null, null, "O2", null]},
				{"name": "Boss Buster", "grid": ["B1", "B3", "O1", "C1", "B2", "C2", null, null, null]},
				{"name": "Stratosphere", "grid": ["A2", "A3", "A1", "C3", "C1", null, null, null, null]},
				{"name": "Siege Breaker", "grid": ["B3", "C2", "C1", "B1", "O1", "B2", null, null, null]},
				{"name": "Stealth Ops", "grid": ["A1", "C3", "A2", "B1", null, null, "C1", null, null]},
			],
		},
		"stats_total": {
			"flight_km": 0.0,
			"run_km": 0.0,
			"top_speed_kmh": 0.0,
			"peak_altitude_m": 0.0,
			"longest_flight_km": 0.0,
			"playtime_sec": 0.0,
			"damaged_area_m2": 0.0,
			"collapses": 0,
			"cars_damaged": 0,
			"lights_down": 0,
			"enemies_defeated": 0,
			"incidents_resolved": 0,
		},
		"settings": {
			"muted": false,
			"master_volume": 0.85,
			"sfx_volume": 0.9,
			"music_volume": 0.55,
			"light_mode": "auto",
			"weather_mode": "auto",
			"mouse_sensitivity": 0.0024,
			"fov_base": 70.0,
			"touch_controls": false,
			"invert_y": false,
			"camera_shake": 1.0,
			"quality": "high",
		},
		"records": {
			"best_gate_time": 0.0,
			"best_lap_time": 0.0,
			"best_arena_wave": 0,
			"high_combo": 0,
		},
		"keybinds": {},
	}


func load_save() -> void:
	data = _default_data()
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var file := FileAccess.open(SAVE_PATH, FileAccess.READ)
	if file == null:
		return
	var parsed: Variant = JSON.parse_string(file.get_as_text())
	if typeof(parsed) == TYPE_DICTIONARY:
		_merge_dict(data, parsed)


func _merge_dict(target: Dictionary, source: Dictionary) -> void:
	for k in source.keys():
		if target.has(k) and typeof(target[k]) == TYPE_DICTIONARY and typeof(source[k]) == TYPE_DICTIONARY:
			_merge_dict(target[k], source[k])
		else:
			target[k] = source[k]


func commit() -> void:
	var file := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if file == null:
		push_warning("SaveManager: failed to open %s for writing" % SAVE_PATH)
		return
	file.store_string(JSON.stringify(data, "\t"))
	save_updated.emit()


func get_value(section: String, key: String, fallback: Variant = null) -> Variant:
	if data.has(section) and typeof(data[section]) == TYPE_DICTIONARY:
		return data[section].get(key, fallback)
	return fallback


func set_value(section: String, key: String, value: Variant, auto_commit: bool = true) -> void:
	if not data.has(section) or typeof(data[section]) != TYPE_DICTIONARY:
		data[section] = {}
	data[section][key] = value
	if auto_commit:
		commit()
