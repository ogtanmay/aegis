extends Node3D
class_name SideLocations
## Builds AEGIS's secondary explorable spaces:
## Northstar Pier (Ferris wheel & coaster), Grand Prix (coastal F1 circuit),
## Arctic Outpost (cryo biome), and Hall of Armor (4 wings, 37 pedestals).

var active_location: String = ""
var _spinner_nodes: Array[Node3D] = []
var _lap_timer: float = 0.0
var _hall_pedestals: Array[Node3D] = []


func clear_location() -> void:
	active_location = ""
	_spinner_nodes.clear()
	_hall_pedestals.clear()
	for c in get_children():
		c.queue_free()


func load_location(kind: String) -> Vector3:
	clear_location()
	active_location = kind
	match kind:
		"pier":
			return _build_northstar_pier()
		"grand_prix":
			return _build_grand_prix()
		"arctic":
			return _build_arctic_outpost()
		"hall":
			return _build_hall_of_armor()
	return Vector3(0, 2, 0)


func _build_northstar_pier() -> Vector3:
	var base := Vector3(-180, 0, 210)
	var deck := GeometryDecoder.build_box_mesh(Vector3(38, 2.0, 120), Color(0.42, 0.31, 0.22), 0.08, 0.78)
	deck.position = base + Vector3(0, 1.0, 0)
	add_child(deck)
	# Iconic Ferris wheel
	var wheel_pivot := Node3D.new()
	wheel_pivot.position = base + Vector3(0, 28.0, -18.0)
	var rim := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 20.0
	torus.outer_radius = 21.5
	var wmat := StandardMaterial3D.new()
	wmat.albedo_color = Color(1.0, 0.72, 0.32)
	wmat.emission_enabled = true
	wmat.emission = Color(1.0, 0.65, 0.22)
	wmat.emission_energy_multiplier = 1.4
	torus.material = wmat
	rim.mesh = torus
	rim.rotation_degrees = Vector3(90, 0, 0)
	wheel_pivot.add_child(rim)
	for i in range(12):
		var a := float(i) * TAU / 12.0
		var cabin := GeometryDecoder.build_box_mesh(Vector3(2.2, 2.2, 2.2), Color(0.32, 0.85, 1.0), 0.4, 0.3, Color(0.32, 0.85, 1.0), 0.8)
		cabin.position = Vector3(cos(a) * 20.8, sin(a) * 20.8, 0)
		wheel_pivot.add_child(cabin)
	add_child(wheel_pivot)
	_spinner_nodes.append(wheel_pivot)
	GameState.notify("NORTHSTAR PIER  /  Board the Ferris wheel & explore the midway", 2.0)
	return base + Vector3(0, 4.0, 45.0)


func _build_grand_prix() -> Vector3:
	_lap_timer = 0.0
	var base := Vector3(260, 0.5, 220)
	for i in range(28):
		var a := float(i) * TAU / 28.0
		var seg := GeometryDecoder.build_box_mesh(Vector3(16.0, 0.8, 22.0), Color(0.14, 0.15, 0.18), 0.1, 0.9)
		seg.position = base + Vector3(cos(a) * 95.0, 0.0, sin(a) * 65.0)
		seg.rotation.y = -a
		add_child(seg)
		if i % 4 == 0:
			var curb := GeometryDecoder.build_box_mesh(Vector3(16.5, 1.0, 2.0), Color(0.95, 0.25, 0.2), 0.2, 0.7)
			curb.position = seg.position + Vector3(0, 0.15, 0)
			curb.rotation.y = seg.rotation.y
			add_child(curb)
	GameState.notify("GRAND PRIX  /  Coastal F1 circuit ready — hold Shift to boost!", 2.0)
	return base + Vector3(95.0, 3.0, 0.0)


func _build_arctic_outpost() -> Vector3:
	var base := Vector3(0, 0, -560)
	var ice := GeometryDecoder.build_box_mesh(Vector3(420, 2.0, 420), Color(0.84, 0.92, 0.98), 0.12, 0.35)
	ice.position = base - Vector3(0, 1.0, 0)
	add_child(ice)
	for i in range(22):
		var a := float(i) * 0.42
		var r := 65.0 + float(i % 4) * 34.0
		var h := 24.0 + float(i % 5) * 18.0
		var peak := GeometryDecoder.build_cylinder_mesh(2.0, 14.0, h, Color(0.76, 0.89, 0.98), 6)
		peak.position = base + Vector3(cos(a) * r, h * 0.5, sin(a) * r)
		add_child(peak)
	var beacon := GeometryDecoder.build_cylinder_mesh(2.5, 3.5, 22.0, Color(0.35, 0.88, 1.0), 12, 2.2)
	beacon.position = base + Vector3(0, 11.0, 0)
	add_child(beacon)
	GameState.notify("ARCTIC OUTPOST  /  Cryo biome active", 2.0)
	return base + Vector3(0, 4.0, 42.0)


func _build_hall_of_armor() -> Vector3:
	var base := Vector3(0, 0, 0)
	var floor_mesh := GeometryDecoder.build_box_mesh(Vector3(76, 1.0, 42), Color(0.08, 0.11, 0.16), 0.65, 0.22)
	floor_mesh.position = base - Vector3(0, 0.5, 0)
	add_child(floor_mesh)
	var col_floor := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(76, 1.0, 42)
	cs.shape = bs
	cs.position = base - Vector3(0, 0.5, 0)
	col_floor.add_child(cs)
	add_child(col_floor)

	# 37 display bays across 4 wings
	var suits_total := DataRegistry.suits.size()
	for i in range(suits_total):
		var spec := DataRegistry.get_suit(i)
		var col_idx := i % 10
		var row_idx := int(i / 10)
		var p := Vector3(-27.0 + float(col_idx) * 6.0, 0.0, -14.0 + float(row_idx) * 8.5)
		var pad := GeometryDecoder.build_cylinder_mesh(1.3, 1.4, 0.35, Color(0.18, 0.23, 0.3), 16)
		pad.position = p + Vector3(0, 0.17, 0)
		add_child(pad)
		var glow := Color.html(spec.get("color", "#5cecff"))
		var armor := GeometryDecoder.build_box_mesh(Vector3(0.85, 2.0, 0.55), Color.html(spec.get("finish", ["#444","#444","#be0712"])[2]), 0.78, 0.24, glow, 0.45)
		armor.position = p + Vector3(0, 1.35, 0)
		add_child(armor)
		_hall_pedestals.append(armor)

	GameState.notify("HALL OF ARMOR  /  37 suits across 4 wings · Press C to cycle Tony outfits", 2.4)
	return Vector3(0, 1.2, 16.0)


func _process(delta: float) -> void:
	for s in _spinner_nodes:
		if is_instance_valid(s):
			s.rotate_z(delta * 0.22)
	if active_location == "grand_prix":
		_lap_timer += delta
