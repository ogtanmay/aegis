extends Node3D
class_name SuitRig
## Manages the active armored suit model (GLB + procedural wing/thruster/core rig),
## all 37 finish palettes, assembly animation, nanoshield, optical camo, and poses.

const PLUME_SHADER := preload("res://shaders/thruster_plume.gdshader")
const RIBBON_SHADER := preload("res://shaders/drive_ribbons.gdshader")

var suit_index: int = 0
var suit_spec: Dictionary = {}
var model_root: Node3D
var glb_instance: Node3D
var core_light: OmniLight3D
var core_disc: MeshInstance3D
var eye_bar: MeshInstance3D
var thruster_cones: Array[MeshInstance3D] = []
var wing_pivots: Array[Node3D] = []
var shield_mesh: MeshInstance3D
var palm_ribbons: Array[MeshInstance3D] = []

var assembly_progress: float = 1.0
var assembly_active: bool = false
var stealth_active: bool = false
var shield_active: bool = false
var pose_index: int = 0
var clock: float = 0.0
var glide_amount: float = 0.0
var boost_amount: float = 0.0
var brake_amount: float = 0.0
var fire_amount: float = 0.0

var _primary_mat: StandardMaterial3D
var _accent_mat: StandardMaterial3D
var _frame_mat: StandardMaterial3D
var _glow_mat: StandardMaterial3D
var _plume_mats: Array[ShaderMaterial] = []
var _ribbon_mat: ShaderMaterial


func _ready() -> void:
	model_root = Node3D.new()
	model_root.name = "ModelRoot"
	add_child(model_root)
	_build_base_materials()
	_build_glb_or_fallback()
	_build_accessories()
	apply_suit(GameState.suit_index)


func _build_base_materials() -> void:
	_primary_mat = StandardMaterial3D.new()
	_primary_mat.metallic = 0.78
	_primary_mat.roughness = 0.24
	_accent_mat = StandardMaterial3D.new()
	_accent_mat.metallic = 0.85
	_accent_mat.roughness = 0.2
	_frame_mat = StandardMaterial3D.new()
	_frame_mat.metallic = 0.55
	_frame_mat.roughness = 0.38
	_glow_mat = StandardMaterial3D.new()
	_glow_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED


func _build_glb_or_fallback() -> void:
	var glb_path := "res://assets/models/titan.glb"
	if ResourceLoader.exists(glb_path):
		var packed: Resource = load(glb_path)
		if packed is PackedScene:
			glb_instance = (packed as PackedScene).instantiate() as Node3D
			glb_instance.name = "TitanGLB"
			model_root.add_child(glb_instance)
			return

	# Clean articulated armor silhouette using suit_spec dimensions if GLB import is pending.
	var torso := _make_part(Vector3(0.56, 0.62, 0.32), Vector3(0.0, 1.32, 0.0), _primary_mat)
	model_root.add_child(torso)
	var chest_plate := _make_part(Vector3(0.48, 0.34, 0.36), Vector3(0.0, 1.44, -0.02), _accent_mat)
	model_root.add_child(chest_plate)
	var waist := _make_part(Vector3(0.38, 0.26, 0.26), Vector3(0.0, 0.94, 0.0), _frame_mat)
	model_root.add_child(waist)
	var head := _make_part(Vector3(0.24, 0.28, 0.26), Vector3(0.0, 1.78, 0.0), _primary_mat)
	model_root.add_child(head)
	var faceplate := _make_part(Vector3(0.2, 0.22, 0.08), Vector3(0.0, 1.77, -0.12), _accent_mat)
	model_root.add_child(faceplate)

	for side in [-1.0, 1.0]:
		var pauldron := _make_part(Vector3(0.24, 0.22, 0.28), Vector3(side * 0.38, 1.54, 0.0), _primary_mat)
		model_root.add_child(pauldron)
		var arm_u := _make_part(Vector3(0.16, 0.34, 0.16), Vector3(side * 0.39, 1.28, 0.0), _frame_mat)
		model_root.add_child(arm_u)
		var gauntlet := _make_part(Vector3(0.17, 0.34, 0.17), Vector3(side * 0.4, 0.96, 0.0), _primary_mat)
		model_root.add_child(gauntlet)
		var thigh := _make_part(Vector3(0.2, 0.42, 0.21), Vector3(side * 0.15, 0.64, 0.0), _primary_mat)
		model_root.add_child(thigh)
		var boot := _make_part(Vector3(0.19, 0.46, 0.24), Vector3(side * 0.15, 0.23, 0.02), _primary_mat)
		model_root.add_child(boot)


