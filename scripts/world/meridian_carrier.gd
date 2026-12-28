extends Node3D
class_name MeridianCarrier
## High-altitude Meridian Skyport carrier decoded from data/generated/carrier33.json.
## Includes 4 destructible rotor turbines that tilt the flight deck when knocked out.

signal rotor_destroyed(remaining: int)

var deck_body: AnimatableBody3D
var rotors: Array[Dictionary] = []
var target_tilt := Vector2.ZERO
var _current_tilt := Vector2.ZERO
var _clock: float = 0.0


func _ready() -> void:
	position = Vector3(0.0, 220.0, -240.0)
	deck_body = AnimatableBody3D.new()
	deck_body.name = "MeridianDeck"
	add_child(deck_body)

	var decoded := GeometryDecoder.build_polyline_deck_group("carrier33", 0.05, Color(0.24, 0.28, 0.34))
	deck_body.add_child(decoded)

	var deck_mesh := GeometryDecoder.build_box_mesh(Vector3(78.0, 4.2, 165.0), Color(0.18, 0.22, 0.28), 0.6, 0.42)
	deck_body.add_child(deck_mesh)
	var col := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(78.0, 4.2, 165.0)
	col.shape = shape
	deck_body.add_child(col)

	var rotor_offsets := [
		Vector3(-48.0, 0.0, -52.0),
		Vector3(48.0, 0.0, -52.0),
		Vector3(-48.0, 0.0, 52.0),
		Vector3(48.0, 0.0, 52.0),
	]
	for i in range(rotor_offsets.size()):
		var r_root := Node3D.new()
		r_root.position = rotor_offsets[i]
		var ring := GeometryDecoder.build_cylinder_mesh(16.0, 16.0, 3.0, Color(0.28, 0.32, 0.38), 20)
		r_root.add_child(ring)
		var glow := GeometryDecoder.build_cylinder_mesh(12.5, 12.5, 0.8, Color(0.35, 0.85, 1.0), 16, 1.8)
		glow.position = Vector3(0, -1.6, 0)
		r_root.add_child(glow)
		deck_body.add_child(r_root)
		rotors.append({
			"node": r_root,
			"glow": glow,
			"offset": rotor_offsets[i],
			"hp": 180.0,
			"destroyed": false,
		})


func damage_area(origin: Vector3, radius: float, amount: float) -> bool:
	var hit_any := false
	for r in rotors:
		if bool(r["destroyed"]):
			continue
		var r_pos: Vector3 = r["node"].global_position
		if origin.distance_to(r_pos) <= radius + 16.0:
			hit_any = true
			r["hp"] = float(r["hp"]) - amount
			if float(r["hp"]) <= 0.0:
				r["destroyed"] = true
				r["glow"].visible = false
				AudioManager.play_sonic_boom()
				_recompute_tilt()
	return hit_any


func _recompute_tilt() -> void:
	var tx := 0.0
	var tz := 0.0
	var alive := 0
	for r in rotors:
		if bool(r["destroyed"]):
			var off: Vector3 = r["offset"]
			tx += signf(off.z) * 0.09
			tz += -signf(off.x) * 0.11
		else:
			alive += 1
	target_tilt = Vector2(tx, tz)
	rotor_destroyed.emit(alive)
	GameState.notify("MERIDIAN  /  Rotor offline (%d remaining) — deck tilting!" % alive, 2.0)


func _process(delta: float) -> void:
	_clock += delta
	_current_tilt = _current_tilt.lerp(target_tilt, 1.0 - exp(-delta * 1.4))
	deck_body.rotation.x = _current_tilt.x + sin(_clock * 0.35) * 0.012
	deck_body.rotation.z = _current_tilt.y + cos(_clock * 0.28) * 0.012
	deck_body.position.y = sin(_clock * 0.45) * 1.4
