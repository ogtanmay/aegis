extends Node3D
class_name CityWorld
## Generates and manages the destructible Manhattan skyline, asphalt streets,
## Stark Tower + balcony launch pad, harbor ocean & moving boat, bridges,
## traffic cars, streetlights, and instant city restoration.

const WATER_SHADER := preload("res://shaders/harbor_water.gdshader")

var buildings: Array[Dictionary] = []
var debris_nodes: Array[Dictionary] = []
var traffic_cars: Array[Dictionary] = []
var harbor_boat: AnimatableBody3D
var tower_root: Node3D
var stark_balcony_pos := Vector3(0.0, 142.0, -24.0)
var _boat_clock: float = 0.0
var _city_container: Node3D
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.seed = 42036
	_city_container = Node3D.new()
	_city_container.name = "CityContainer"
	add_child(_city_container)
	build_world()


func build_world() -> void:
	for c in _city_container.get_children():
		c.queue_free()
	buildings.clear()
	traffic_cars.clear()
	debris_nodes.clear()

	_build_ground_and_water()
	_build_stark_tower()
	_build_destructible_blocks()
	_build_bridges()
	_build_harbor_boat()
	_build_traffic()


func _build_ground_and_water() -> void:
	# City island slab with asphalt PBR textures if imported
	var ground := StaticBody3D.new()
	ground.name = "CityGround"
	var mesh_inst := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(520.0, 2.0, 520.0)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.16, 0.17, 0.2)
	mat.roughness = 0.88
	var diff_path := "res://assets/textures/asphalt-Diffuse.jpg"
	var norm_path := "res://assets/textures/asphalt-nor_gl.jpg"
	var rough_path := "res://assets/textures/asphalt-Rough.jpg"
	if ResourceLoader.exists(diff_path):
		mat.albedo_texture = load(diff_path)
		mat.uv1_scale = Vector3(24, 24, 1)
	if ResourceLoader.exists(norm_path):
		mat.normal_enabled = true
		mat.normal_texture = load(norm_path)
	if ResourceLoader.exists(rough_path):
		mat.roughness_texture = load(rough_path)
	box.material = mat
	mesh_inst.mesh = box
	mesh_inst.position = Vector3(0, -1.0, 0)
	ground.add_child(mesh_inst)

	var col := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(520.0, 2.0, 520.0)
	col.shape = shape
	col.position = Vector3(0, -1.0, 0)
	ground.add_child(col)
	_city_container.add_child(ground)

	# Harbor ocean surrounding the island
	var water := MeshInstance3D.new()
	water.name = "HarborWater"
	var plane := PlaneMesh.new()
	plane.size = Vector2(3600.0, 3600.0)
	plane.subdivide_width = 96
	plane.subdivide_depth = 96
	var wmat := ShaderMaterial.new()
	wmat.shader = WATER_SHADER
	plane.material = wmat
	water.mesh = plane
	water.position = Vector3(0, -2.4, 0)
	_city_container.add_child(water)


func _build_stark_tower() -> void:
	tower_root = Node3D.new()
	tower_root.name = "StarkTower"
	var glb_path := "res://assets/models/tower.glb"
	if ResourceLoader.exists(glb_path):
		var packed: Resource = load(glb_path)
		if packed is PackedScene:
			var inst: Node = (packed as PackedScene).instantiate()
			inst.position = Vector3(0, 0, -40)
			tower_root.add_child(inst)
	else:
		var body := GeometryDecoder.build_box_mesh(Vector3(36, 155, 34), Color(0.18, 0.25, 0.34), 0.72, 0.22)
		body.position = Vector3(0, 77.5, -40)
		tower_root.add_child(body)
		var crown := GeometryDecoder.build_box_mesh(Vector3(24, 30, 22), Color(0.12, 0.18, 0.26), 0.85, 0.18, Color(0.32, 0.82, 1.0), 1.4)
		crown.position = Vector3(0, 168, -40)
		tower_root.add_child(crown)

	# Balcony dive launch pad
	var pad := StaticBody3D.new()
	pad.name = "PenthouseLaunchPad"
	var pmesh := GeometryDecoder.build_box_mesh(Vector3(22, 1.4, 16), Color(0.22, 0.26, 0.32), 0.6, 0.35, Color(1.0, 0.75, 0.3), 0.8)
	pad.add_child(pmesh)
	var pcol := CollisionShape3D.new()
	var pshape := BoxShape3D.new()
	pshape.size = Vector3(22, 1.4, 16)
	pcol.shape = pshape
	pad.add_child(pcol)
	pad.position = stark_balcony_pos - Vector3(0, 0.7, 0)
	tower_root.add_child(pad)
	_city_container.add_child(tower_root)