func _make_part(size: Vector3, pos: Vector3, mat: Material) -> MeshInstance3D:
	var inst := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = size
	box.material = mat
	inst.mesh = box
	inst.position = pos
	return inst


func _build_accessories() -> void:
	# Arc reactor chest core
	core_disc = MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.095
	cyl.bottom_radius = 0.095
	cyl.height = 0.04
	cyl.material = _glow_mat
	core_disc.mesh = cyl
	core_disc.rotation_degrees = Vector3(90, 0, 0)
	core_disc.position = Vector3(0.0, 1.44, -0.19)
	model_root.add_child(core_disc)

	core_light = OmniLight3D.new()
	core_light.position = Vector3(0.0, 1.44, -0.32)
	core_light.omni_range = 6.5
	core_light.light_energy = 1.8
	model_root.add_child(core_light)

	# Helmet visor optics
	eye_bar = _make_part(Vector3(0.16, 0.032, 0.02), Vector3(0.0, 1.79, -0.165), _glow_mat)
	model_root.add_child(eye_bar)

	# Articulated dorsal wings/airfoils
	for side in [-1.0, 1.0]:
		var pivot := Node3D.new()
		pivot.position = Vector3(side * 0.18, 1.48, 0.19)
		var blade := _make_part(Vector3(0.68, 0.18, 0.04), Vector3(side * 0.34, 0.06, 0.06), _accent_mat)
		pivot.add_child(blade)
		var trim := _make_part(Vector3(0.56, 0.04, 0.05), Vector3(side * 0.3, 0.13, 0.06), _glow_mat)
		pivot.add_child(trim)
		model_root.add_child(pivot)
		wing_pivots.append(pivot)

	# Boot & palm thruster plumes
	var plume_positions := [
		Vector3(-0.15, -0.02, 0.04),
		Vector3(0.15, -0.02, 0.04),
		Vector3(-0.4, 0.78, 0.0),
		Vector3(0.4, 0.78, 0.0),
	]
	for p in plume_positions:
		var cone := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.03
		cm.bottom_radius = 0.11
		cm.height = 0.9
		cm.radial_segments = 14
		var sm := ShaderMaterial.new()
		sm.shader = PLUME_SHADER
		cm.material = sm
		cone.mesh = cm
		cone.position = p + Vector3(0, -0.45, 0)
		cone.visible = false
		model_root.add_child(cone)
		thruster_cones.append(cone)
		_plume_mats.append(sm)

	# Palm drive ribbons
	_ribbon_mat = ShaderMaterial.new()
	_ribbon_mat.shader = RIBBON_SHADER
	for side in [-1.0, 1.0]:
		var quad := MeshInstance3D.new()
		var pm := PlaneMesh.new()
		pm.size = Vector2(0.45, 0.45)
		pm.material = _ribbon_mat
		quad.mesh = pm
		quad.position = Vector3(side * 0.42, 0.85, -0.22)
		quad.rotation_degrees = Vector3(90, 0, 0)
		quad.visible = false
		model_root.add_child(quad)
		palm_ribbons.append(quad)

	# Nanoshield energy dome
	shield_mesh = MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = 1.65
	sph.height = 3.3
	var s_mat := ShaderMaterial.new()
	s_mat.shader = load("res://shaders/boss_barrier.gdshader")
	sph.material = s_mat
	shield_mesh.mesh = sph
	shield_mesh.position = Vector3(0, 1.05, 0)
	shield_mesh.visible = false
	add_child(shield_mesh)


