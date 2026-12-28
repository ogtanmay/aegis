extends Node3D
class_name BossController
## Multi-phase armored boss encounters covering all 7 AEGIS bosses:
## iron_monger, whiplash, hammer_drones, crimson_dynamo, ultron, blizzard, madame_masque.

signal boss_state_changed(active: bool, title: String, phase: String, hp_ratio: float)
signal boss_defeated(boss_id: String)

const BARRIER_SHADER := preload("res://shaders/boss_barrier.gdshader")

var active: bool = false
var boss_id: String = ""
var boss_spec: Dictionary = {}
var hp: float = 0.0
var max_hp: float = 100.0
var phase: int = 1
var body_node: Node3D
var barrier_node: MeshInstance3D
var _pilot: PilotController
var _attack_timer: float = 2.4
var _clock: float = 0.0


func spawn_boss(id: String, pilot_ref: PilotController, spawn_pos: Vector3) -> void:
	clear_boss()
	_pilot = pilot_ref
	boss_id = id
	boss_spec = DataRegistry.get_boss(id)
	if boss_spec.is_empty():
		return
	max_hp = float(boss_spec.get("hp", 920.0))
	hp = max_hp
	phase = 1
	active = true
	_attack_timer = 2.2

	var pal: Dictionary = DataRegistry.boss_palettes.get(id, {"primary": "#46505e", "secondary": "#232932", "trim": "#8b95a3", "glow": "#ff8e3c"})
	var sc := float(boss_spec.get("scale", 1.7))

	body_node = Node3D.new()
	body_node.name = "Boss_%s" % id
	body_node.position = spawn_pos
	body_node.scale = Vector3.ONE * sc
	add_child(body_node)

	var p_col := Color.html(pal.get("primary", "#46505e"))
	var a_col := Color.html(pal.get("trim", "#8b95a3"))
	var g_col := Color.html(pal.get("glow", "#ff8e3c"))

	var torso := GeometryDecoder.build_box_mesh(Vector3(1.2, 1.4, 0.8), p_col, 0.78, 0.25)
	torso.position = Vector3(0, 1.6, 0)
	body_node.add_child(torso)
	var chest_core := GeometryDecoder.build_cylinder_mesh(0.24, 0.24, 0.14, g_col, 16, 3.0)
	chest_core.rotation_degrees = Vector3(90, 0, 0)
	chest_core.position = Vector3(0, 1.75, -0.45)
	body_node.add_child(chest_core)
	var head := GeometryDecoder.build_box_mesh(Vector3(0.55, 0.55, 0.55), a_col, 0.82, 0.2)
	head.position = Vector3(0, 2.55, 0)
	body_node.add_child(head)
	for side in [-1.0, 1.0]:
		var shoulder := GeometryDecoder.build_box_mesh(Vector3(0.65, 0.6, 0.7), p_col, 0.75, 0.25)
		shoulder.position = Vector3(side * 0.9, 2.05, 0)
		body_node.add_child(shoulder)
		var arm := GeometryDecoder.build_box_mesh(Vector3(0.42, 1.25, 0.42), a_col, 0.7, 0.28)
		arm.position = Vector3(side * 0.95, 1.15, 0)
		body_node.add_child(arm)
		var leg := GeometryDecoder.build_box_mesh(Vector3(0.48, 1.15, 0.52), p_col, 0.72, 0.3)
		leg.position = Vector3(side * 0.38, 0.58, 0)
		body_node.add_child(leg)

	barrier_node = MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = 2.6
	sph.height = 5.2
	var bmat := ShaderMaterial.new()
	bmat.shader = BARRIER_SHADER
	bmat.set_shader_parameter("ink", g_col)
	sph.material = bmat
	barrier_node.mesh = sph
	barrier_node.position = Vector3(0, 1.5, 0)
	body_node.add_child(barrier_node)

	AudioManager.play_alarm()
	AudioManager.set_combat_intensity(0.95)
	GameState.notify(boss_spec.get("callout", "Hostile boss engaging!"), 2.4)
	_emit_state()


func clear_boss() -> void:
	active = false
	if body_node != null and is_instance_valid(body_node):
		body_node.queue_free()
	body_node = null
	barrier_node = null
	AudioManager.set_combat_intensity(0.0)
	boss_state_changed.emit(false, "", "", 0.0)


func damage_area(origin: Vector3, radius: float, amount: float) -> bool:
	if not active or body_node == null:
		return false
	if origin.distance_to(body_node.global_position + Vector3(0, 2.0, 0)) > radius + 5.5:
		return false
	var mult := 0.85 if phase >= 2 else 1.0
	hp = maxf(0.0, hp - amount * mult)
	if barrier_node != null and barrier_node.mesh.material is ShaderMaterial:
		barrier_node.mesh.material.set_shader_parameter("flash", 1.0)
	var ratio := hp / maxf(1.0, max_hp)
	if phase == 1 and ratio < 0.65:
		phase = 2
		GameState.notify("%s  /  PHASE II ESCALATION!" % boss_spec.get("title", "BOSS"), 1.8)
		AudioManager.play_alarm()
	elif phase == 2 and ratio < 0.3:
		phase = 3
		GameState.notify("%s  /  PHASE III OVERLOAD!" % boss_spec.get("title", "BOSS"), 1.8)
		AudioManager.play_sonic_boom()

	_emit_state()
	if hp <= 0.0:
		var defeated_id := boss_id
		GameState.record_stat_add("enemies_defeated", 1)
		if defeated_id == "iron_monger":
			GameState.complete_campaign_mission("monger")
		clear_boss()
		AudioManager.play_thunderclap()
		GameState.notify("TARGET NEUTRALIZED  /  %s" % boss_spec.get("title", "BOSS"), 2.4)
		boss_defeated.emit(defeated_id)
	return true


func _emit_state() -> void:
	var p_label := "PHASE I" if phase == 1 else ("PHASE II" if phase == 2 else "PHASE III")
	boss_state_changed.emit(active, boss_spec.get("title", "BOSS"), p_label, hp / maxf(1.0, max_hp))


func _process(delta: float) -> void:
	if not active or body_node == null or _pilot == null or GameState.paused:
		return
	_clock += delta
	if barrier_node != null and barrier_node.mesh.material is ShaderMaterial:
		var sm: ShaderMaterial = barrier_node.mesh.material
		sm.set_shader_parameter("clock", _clock)
		var f := float(sm.get_shader_parameter("flash"))
		sm.set_shader_parameter("flash", maxf(0.0, f - delta * 3.5))

	# Smooth orbit / hover pursuit
	var target := _pilot.global_position
	var to_pilot := target - body_node.global_position
	var flat := Vector3(to_pilot.x, 0.0, to_pilot.z)
	if flat.length() > 1.0:
		body_node.look_at(body_node.global_position + flat, Vector3.UP)
	var desired_dist := 24.0 if phase == 1 else (18.0 if phase == 2 else 14.0)
	if flat.length() > desired_dist:
		body_node.global_position += flat.normalized() * (14.0 + phase * 4.5) * delta
	var target_y := clampf(target.y + sin(_clock * 1.4) * 5.0, 2.0, 210.0)
	body_node.global_position.y = lerpf(body_node.global_position.y, target_y, 1.0 - exp(-delta * 2.5))

	_attack_timer -= delta
	if _attack_timer <= 0.0:
		_attack_timer = maxf(0.9, 2.8 - float(phase) * 0.65)
		if body_node.global_position.distance_to(target) < 42.0:
			_pilot.apply_damage(9.0 + float(phase) * 3.0)
			AudioManager.play_repulsor(0.65)
