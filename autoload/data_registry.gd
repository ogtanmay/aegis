extends Node
## Loads all converted AEGIS JSON catalogs and procedural Blender-exported datasets.

var suits: Array = []
var campaign_missions: Array = []
var tony_outfits: Array = []
var forge_modules: Array = []
var default_loadouts: Array = []
var power_modes: Dictionary = {}
var boss_roster: Array = []
var boss_palettes: Dictionary = {}
var suit_signatures: Dictionary = {}

var _generated_cache: Dictionary = {}
var _audio_bank_cache: Dictionary = {}

const GENERATED_PATHS := {
	"assets30": "res://data/generated/assets30.json",
	"carrier33": "res://data/generated/carrier33.json",
	"district32": "res://data/generated/district32.json",
	"fleet33": "res://data/generated/fleet33.json",
	"gear32": "res://data/generated/gear32.json",
	"motion32_clips": "res://data/generated/motion32_clips.json",
	"paving29": "res://data/generated/paving29.json",
	"portal33": "res://data/generated/portal33.json",
	"thrust32": "res://data/generated/thrust32.json",
}


func _ready() -> void:
	var suits_doc: Variant = _read_json("res://data/suits.json")
	if typeof(suits_doc) == TYPE_DICTIONARY:
		suits = suits_doc.get("suits", [])

	var catalogs: Variant = _read_json("res://data/catalogs.json")
	if typeof(catalogs) == TYPE_DICTIONARY:
		campaign_missions = catalogs.get("campaign_missions", [])
		tony_outfits = catalogs.get("tony_outfits", [])
		forge_modules = catalogs.get("forge_modules", [])
		default_loadouts = catalogs.get("default_loadout_slots", [])
		power_modes = catalogs.get("power_modes", {})
		boss_roster = catalogs.get("boss_roster", [])
		boss_palettes = catalogs.get("boss_palettes", {})
		suit_signatures = catalogs.get("suit_signatures", {})


func _read_json(path: String) -> Variant:
	if not FileAccess.file_exists(path):
		push_warning("DataRegistry: missing file %s" % path)
		return null
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		push_warning("DataRegistry: unreadable file %s" % path)
		return null
	var json := JSON.new()
	var err := json.parse(file.get_as_text())
	if err != OK:
		push_warning("DataRegistry: JSON parse error in %s line %d: %s" % [path, json.get_error_line(), json.get_error_message()])
		return null
	return json.data


func get_suit(index: int) -> Dictionary:
	if suits.is_empty():
		return {}
	var wrapped := posmod(index, suits.size())
	return suits[wrapped]


func get_suit_by_title(title: String) -> Dictionary:
	for s in suits:
		if s.get("title", "") == title:
			return s
	return get_suit(0)


func get_signature_for_suit(title: String) -> Dictionary:
	for key in suit_signatures.keys():
		if key != "default" and title.contains(key):
			return suit_signatures[key]
	return suit_signatures.get("default", {"id": "arc_overburst", "name": "ARC OVERBURST NOVA", "cd": 8, "desc": "360-degree repulsor energy discharge."})


func get_outfit(outfit_id: String) -> Dictionary:
	for o in tony_outfits:
		if o.get("id", "") == outfit_id:
			return o
	return tony_outfits[0] if not tony_outfits.is_empty() else {}


func get_boss(boss_id: String) -> Dictionary:
	for b in boss_roster:
		if b.get("id", "") == boss_id:
			return b
	return boss_roster[0] if not boss_roster.is_empty() else {}


func get_forge_module(mod_id: Variant) -> Dictionary:
	if mod_id == null or typeof(mod_id) != TYPE_STRING:
		return {}
	for m in forge_modules:
		if m.get("id", "") == mod_id:
			return m
	return {}


func get_generated(key: String) -> Variant:
	if _generated_cache.has(key):
		return _generated_cache[key]
	if not GENERATED_PATHS.has(key):
		push_warning("DataRegistry: unknown generated dataset %s" % key)
		return null
	var data: Variant = _read_json(GENERATED_PATHS[key])
	if data != null:
		_generated_cache[key] = data
	return data


