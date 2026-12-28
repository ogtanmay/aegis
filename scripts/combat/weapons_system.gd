extends Node3D
class_name WeaponsSystem
## Handles palm repulsors, twin beams/unibeam, nanotech arsenal, missile salvos,
## shockwaves, fracture blasts, Veronica Hulkbuster orbital drop, suit signature
## ultimates, target locking, and combo scoring.

signal combo_updated(hits: int, mult: int, score: int)
signal skill_fired(skill_id: String, cooldown: float)
signal damage_dealt(origin: Vector3, radius: float, amount: float, kind: String)

var pilot: PilotController
var cooldowns: Dictionary = {}
var combo_hits: int = 0
var combo_score: int = 0
var combo_timer: float = 0.0
var pulse_count: int = 0
var veronica_active: bool = false
var _veronica_timer: float = 0.0
var _fx_nodes: Array = []


func setup(pilot_ref: PilotController) -> void:
	pilot = pilot_ref


func _process(delta: float) -> void:
	for k in cooldowns.keys():
		cooldowns[k] = maxf(0.0, float(cooldowns[k]) - delta)

	if combo_timer > 0.0:
		combo_timer -= delta
		if combo_timer <= 0.0:
			combo_hits = 0
			combo_score = 0
			combo_updated.emit(0, 1, 0)

	if veronica_active:
		_veronica_timer -= delta
		if _veronica_timer <= 0.0:
			veronica_active = false
			if pilot != null:
				pilot.suit_rig.scale = Vector3.ONE
			GameState.notify("VERONICA  /  Hulkbuster detached", 1.4)

	# Decay transient beams/flashes/waves
	var idx := _fx_nodes.size() - 1
	while idx >= 0:
		var item: Dictionary = _fx_nodes[idx]
		item["t"] = float(item["t"]) + delta
		var u: float = float(item["t"]) / maxf(0.01, float(item["dur"]))
		var node: Node3D = item["node"]
		if u >= 1.0 or not is_instance_valid(node):
			if is_instance_valid(node):
				node.queue_free()
			_fx_nodes.remove_at(idx)
		else:
			if item["kind"] == "wave":
				node.scale = Vector3.ONE * lerpf(0.5, float(item["size"]), u)
			if node is MeshInstance3D and node.material_override is StandardMaterial3D:
				node.material_override.albedo_color.a = 1.0 - u
			idx -= 1

	if pilot == null or not pilot.controls_enabled or GameState.paused:
		return
	if GameState.current_mode in [GameState.Mode.MENU, GameState.Mode.MOTION_LAB, GameState.Mode.HALL_OF_ARMOR]:
		return

	if Input.is_action_just_pressed("fire_primary"):
		fire_primary()
	if Input.is_action_pressed("fire_secondary"):
		fire_secondary()
	if Input.is_action_just_pressed("melee_strike"):
		fire_melee()
	if Input.is_action_just_pressed("skill_shockwave"):
		trigger_signature()
	if Input.is_action_just_pressed("skill_fracture"):
		fire_fracture()
	if Input.is_action_just_pressed("nanoblades"):
		fire_nanoblades()


func _damage_mult() -> float:
	var suit_dmg := float(GameState.get_current_suit().get("damage", 1.0))
	var power_dmg := float(GameState.get_power_spec().get("damageMult", 1.0))
	var forge_dmg := float(GameState.forge_modifiers.get("damage_mult", 1.0))
	var hb := 1.45 if veronica_active else 1.0
	return suit_dmg * power_dmg * forge_dmg * hb


func _suit_glow() -> Color:
	return Color.html(GameState.get_current_suit().get("color", "#5cecff"))


func _trace_aim(max_dist: float = 120.0) -> Dictionary:
	var origin := pilot.get_aim_origin()
	var dir := pilot.get_aim_dir()
	var space := get_world_3d().direct_space_state
	var q := PhysicsRayQueryParameters3D.create(origin, origin + dir * max_dist)
	q.exclude = [pilot.get_rid()]
	var hit := space.intersect_ray(q)
	if not hit.is_empty():
		return {"point": hit["position"], "normal": hit["normal"], "hit": true}
	return {"point": origin + dir * max_dist, "normal": -dir, "hit": false}


