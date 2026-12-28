extends Node
## Central state hub coordinating active mode, suit, power routing, campaign,
## session/total statistics, notifications, lighting/weather, and pause state.

enum Mode {
	MENU,
	CAMPAIGN,
	FREE_FLIGHT,
	PATROL,
	ARENA,
	INVASION,
	GATE_RUN,
	PIER,
	GRAND_PRIX,
	PENTHOUSE,
	ARCTIC,
	HALL_OF_ARMOR,
	MOTION_LAB,
	MERIDIAN,
}

const POWER_ORDER := ["balanced", "thrusters", "weapons", "shields"]
const LIGHT_MODES := ["auto", "sunset", "day", "night"]
const WEATHER_MODES := ["auto", "clear", "rain", "storm", "snow"]

signal mode_changed(new_mode: int, prev_mode: int)
signal suit_changed(index: int, spec: Dictionary)
signal outfit_changed(outfit_id: String, spec: Dictionary)
signal power_mode_changed(mode_id: String, spec: Dictionary)
signal forge_updated(modifiers: Dictionary)
signal campaign_updated(current_mission: Dictionary, completed: Array)
signal light_mode_changed(mode_name: String)
signal weather_mode_changed(mode_name: String)
signal pause_changed(is_paused: bool)
signal toast_requested(text: String, duration: float)
signal stats_updated

var current_mode: int = Mode.MENU
var paused: bool = false
var suit_index: int = 0
var tony_outfit_id: String = "stark_executive"
var power_index: int = 0
var forge_modifiers: Dictionary = {}
var light_mode: String = "auto"
var weather_mode: String = "auto"
var current_biome: String = "MANHATTAN SKYLINE"
var photo_mode_active: bool = false
var ko_active: bool = false

var stats_session: Dictionary = {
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
}

var _current_flight_km: float = 0.0
var _save_flush_timer: float = 0.0


func _ready() -> void:
	suit_index = int(SaveManager.data.get("suit_index", 0))
	tony_outfit_id = str(SaveManager.data.get("tony_outfit_id", "stark_executive"))
	light_mode = str(SaveManager.get_value("settings", "light_mode", "auto"))
	weather_mode = str(SaveManager.get_value("settings", "weather_mode", "auto"))
	recompute_forge()


func _process(delta: float) -> void:
	if current_mode != Mode.MENU and not paused and current_mode != Mode.MOTION_LAB:
		stats_session["playtime_sec"] = float(stats_session["playtime_sec"]) + delta
		SaveManager.data["stats_total"]["playtime_sec"] = float(SaveManager.data["stats_total"]["playtime_sec"]) + delta
		_save_flush_timer += delta
		if _save_flush_timer >= 10.0:
			_save_flush_timer = 0.0
			SaveManager.commit()


func set_mode(next_mode: int) -> void:
	var prev := current_mode
	current_mode = next_mode
	paused = false
	ko_active = false
	match next_mode:
		Mode.ARCTIC:
			current_biome = "ARCTIC OUTPOST"
		Mode.PIER:
			current_biome = "NORTHSTAR PIER"
		Mode.GRAND_PRIX:
			current_biome = "COASTAL GRAND PRIX"
		Mode.MERIDIAN:
			current_biome = "MERIDIAN SKYPORT"
		Mode.HALL_OF_ARMOR:
			current_biome = "HALL OF ARMOR"
		Mode.PENTHOUSE:
			current_biome = "STARK PENTHOUSE"
		_:
			current_biome = "MANHATTAN SKYLINE"
	mode_changed.emit(next_mode, prev)


func set_paused(flag: bool) -> void:
	if paused == flag:
		return
	paused = flag
	get_tree().paused = flag
	pause_changed.emit(flag)


func set_suit_index(idx: int) -> void:
	if DataRegistry.suits.is_empty():
		return
	suit_index = posmod(idx, DataRegistry.suits.size())
	SaveManager.data["suit_index"] = suit_index
	SaveManager.commit()
	suit_changed.emit(suit_index, get_current_suit())


func cycle_suit(delta: int) -> void:
	set_suit_index(suit_index + delta)


func get_current_suit() -> Dictionary:
	return DataRegistry.get_suit(suit_index)


func set_tony_outfit(outfit_id: String) -> void:
	tony_outfit_id = outfit_id
	SaveManager.data["tony_outfit_id"] = outfit_id
	SaveManager.commit()
	outfit_changed.emit(outfit_id, DataRegistry.get_outfit(outfit_id))


func cycle_tony_outfit(delta: int = 1) -> void:
	if DataRegistry.tony_outfits.is_empty():
		return
	var cur := 0
	for i in range(DataRegistry.tony_outfits.size()):
		if DataRegistry.tony_outfits[i].get("id", "") == tony_outfit_id:
			cur = i
			break
	var next_idx := posmod(cur + delta, DataRegistry.tony_outfits.size())
	set_tony_outfit(DataRegistry.tony_outfits[next_idx]["id"])