func _build_destructible_blocks() -> void:
	for gx in range(-4, 5):
		for gz in range(-4, 5):
			if abs(gx) <= 0 and abs(gz) <= 1:
				continue # Keep central plaza & Stark Tower clear
			if (gx + gz) % 2 != 0 and abs(gx) < 3 and abs(gz) < 3:
				continue # Open boulevard sightlines
			var x := float(gx) * 52.0
			var z := float(gz) * 52.0
			var w := _rng.randf_range(20.0, 32.0)
			var d := _rng.randf_range(20.0, 32.0)
			var h := _rng.randf_range(28.0, 122.0)
			var col_val := Color(
				_rng.randf_range(0.18, 0.36),
				_rng.randf_range(0.22, 0.38),
				_rng.randf_range(0.28, 0.45)
			)
			_spawn_building(Vector3(x, 0.0, z), Vector3(w, h, d), col_val)


func _spawn_building(base_pos: Vector3, size: Vector3, color: Color) -> void:
	var body := StaticBody3D.new()
	body.position = base_pos + Vector3(0, size.y * 0.5, 0)
	var mesh_inst := GeometryDecoder.build_box_mesh(size, color, 0.38, 0.42)
	body.add_child(mesh_inst)

	# Glowing rooftop beacon strip
	var trim := GeometryDecoder.build_box_mesh(Vector3(size.x * 0.96, 0.8, size.z * 0.96), Color(0.95, 0.72, 0.38), 0.5, 0.2, Color(1.0, 0.76, 0.38), 0.9)
	trim.position = Vector3(0, size.y * 0.5 + 0.4, 0)
	body.add_child(trim)

	var col := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = size
	col.shape = shape
	body.add_child(col)
	_city_container.add_child(body)

	buildings.append({
		"body": body,
		"mesh": mesh_inst,
		"pos": body.position,
		"size": size,
		"hp": 120.0 + size.y * 1.4,
		"max_hp": 120.0 + size.y * 1.4,
		"collapsed": false,
	})


func _build_bridges() -> void:
	for side in [-1.0, 1.0]:
		var bridge := GeometryDecoder.build_box_mesh(Vector3(24.0, 2.2, 220.0), Color(0.24, 0.27, 0.31), 0.4, 0.6)
		bridge.position = Vector3(side * 340.0, 12.0, 0.0)
		_city_container.add_child(bridge)
		for pz in [-75.0, 75.0]:
			var pylon := GeometryDecoder.build_box_mesh(Vector3(4.2, 68.0, 4.2), Color(0.62, 0.28, 0.18), 0.5, 0.4)
			pylon.position = Vector3(side * 340.0, 34.0, pz)
			_city_container.add_child(pylon)


func _build_harbor_boat() -> void:
	harbor_boat = AnimatableBody3D.new()
	harbor_boat.name = "HarborFerry"
	var hull := GeometryDecoder.build_box_mesh(Vector3(14.0, 3.6, 46.0), Color(0.22, 0.26, 0.32), 0.4, 0.5)
	hull.position = Vector3(0, 1.2, 0)
	harbor_boat.add_child(hull)
	var deck := GeometryDecoder.build_box_mesh(Vector3(13.2, 0.6, 42.0), Color(0.45, 0.34, 0.26), 0.1, 0.78)
	deck.position = Vector3(0, 3.1, 0)
	harbor_boat.add_child(deck)
	var cabin := GeometryDecoder.build_box_mesh(Vector3(8.5, 5.2, 10.0), Color(0.85, 0.88, 0.92), 0.2, 0.45)
	cabin.position = Vector3(0, 5.8, -8.0)
	harbor_boat.add_child(cabin)
	var col := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(14.0, 3.8, 46.0)
	col.shape = shape
	col.position = Vector3(0, 1.5, 0)
	harbor_boat.add_child(col)
	harbor_boat.position = Vector3(0, -1.8, 360.0)
	_city_container.add_child(harbor_boat)