func fire_primary() -> void:
	if float(cooldowns.get("primary", 0.0)) > 0.0:
		return
	var fire_rate := float(GameState.forge_modifiers.get("fire_rate_mult", 1.0))
	cooldowns["primary"] = 0.22 / maxf(0.5, fire_rate)
	pulse_count += 1
	pilot.suit_rig.fire_amount = 1.0

	var spec := GameState.get_current_suit()
	var double_pulse: bool = (str(spec.get("title", "")) == "Pulsar" and pulse_count % 3 == 0)
	var hit := _trace_aim(115.0)
	var muzzle := pilot.global_position + Vector3(0, 1.35, 0)
	var dmg := (28.0 * (2.0 if double_pulse else 1.0)) * _damage_mult()
	_spawn_beam(muzzle, hit["point"], _suit_glow(), 0.08 if not double_pulse else 0.14, 0.16)
	_spawn_wave(hit["point"], 3.5 if double_pulse else 2.2, _suit_glow(), 0.25)
	AudioManager.play_repulsor(1.12 if double_pulse else 1.0)
	pilot.add_shake(0.06, 0.08)
	damage_dealt.emit(hit["point"], 4.5, dmg, "pulse")
	_register_hit(dmg)
	skill_fired.emit("pulse", float(cooldowns["primary"]))


func fire_secondary() -> void:
	if float(cooldowns.get("secondary", 0.0)) > 0.0:
		return
	cooldowns["secondary"] = 0.12
	var hit := _trace_aim(135.0)
	var muzzle := pilot.global_position + Vector3(0, 1.44, 0)
	var dmg := 16.0 * _damage_mult()
	_spawn_beam(muzzle, hit["point"], Color(1.0, 0.85, 0.45), 0.16, 0.14)
	AudioManager.play_beam()
	damage_dealt.emit(hit["point"], 4.0, dmg, "beam")
	_register_hit(dmg * 0.6)
	skill_fired.emit("laser", 0.12)


func fire_melee() -> void:
	if float(cooldowns.get("melee", 0.0)) > 0.0:
		return
	cooldowns["melee"] = 0.42
	var suit_g := float(GameState.get_current_suit().get("gauntlet", 1.0))
	var forge_m := float(GameState.forge_modifiers.get("melee_mult", 1.0))
	var dmg := 48.0 * suit_g * forge_m * _damage_mult()
	var impact := pilot.global_position + pilot.get_aim_dir() * 3.8 + Vector3(0, 1.2, 0)
	_spawn_wave(impact, 6.2, Color(1.0, 0.65, 0.25), 0.28)
	AudioManager.play_impact(true)
	pilot.add_shake(0.14, 0.16)
	damage_dealt.emit(impact, 6.5, dmg, "melee")
	_register_hit(dmg)


func fire_fracture() -> void:
	if float(cooldowns.get("fracture", 0.0)) > 0.0:
		return
	cooldowns["fracture"] = 4.5
	var hit := _trace_aim(95.0)
	var dmg := 140.0 * _damage_mult()
	_spawn_wave(hit["point"], 22.0, Color(1.0, 0.48, 0.2), 0.55)
	AudioManager.play_sonic_boom()
	pilot.add_shake(0.28, 0.3)
	damage_dealt.emit(hit["point"], 22.0, dmg, "fracture")
	_register_hit(dmg)
	skill_fired.emit("fracture", 4.5)


func fire_nanoblades() -> void:
	if float(cooldowns.get("nanoblades", 0.0)) > 0.0:
		return
	cooldowns["nanoblades"] = 1.6
	var hit := pilot.global_position + pilot.get_aim_dir() * 5.0 + Vector3(0, 1.2, 0)
	var dmg := 74.0 * _damage_mult()
	_spawn_wave(hit, 7.8, _suit_glow(), 0.3)
	AudioManager.play_trick("dash")
	damage_dealt.emit(hit, 7.8, dmg, "blade")
	_register_hit(dmg)


func deploy_veronica_hulkbuster() -> void:
	if veronica_active:
		return
	veronica_active = true
	_veronica_timer = 35.0
	pilot.suit_rig.scale = Vector3.ONE * 1.68
	pilot.heal(pilot.max_hp)
	_spawn_wave(pilot.global_position, 24.0, Color(1.0, 0.52, 0.18), 0.6)
	AudioManager.play_thunderclap()
	pilot.add_shake(0.32, 0.35)
	GameState.notify("VERONICA  /  Hulkbuster deployed! (35s)", 2.2)