func apply_suit(index: int) -> void:
	suit_index = index
	suit_spec = DataRegistry.get_suit(index)
	if suit_spec.is_empty():
		return
	var finish: Array = suit_spec.get("finish", [])
	if finish.size() >= 12:
		_primary_mat.albedo_color = Color.html(finish[2])
		_accent_mat.albedo_color = Color.html(finish[4])
		_frame_mat.albedo_color = Color.html(finish[9])
		var glow_col := Color.html(finish[7])
		_glow_mat.albedo_color = glow_col * 2.2
		if core_light != null:
			core_light.light_color = glow_col
		for pm in _plume_mats:
			pm.set_shader_parameter("ink", glow_col)
		if _ribbon_mat != null:
			_ribbon_mat.set_shader_parameter("tint", glow_col)
			var drive: Array = suit_spec.get("drive", [3, 0.0, 0.2, 0.11, 11])
			_ribbon_mat.set_shader_parameter("shape", Vector4(drive[0], drive[1], drive[2], drive[3]))
			_ribbon_mat.set_shader_parameter("rate", float(drive[4]))
		if shield_mesh != null and shield_mesh.mesh.material is ShaderMaterial:
			shield_mesh.mesh.material.set_shader_parameter("ink", glow_col)

	var flags: Dictionary = suit_spec.get("flags", {})
	var show_wings: bool = str(suit_spec.get("title", "")) in ["Manta", "Seraph", "Stratos", "Eclipse", "Prism", "Comet", "Starboost", "Rescue", "Mark 85", "Mark 86", "Model 51"]
	for w in wing_pivots:
		w.visible = show_wings or bool(flags.get("nano", false))

	if glb_instance != null:
		_recolor_glb(glb_instance, finish)


func _recolor_glb(node: Node, finish: Array) -> void:
	if finish.size() < 12:
		return
	if node is MeshInstance3D:
		var mat := _primary_mat
		var n := node.name.to_lower()
		if n.contains("gold") or n.contains("trim") or n.contains("accent") or n.contains("face"):
			mat = _accent_mat
		elif n.contains("joint") or n.contains("frame") or n.contains("undersuit"):
			mat = _frame_mat
		elif n.contains("arc") or n.contains("eye") or n.contains("glow") or n.contains("core"):
			mat = _glow_mat
		node.material_override = mat
	for child in node.get_children():
		_recolor_glb(child, finish)


func replay_assembly() -> void:
	assembly_active = true
	assembly_progress = 0.0
	AudioManager.play_power_shift()


func cycle_pose() -> int:
	pose_index = (pose_index + 1) % 4
	return pose_index


func _process(delta: float) -> void:
	clock += delta
	if assembly_active:
		assembly_progress = minf(1.0, assembly_progress + delta * 0.95)
		var pulse := 0.92 + 0.08 * sin(assembly_progress * PI)
		model_root.scale = Vector3.ONE * lerpf(0.84, 1.0, ease(assembly_progress, -2.0)) * pulse
		model_root.position.y = sin((1.0 - assembly_progress) * PI) * 0.35
		if assembly_progress >= 1.0:
			assembly_active = false
			model_root.scale = Vector3.ONE
			model_root.position.y = 0.0

	# Wing articulation based on glide / boost / brake state
	var jet: Array = suit_spec.get("jet", [1.0, 1.0, 1.0])
	var wing_open := clampf(glide_amount + 0.45 * brake_amount, 0.0, 1.2)
	for i in range(wing_pivots.size()):
		var side := -1.0 if i == 0 else 1.0
		wing_pivots[i].rotation.z = side * (-0.35 + wing_open * 0.62)
		wing_pivots[i].rotation.x = 0.14 + brake_amount * 0.42

	# Thruster cones
	var thrust_power := clampf(boost_amount * 1.15 + glide_amount * 0.55, 0.0, 1.5)
	for i in range(thruster_cones.size()):
		var cone := thruster_cones[i]
		cone.visible = thrust_power > 0.08
		if cone.visible:
			var sc_r := float(jet[0]) * (0.75 + thrust_power * 0.35)
			var sc_l := float(jet[1]) * (0.65 + thrust_power * 1.15)
			cone.scale = Vector3(sc_r, sc_l, sc_r)
			_plume_mats[i].set_shader_parameter("clock", clock * float(jet[2]))
			_plume_mats[i].set_shader_parameter("power", thrust_power)

	# Palm drive ribbons
	if _ribbon_mat != null:
		_ribbon_mat.set_shader_parameter("clock", clock)
	for pr in palm_ribbons:
		pr.visible = fire_amount > 0.05

	# Shield dome
	shield_mesh.visible = shield_active
	if shield_active and shield_mesh.mesh.material is ShaderMaterial:
		shield_mesh.mesh.material.set_shader_parameter("clock", clock)

	# Optical stealth tint
	_primary_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA if stealth_active else BaseMaterial3D.TRANSPARENCY_DISABLED
	var base_c: Color = _primary_mat.albedo_color
	base_c.a = 0.28 if stealth_active else 1.0
	_primary_mat.albedo_color = base_c

	# Showcase pose hint in Hall/Hangar
	if pose_index > 0 and boost_amount <= 0.05:
		model_root.rotation.y = sin(clock * 0.5) * 0.12
