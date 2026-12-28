extends Node3D
class_name GateRunMode
## Timed aerial flight course with glowing gates and persisted best-time records.

signal race_updated(gate_idx: int, total: int, elapsed: float, finished: bool)

var active: bool = false
var gates: Array[Vector3] = [
	Vector3(0, 28, -40),
	Vector3(38, 42, -110),
	Vector3(-26, 62, -165),
	Vector3(-82, 48, -110),
	Vector3(-90, 36, -15),
	Vector3(-34, 54, 65),
	Vector3(48, 66, 85),
	Vector3(105, 42, 22),
	Vector3(64, 30, -24),
	Vector3(0, 28, -40),
]
var gate_nodes: Array[MeshInstance3D] = []
var current_gate: int = 0
var elapsed: float = 0.0
var _pilot: PilotController


func start(pilot_ref: PilotController) -> void:
	stop()
	_pilot = pilot_ref
	active = true
	current_gate = 0
	elapsed = 0.0
	for i in range(gates.size()):
		var ring := MeshInstance3D.new()
		var torus := TorusMesh.new()
		torus.inner_radius = 9.0
		torus.outer_radius = 10.6
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color(1.0, 0.78, 0.28) if i == 0 else Color(0.32, 0.85, 1.0)
		torus.material = mat
		ring.mesh = torus
		ring.position = gates[i]
		ring.rotation_degrees = Vector3(90, 0, 0)
		add_child(ring)
		gate_nodes.append(ring)
	race_updated.emit(0, gates.size(), 0.0, false)
	GameState.notify("GATE RUN  /  Fly through all %d glowing gates!" % gates.size(), 2.0)


func stop() -> void:
	active = false
	for g in gate_nodes:
		if is_instance_valid(g):
			g.queue_free()
	gate_nodes.clear()


func _process(delta: float) -> void:
	if not active or _pilot == null or GameState.paused:
		return
	elapsed += delta
	var target := gates[current_gate]
	if _pilot.global_position.distance_to(target) <= 13.5:
		gate_nodes[current_gate].visible = false
		current_gate += 1
		AudioManager.play_power_shift()
		if current_gate >= gates.size():
			active = false
			var prev_best := float(SaveManager.data["records"].get("best_gate_time", 0.0))
			if prev_best <= 0.0 or elapsed < prev_best:
				SaveManager.data["records"]["best_gate_time"] = elapsed
				SaveManager.commit()
			race_updated.emit(gates.size(), gates.size(), elapsed, true)
			GameState.notify("COURSE COMPLETE  /  %.2fs!" % elapsed, 2.8)
			return
		var next_mat: StandardMaterial3D = gate_nodes[current_gate].mesh.material
		next_mat.albedo_color = Color(1.0, 0.78, 0.28)
	race_updated.emit(current_gate, gates.size(), elapsed, false)
