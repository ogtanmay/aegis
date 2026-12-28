extends RefCounted
class_name GeometryDecoder
## Converts AEGIS JSON geometry packs exported from Blender into native Godot ArrayMesh resources.


static func build_box_mesh(size: Vector3, color: Color, metallic: float = 0.25, roughness: float = 0.55, emission: Color = Color.BLACK, emission_energy: float = 0.0) -> MeshInstance3D:
	var inst := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = size
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.metallic = metallic
	mat.roughness = roughness
	if emission_energy > 0.0:
		mat.emission_enabled = true
		mat.emission = emission
		mat.emission_energy_multiplier = emission_energy
	box.material = mat
	inst.mesh = box
	return inst


static func build_cylinder_mesh(top_r: float, bottom_r: float, height: float, color: Color, radial_segments: int = 16, emission_energy: float = 0.0) -> MeshInstance3D:
	var inst := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = top_r
	cyl.bottom_radius = bottom_r
	cyl.height = height
	cyl.radial_segments = radial_segments
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.metallic = 0.6
	mat.roughness = 0.28
	if emission_energy > 0.0:
		mat.emission_enabled = true
		mat.emission = color
		mat.emission_energy_multiplier = emission_energy
	cyl.material = mat
	inst.mesh = cyl
	return inst


static func build_indexed_polygon_mesh(vertices: PackedVector3Array, indices: PackedInt32Array, colors: PackedColorArray = PackedColorArray()) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var has_colors := colors.size() == vertices.size()
	for i in range(0, indices.size() - 2, 3):
		var i0 := indices[i]
		var i1 := indices[i + 1]
		var i2 := indices[i + 2]
		if i0 >= vertices.size() or i1 >= vertices.size() or i2 >= vertices.size():
			continue
		if has_colors:
			st.set_color(colors[i0])
		st.add_vertex(vertices[i0])
		if has_colors:
			st.set_color(colors[i1])
		st.add_vertex(vertices[i1])
		if has_colors:
			st.set_color(colors[i2])
		st.add_vertex(vertices[i2])
	st.generate_normals()
	return st.commit()


static func color_from_int(rgb_int: int) -> Color:
	var r := float((rgb_int >> 16) & 0xFF) / 255.0
	var g := float((rgb_int >> 8) & 0xFF) / 255.0
	var b := float(rgb_int & 0xFF) / 255.0
	return Color(r, g, b, 1.0)


static func build_polyline_deck_group(data_key: String, unit_scale: float = 0.001, default_color: Color = Color(0.24, 0.27, 0.32)) -> Node3D:
	var group := Node3D.new()
	group.name = "Decoded_%s" % data_key
	var payload: Variant = DataRegistry.get_generated(data_key)
	if typeof(payload) != TYPE_DICTIONARY:
		return group
	var dict: Dictionary = payload
	var palette: Array = dict.get("colors", [])
	for part_name in dict.keys():
		if part_name == "colors" or part_name == "rest":
			continue
		var entry: Variant = dict[part_name]
		if typeof(entry) != TYPE_ARRAY or entry.is_empty():
			continue
		if typeof(entry[0]) != TYPE_ARRAY:
			continue
		var verts := PackedVector3Array()
		var idx := PackedInt32Array()
		var cols := PackedColorArray()
		var base_col := default_color
		for poly in entry:
			if typeof(poly) != TYPE_ARRAY or poly.size() < 9:
				continue
			var count := int(poly.size() / 3)
			var base_v := verts.size()
			for k in range(count):
				verts.append(Vector3(float(poly[k * 3]), float(poly[k * 3 + 1]), float(poly[k * 3 + 2])) * unit_scale)
				cols.append(base_col)
			for k in range(1, count - 1):
				idx.append(base_v)
				idx.append(base_v + k)
				idx.append(base_v + k + 1)
		if idx.size() >= 3:
			var mesh := build_indexed_polygon_mesh(verts, idx, cols)
			var inst := MeshInstance3D.new()
			inst.name = str(part_name)
			inst.mesh = mesh
			var mat := StandardMaterial3D.new()
			mat.vertex_color_use_as_albedo = true
			mat.roughness = 0.45
			mat.metallic = 0.35
			if not palette.is_empty() and typeof(palette[0]) == TYPE_INT:
				mat.albedo_color = color_from_int(int(palette[0]))
			inst.material_override = mat
			group.add_child(inst)
	return group