func get_audio_bank(bank_name: String = "bank31") -> Variant:
	if _audio_bank_cache.has(bank_name):
		return _audio_bank_cache[bank_name]
	var path := "res://assets/audio/%s.json" % bank_name
	var data: Variant = _read_json(path)
	if data != null:
		_audio_bank_cache[bank_name] = data
	return data


func find_forge_link_pairs(grid: Array) -> Array:
	var pairs: Array = []
	for r in range(3):
		for c in range(3):
			var idx := r * 3 + c
			if idx >= grid.size():
				continue
			var a := get_forge_module(grid[idx])
			if a.is_empty():
				continue
			if c < 2 and idx + 1 < grid.size():
				var b := get_forge_module(grid[idx + 1])
				if not b.is_empty() and (a["slot"] == b["slot"] or a["slot"] == "overclock" or b["slot"] == "overclock"):
					pairs.append({"from": idx, "to": idx + 1, "color": a["color"], "same_slot": a["slot"] == b["slot"]})
			if r < 2 and idx + 3 < grid.size():
				var b2 := get_forge_module(grid[idx + 3])
				if not b2.is_empty() and (a["slot"] == b2["slot"] or a["slot"] == "overclock" or b2["slot"] == "overclock"):
					pairs.append({"from": idx, "to": idx + 3, "color": a["color"], "same_slot": a["slot"] == b2["slot"]})
	return pairs


func compute_forge_modifiers(grid: Array) -> Dictionary:
	var flight_mult := 1.0
	var carve_mult := 1.0
	var damage_mult := 1.0
	var salvo_mult := 1.0
	var melee_mult := 1.0
	var shield_mult := 1.0
	var hp_regen := 0.0
	var grapple_mult := 1.0
	var recharge_mult := 1.0
	var fire_rate_mult := 1.0
	var multi_lock_cap := 4
	var ice_shield := false
	var overclock_count := 0
	var seen: Dictionary = {}

	for id_val in grid:
		if id_val == null or typeof(id_val) != TYPE_STRING or seen.has(id_val):
			continue
		seen[id_val] = true
		var mod := get_forge_module(id_val)
		if mod.is_empty():
			continue
		var b: Dictionary = mod.get("bonus", {})
		flight_mult += float(b.get("flightMult", 0.0))
		carve_mult += float(b.get("carveMult", 0.0))
		damage_mult += float(b.get("damageMult", 0.0))
		salvo_mult += float(b.get("salvoMult", 0.0))
		melee_mult += float(b.get("meleeMult", 0.0))
		shield_mult += float(b.get("shieldMult", 0.0))
		hp_regen += float(b.get("hpRegen", 0.0))
		grapple_mult += float(b.get("grappleMult", 0.0))
		recharge_mult += float(b.get("rechargeMult", 0.0))
		fire_rate_mult += float(b.get("fireRateMult", 0.0))
		multi_lock_cap += int(b.get("multiLock", 0))
		if int(b.get("iceShield", 0)) > 0:
			ice_shield = true
		if int(b.get("overclock", 0)) > 0:
			overclock_count += 1

	var links := find_forge_link_pairs(grid)
	var synergy := links.size() * 0.08
	flight_mult += synergy * 0.5
	damage_mult += synergy * 0.5
	recharge_mult += synergy * 0.5

	return {
		"flight_mult": flight_mult,
		"carve_mult": carve_mult,
		"damage_mult": damage_mult,
		"salvo_mult": salvo_mult,
		"melee_mult": melee_mult,
		"shield_mult": maxf(0.55, shield_mult),
		"hp_regen": hp_regen,
		"grapple_mult": grapple_mult,
		"recharge_mult": maxf(0.65, recharge_mult),
		"fire_rate_mult": fire_rate_mult,
		"multi_lock_cap": mini(9, multi_lock_cap),
		"ice_shield": ice_shield,
		"overclock_count": overclock_count,
		"synergy_links": links.size(),
	}