func set_power_mode(mode_id: String) -> Dictionary:
	var idx := POWER_ORDER.find(mode_id)
	if idx >= 0:
		power_index = idx
	var spec := get_power_spec()
	power_mode_changed.emit(spec.get("id", "balanced"), spec)
	return spec


func cycle_power_mode(dir: int = 1) -> Dictionary:
	power_index = posmod(power_index + (1 if dir >= 0 else -1), POWER_ORDER.size())
	var spec := get_power_spec()
	power_mode_changed.emit(spec.get("id", "balanced"), spec)
	return spec


func get_power_spec() -> Dictionary:
	var key: String = POWER_ORDER[power_index]
	return DataRegistry.power_modes.get(key, {
		"id": "balanced", "label": "BALANCED", "short": "BAL", "color": "#5cecff",
		"flightMult": 1.0, "rechargeMult": 1.0, "damageMult": 1.0, "shieldMult": 1.0, "hpRegen": 0.0,
	})


func recompute_forge() -> Dictionary:
	var forge_data: Dictionary = SaveManager.data.get("forge", {})
	var active_slot := clampi(int(forge_data.get("active_slot", 0)), 0, 4)
	var slots: Array = forge_data.get("slots", [])
	var grid: Array = slots[active_slot].get("grid", []) if active_slot < slots.size() else []
	forge_modifiers = DataRegistry.compute_forge_modifiers(grid)
	forge_updated.emit(forge_modifiers)
	return forge_modifiers


func get_active_campaign_mission() -> Dictionary:
	var completed: Array = SaveManager.data.get("campaign_completed", [])
	for mission in DataRegistry.campaign_missions:
		if not completed.has(mission.get("id", "")):
			return mission
	return {}


func complete_campaign_mission(mission_id: String) -> bool:
	var current := get_active_campaign_mission()
	if current.is_empty() or current.get("id", "") != mission_id:
		return false
	var completed: Array = SaveManager.data.get("campaign_completed", [])
	completed.append(mission_id)
	SaveManager.data["campaign_completed"] = completed
	SaveManager.commit()
	campaign_updated.emit(get_active_campaign_mission(), completed)
	notify("CAMPAIGN COMPLETE  /  %s" % current.get("title", mission_id), 2.8)
	return true


func reset_campaign() -> void:
	SaveManager.data["campaign_completed"] = []
	SaveManager.commit()
	campaign_updated.emit(get_active_campaign_mission(), [])


func cycle_light_mode() -> String:
	var idx := LIGHT_MODES.find(light_mode)
	light_mode = LIGHT_MODES[posmod(idx + 1, LIGHT_MODES.size())]
	SaveManager.set_value("settings", "light_mode", light_mode)
	light_mode_changed.emit(light_mode)
	notify("CITY LIGHT  /  %s" % light_mode.to_upper(), 1.1)
	return light_mode


func cycle_weather_mode() -> String:
	var idx := WEATHER_MODES.find(weather_mode)
	weather_mode = WEATHER_MODES[posmod(idx + 1, WEATHER_MODES.size())]
	SaveManager.set_value("settings", "weather_mode", weather_mode)
	weather_mode_changed.emit(weather_mode)
	notify("WEATHER  /  %s" % weather_mode.to_upper(), 1.1)
	return weather_mode


func record_movement(dist_m: float, airborne: bool, speed_kmh: float, alt_m: float) -> void:
	var km := dist_m * 0.001
	if airborne:
		stats_session["flight_km"] = float(stats_session["flight_km"]) + km
		SaveManager.data["stats_total"]["flight_km"] = float(SaveManager.data["stats_total"]["flight_km"]) + km
		_current_flight_km += km
		if _current_flight_km > float(stats_session["longest_flight_km"]):
			stats_session["longest_flight_km"] = _current_flight_km
		if _current_flight_km > float(SaveManager.data["stats_total"]["longest_flight_km"]):
			SaveManager.data["stats_total"]["longest_flight_km"] = _current_flight_km
	else:
		_current_flight_km = 0.0
		stats_session["run_km"] = float(stats_session["run_km"]) + km
		SaveManager.data["stats_total"]["run_km"] = float(SaveManager.data["stats_total"]["run_km"]) + km

	if speed_kmh > float(stats_session["top_speed_kmh"]):
		stats_session["top_speed_kmh"] = speed_kmh
	if speed_kmh > float(SaveManager.data["stats_total"]["top_speed_kmh"]):
		SaveManager.data["stats_total"]["top_speed_kmh"] = speed_kmh
	if alt_m > float(stats_session["peak_altitude_m"]):
		stats_session["peak_altitude_m"] = alt_m
	if alt_m > float(SaveManager.data["stats_total"]["peak_altitude_m"]):
		SaveManager.data["stats_total"]["peak_altitude_m"] = alt_m


func record_stat_add(key: String, amount: float) -> void:
	if stats_session.has(key):
		stats_session[key] = stats_session[key] + amount
	if SaveManager.data["stats_total"].has(key):
		SaveManager.data["stats_total"][key] = SaveManager.data["stats_total"][key] + amount
	stats_updated.emit()


func notify(text: String, duration: float = 1.6) -> void:
	toast_requested.emit(text, duration)