func _build_traffic() -> void:
	for i in range(18):
		var lane := -1.0 if i % 2 == 0 else 1.0
		var axis_x := i < 9
		var color := Color.from_hsv(fmod(i * 0.17, 1.0), 0.55, 0.82)
		var car := GeometryDecoder.build_box_mesh(Vector3(2.2, 1.4, 4.4), color, 0.65, 0.28)
		var offset := -220.0 + float(i % 9) * 52.0
		if axis_x:
			car.position = Vector3(offset, 0.7, lane * 18.0)
			car.rotation.y = PI * 0.5
		else:
			car.position = Vector3(lane * 18.0, 0.7, offset)
		_city_container.add_child(car)
		traffic_cars.append({"node": car, "axis_x": axis_x, "dir": lane, "speed": 14.0 + float(i % 5) * 2.5})


func damage_area(origin: Vector3, radius: float, amount: float) -> int:
	var hits := 0
	for b in buildings:
		if bool(b["collapsed"]):
			continue
		var b_pos: Vector3 = b["pos"]
		var b_size: Vector3 = b["size"]
		var dist: float = origin.distance_to(b_pos) - maxf(b_size.x, b_size.z) * 0.45
		if dist <= radius:
			b["hp"] = float(b["hp"]) - amount
			hits += 1
			GameState.record_stat_add("damaged_area_m2", amount * 0.42)
			_spawn_debris(origin, 5)
			if float(b["hp"]) <= 0.0:
				_collapse_building(b)
	return hits


func _collapse_building(b: Dictionary) -> void:
	b["collapsed"] = true
	var body: StaticBody3D = b["body"]
	body.visible = false
	var col := body.find_child("CollisionShape3D", false, false)
	if col is CollisionShape3D:
		col.disabled = true
	GameState.record_stat_add("collapses", 1)
	AudioManager.play_sonic_boom()
	_spawn_debris(b["pos"], 14)


func _spawn_debris(at: Vector3, count: int) -> void:
	for _i in range(count):
		if debris_nodes.size() > 140:
			var old: Dictionary = debris_nodes.pop_front()
			if is_instance_valid(old["node"]):
				old["node"].queue_free()
		var d := GeometryDecoder.build_box_mesh(Vector3.ONE * _rng.randf_range(0.6, 2.2), Color(0.32, 0.34, 0.38), 0.15, 0.85)
		d.position = at + Vector3(_rng.randf_range(-4, 4), _rng.randf_range(0, 6), _rng.randf_range(-4, 4))
		_city_container.add_child(d)
		debris_nodes.append({
			"node": d,
			"vel": Vector3(_rng.randf_range(-16, 16), _rng.randf_range(6, 22), _rng.randf_range(-16, 16)),
			"life": 3.5,
		})


func _process(delta: float) -> void:
	# Moving harbor boat
	_boat_clock += delta
	if harbor_boat != null:
		harbor_boat.position.x = sin(_boat_clock * 0.08) * 190.0
		harbor_boat.position.z = 360.0 + cos(_boat_clock * 0.08) * 42.0
		harbor_boat.rotation.y = cos(_boat_clock * 0.08) * 0.35 + PI * 0.5

	# Traffic loop
	for c in traffic_cars:
		var node: Node3D = c["node"]
		var spd := float(c["speed"]) * float(c["dir"])
		if bool(c["axis_x"]):
			node.position.x += spd * delta
			if absf(node.position.x) > 240.0:
				node.position.x = -node.position.x * 0.98
		else:
			node.position.z += spd * delta
			if absf(node.position.z) > 240.0:
				node.position.z = -node.position.z * 0.98

	# Debris simulation
	var idx := debris_nodes.size() - 1
	while idx >= 0:
		var d: Dictionary = debris_nodes[idx]
		d["life"] = float(d["life"]) - delta
		var node: Node3D = d["node"]
		if float(d["life"]) <= 0.0 or not is_instance_valid(node):
			if is_instance_valid(node):
				node.queue_free()
			debris_nodes.remove_at(idx)
		else:
			var v: Vector3 = d["vel"]
			v.y -= 24.0 * delta
			node.position += v * delta
			if node.position.y < 0.5:
				node.position.y = 0.5
				v.y *= -0.35
				v.x *= 0.72
				v.z *= 0.72
			d["vel"] = v
			node.rotate_x(delta * 2.1)
			node.rotate_z(delta * 1.4)
		idx -= 1