func trigger_signature() -> void:
	if float(cooldowns.get("signature", 0.0)) > 0.0:
		GameState.notify("Signature recharging  /  %.1fs" % float(cooldowns["signature"]), 0.9)
		return
	var spec := GameState.get_current_suit()
	var sig: Dictionary = DataRegistry.get_signature_for_suit(str(spec.get("title", "")))
	var cd := float(sig.get("cd", 8.0))
	cooldowns["signature"] = cd
	var origin := pilot.global_position + Vector3(0, 1.35, 0)
	var hit := _trace_aim(125.0)
	var sig_id: String = sig.get("id", "arc_overburst")
	var dmg := 125.0 * _damage_mult()

	match sig_id:
		"mk85_lightning":
			_spawn_beam(origin, hit["point"], Color(0.55, 0.94, 1.0), 0.36, 0.42)
			_spawn_wave(hit["point"], 20.0, Color(0.45, 0.92, 1.0), 0.5)
			AudioManager.play_lightning()
			damage_dealt.emit(hit["point"], 20.0, dmg * 1.35, "beam")
		"rescue_pulse":
			pilot.heal(45.0)
			pilot.energy = 1.0
			_spawn_wave(origin, 26.0, Color(0.28, 1.0, 0.68), 0.55)
			AudioManager.play_power_shift()
			damage_dealt.emit(origin, 22.0, dmg * 0.7, "shock")
		"starboost_drop":
			pilot.velocity += Vector3.UP * 22.0 + pilot.get_aim_dir() * 36.0
			_spawn_wave(origin, 22.0, Color(0.65, 0.92, 1.0), 0.45)
			AudioManager.play_sonic_boom()
			damage_dealt.emit(origin, 18.0, dmg * 1.1, "shock")
		"stealth_blink":
			var hit_pt: Vector3 = hit["point"]
			var blink_dist: float = minf(28.0, origin.distance_to(hit_pt) - 2.0)
			pilot.global_position += pilot.get_aim_dir() * maxf(0.0, blink_dist)
			_spawn_wave(pilot.global_position + Vector3(0, 1.2, 0), 14.0, Color(0.35, 0.92, 1.0), 0.35)
			AudioManager.play_trick("dash")
			damage_dealt.emit(pilot.global_position, 14.0, dmg * 1.25, "shock")
		"cent_rail":
			for i in [-1, 0, 1]:
				var spread := pilot.global_transform.basis.x * float(i) * 2.2
				_spawn_beam(origin, hit["point"] + spread, Color(1.0, 0.88, 0.42), 0.2, 0.3)
			AudioManager.play_sonic_boom()
			damage_dealt.emit(hit["point"], 14.0, dmg * 1.2, "pulse")
		_:
			_spawn_wave(origin, 20.0, _suit_glow(), 0.45)
			AudioManager.play_impact(true)
			damage_dealt.emit(origin, 18.0, dmg, "shock")

	pilot.add_shake(0.22, 0.26)
	GameState.notify("SIGNATURE  /  %s" % sig.get("name", "ARC OVERBURST NOVA"), 1.6)
	skill_fired.emit("signature", cd)
	_register_hit(dmg)


func _register_hit(amount: float) -> void:
	combo_hits += 1
	combo_timer = 4.0
	var mult := mini(8, 1 + int(combo_hits / 4))
	combo_score += int(roundf(amount * float(mult)))
	if combo_hits > int(SaveManager.data["records"].get("high_combo", 0)):
		SaveManager.data["records"]["high_combo"] = combo_hits
	combo_updated.emit(combo_hits, mult, combo_score)


func _spawn_beam(from: Vector3, to: Vector3, color: Color, radius: float, dur: float) -> void:
	var length := from.distance_to(to)
	if length < 0.1:
		return
	var inst := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = radius
	cyl.bottom_radius = radius
	cyl.height = length
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = color
	inst.material_override = mat
	inst.mesh = cyl
	get_tree().current_scene.add_child(inst)
	var mid := (from + to) * 0.5
	inst.global_position = mid
	inst.look_at(to, Vector3.UP)
	inst.rotate_object_local(Vector3.RIGHT, PI * 0.5)
	_fx_nodes.append({"node": inst, "t": 0.0, "dur": dur, "kind": "beam", "size": 1.0})


func _spawn_wave(at: Vector3, radius: float, color: Color, dur: float) -> void:
	var inst := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 0.72
	torus.outer_radius = 1.0
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = color
	inst.material_override = mat
	inst.mesh = torus
	get_tree().current_scene.add_child(inst)
	inst.global_position = at
	_fx_nodes.append({"node": inst, "t": 0.0, "dur": dur, "kind": "wave", "size": radius})
