extends Node3D
class_name InvasionMode
## Manages the Invasion campaign: sky-breach portal (with glancing rim-slide physics),
## shield relays protecting the central tower, reinforcement craft, and rift sealing.

const PORTAL_SHADER := preload("res://shaders/portal_flux.gdshader")

signal invasion_cleared
signal relays_updated(remaining: int, total: int)

var active: bool = false
var portal_node: MeshInstance3D
var portal_center := Vector3(0.0, 295.0, -40.0)
var portal_ring_radius: float = 44.0
var portal_tube_radius: float = 7.5
var relays: Array[Dictionary] = []
var drones: Array[Dictionary] = []
var _clock: float = 0.0


func start(pilot: PilotController) -> void:
	stop()
	active = true
	AudioManager.set_combat_intensity(0.85)
	_build_portal()
	_spawn_relays()
	_spawn_fleet_drones(pilot.global_position)
	GameState.notify("INVASION  /  Destroy the shield relays to collapse the sky breach!", 2.8)


func stop() -> void:
	active = false
	for c in get_children():
		c.queue_free()
	relays.clear()
	drones.clear()
	portal_node = null
	AudioManager.set_combat_intensity(0.0)


func _build_portal() -> void:
	portal_node = MeshInstance3D.new()
	portal_node.name = "SkyBreachPortal"
	var plane := PlaneMesh.new()
	plane.size = Vector2(portal_ring_radius * 2.4, portal_ring_radius * 2.4)
	var sm := ShaderMaterial.new()
	sm.shader = PORTAL_SHADER
	plane.material = sm
	portal_node.mesh = plane
	portal_node.position = portal_center
	portal_node.rotation_degrees = Vector3(68, 0, 0)
	add_child(portal_node)


func _spawn_relays() -> void:
	var positions := [
		Vector3(-92, 64, -95),
		Vector3(96, 78, -90),
		Vector3(-108, 52, 48),
		Vector3(102, 92, 54),
	]
	for i in range(positions.size()):
		var p: Vector3 = positions[i]
		var pylon := GeometryDecoder.build_cylinder_mesh(2.4, 3.2, 18.0, Color(0.18, 0.25, 0.36), 12)
		pylon.position = p
		add_child(pylon)
		var orb := GeometryDecoder.build_cylinder_mesh(3.2, 3.2, 3.2, Color(0.32, 0.85, 1.0), 16, 2.5)
		orb.position = p + Vector3(0, 10.5, 0)
		add_child(orb)
		relays.append({"node": pylon, "orb": orb, "pos": p + Vector3(0, 8.0, 0), "hp": 160.0, "destroyed": false})
	relays_updated.emit(relays.size(), relays.size())


func _spawn_fleet_drones(center: Vector3) -> void:
	# Verify fleet33 JSON metadata loaded cleanly for hull reference
	var _fleet_data: Variant = DataRegistry.get_generated("fleet33")
	for i in range(8):
		var a := float(i) * TAU / 8.0
		var craft := GeometryDecoder.build_box_mesh(Vector3(3.4, 1.1, 5.2), Color(0.28, 0.3, 0.34), 0.72, 0.32, Color(1.0, 0.52, 0.18), 0.9)
		craft.position = Vector3(center.x + cos(a) * 85.0, 90.0 + float(i % 3) * 28.0, center.z + sin(a) * 85.0)
		add_child(craft)
		drones.append({"node": craft, "hp": 75.0, "angle": a, "radius": 65.0 + float(i % 3) * 24.0, "height": craft.position.y})


func damage_area(origin: Vector3, radius: float, amount: float) -> void:
	if not active:
		return
	var alive_relays := 0
	for r in relays:
		if bool(r["destroyed"]):
			continue
		if origin.distance_to(r["pos"]) <= radius + 8.0:
			r["hp"] = float(r["hp"]) - amount
			if float(r["hp"]) <= 0.0:
				r["destroyed"] = true
				r["orb"].visible = false
				AudioManager.play_sonic_boom()
				GameState.record_stat_add("incidents_resolved", 1)
				GameState.notify("RELAY DESTROYED!", 1.4)
		if not bool(r["destroyed"]):
			alive_relays += 1

	var idx := drones.size() - 1
	while idx >= 0:
		var d: Dictionary = drones[idx]
		var node: Node3D = d["node"]
		if is_instance_valid(node) and origin.distance_to(node.global_position) <= radius + 5.0:
			d["hp"] = float(d["hp"]) - amount
			if float(d["hp"]) <= 0.0:
				node.queue_free()
				drones.remove_at(idx)
				GameState.record_stat_add("enemies_defeated", 1)
				AudioManager.play_impact(true)
		idx -= 1

	relays_updated.emit(alive_relays, relays.size())
	if alive_relays == 0 and active:
		active = false
		if portal_node != null:
			portal_node.visible = false
		GameState.complete_campaign_mission("riftfall")
		GameState.notify("RIFT SEALED  /  Northstar City saved!", 3.0)
		AudioManager.play_thunderclap()
		invasion_cleared.emit()


func apply_pilot_portal_physics(pilot: PilotController) -> void:
	if active and portal_node != null and portal_node.visible:
		pilot.apply_portal_rim_slide(portal_center, portal_ring_radius, portal_tube_radius)


func _process(delta: float) -> void:
	if not active or GameState.paused:
		return
	_clock += delta
	for d in drones:
		var node: Node3D = d["node"]
		if not is_instance_valid(node):
			continue
		var a := float(d["angle"]) + _clock * 0.42
		node.position = Vector3(cos(a) * float(d["radius"]), float(d["height"]) + sin(_clock * 1.5 + a) * 6.0, -40.0 + sin(a) * float(d["radius"]))
		node.rotation.y = -a
