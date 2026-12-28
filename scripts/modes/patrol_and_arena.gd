extends Node3D
class_name PatrolAndArena
## Runs City Patrol (street gang encounters, completes Campaign Chapter 03)
## and Combat Sim (wave endurance with high-wave record persistence).

signal wave_updated(mode_label: String, wave: int, remaining: int)

var active: bool = false
var is_arena: bool = false
var wave: int = 1
var enemies: Array[Dictionary] = []
var _pilot: PilotController
var _attack_clock: float = 0.0


func start(pilot_ref: PilotController, arena_mode: bool) -> void:
	stop()
	_pilot = pilot_ref
	is_arena = arena_mode
	active = true
	wave = 1
	_spawn_wave()


func stop() -> void:
	active = false
	for e in enemies:
		if is_instance_valid(e["node"]):
			e["node"].queue_free()
	enemies.clear()
	AudioManager.set_combat_intensity(0.0)


func _spawn_wave() -> void:
	var count := 3 + wave * (2 if is_arena else 1)
	var center := _pilot.global_position if _pilot != null else Vector3.ZERO
	for i in range(count):
		var a := float(i) * TAU / float(count)
		var pos := Vector3(center.x + cos(a) * 38.0, 2.0 if not is_arena else 14.0 + float(i % 3) * 8.0, center.z + sin(a) * 38.0)
		var col := Color(0.88, 0.24, 0.28) if is_arena else Color(0.75, 0.42, 0.18)
		var enemy := GeometryDecoder.build_box_mesh(Vector3(1.1, 2.0, 0.9), col, 0.65, 0.3, col, 0.6)
		enemy.position = pos
		add_child(enemy)
		enemies.append({"node": enemy, "hp": 55.0 + float(wave) * 18.0})
	AudioManager.set_combat_intensity(0.65)
	var label := "COMBAT SIM" if is_arena else "CITY PATROL"
	wave_updated.emit(label, wave, enemies.size())
	GameState.notify("%s  /  Wave %d (%d hostiles)" % [label, wave, enemies.size()], 1.8)


func damage_area(origin: Vector3, radius: float, amount: float) -> void:
	if not active:
		return
	var idx := enemies.size() - 1
	while idx >= 0:
		var e: Dictionary = enemies[idx]
		var node: Node3D = e["node"]
		if is_instance_valid(node) and origin.distance_to(node.global_position) <= radius + 2.8:
			e["hp"] = float(e["hp"]) - amount
			if float(e["hp"]) <= 0.0:
				node.queue_free()
				enemies.remove_at(idx)
				GameState.record_stat_add("enemies_defeated", 1)
				AudioManager.play_impact(false)
		idx -= 1

	var label := "COMBAT SIM" if is_arena else "CITY PATROL"
	wave_updated.emit(label, wave, enemies.size())
	if enemies.is_empty():
		if not is_arena:
			GameState.complete_campaign_mission("convoy")
		else:
			if wave > int(SaveManager.data["records"].get("best_arena_wave", 0)):
				SaveManager.data["records"]["best_arena_wave"] = wave
				SaveManager.commit()
		wave += 1
		_spawn_wave()


func _process(delta: float) -> void:
	if not active or _pilot == null or GameState.paused:
		return
	_attack_clock += delta
	var target := _pilot.global_position
	for e in enemies:
		var node: Node3D = e["node"]
		if not is_instance_valid(node):
			continue
		var dir := (target - node.global_position)
		if dir.length() > 14.0:
			node.global_position += dir.normalized() * (8.5 if is_arena else 5.0) * delta
	if _attack_clock >= 2.2:
		_attack_clock = 0.0
		for e in enemies:
			var node: Node3D = e["node"]
			if is_instance_valid(node) and node.global_position.distance_to(target) < 26.0:
				_pilot.apply_damage(4.0 + float(wave) * 0.8)
				break
