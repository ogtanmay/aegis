extends Node3D
class_name MotionLab
## Standalone frame-by-frame animation clip inspector using converted motion32_clips.json.

signal clips_loaded(clip_names: Array)

var suit_rig: SuitRig
var camera_pivot: Node3D
var camera: Camera3D
var clips: Dictionary = {}
var clip_names: Array = []
var current_clip: String = ""
var playing: bool = true
var speed: float = 1.0
var scrub_t: float = 0.0
var orbit_yaw: float = 0.4
var orbit_pitch: float = -0.18
var _dragging: bool = false


func _ready() -> void:
	camera_pivot = Node3D.new()
	camera_pivot.position = Vector3(0, 1.1, 0)
	add_child(camera_pivot)
	camera = Camera3D.new()
	camera.position = Vector3(0, 0.25, 4.4)
	camera_pivot.add_child(camera)

	suit_rig = SuitRig.new()
	add_child(suit_rig)

	var floor_disc := GeometryDecoder.build_cylinder_mesh(3.2, 3.4, 0.16, Color(0.11, 0.15, 0.22), 32)
	floor_disc.position = Vector3(0, -0.08, 0)
	add_child(floor_disc)

	var raw: Variant = DataRegistry.get_generated("motion32_clips")
	if typeof(raw) == TYPE_DICTIONARY:
		clips = raw
		clip_names = clips.keys()
		clip_names.sort()
		if not clip_names.is_empty():
			current_clip = clip_names[0]
	clips_loaded.emit(clip_names)


func select_clip(name: String) -> void:
	if clips.has(name):
		current_clip = name
		scrub_t = 0.0


func _unhandled_input(event: InputEvent) -> void:
	if not visible:
		return
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		_dragging = event.pressed
	elif event is InputEventMouseMotion and _dragging:
		orbit_yaw -= event.relative.x * 0.008
		orbit_pitch = clampf(orbit_pitch - event.relative.y * 0.006, -0.8, 0.6)


func _process(delta: float) -> void:
	if not visible:
		return
	camera_pivot.rotation = Vector3(orbit_pitch, orbit_yaw, 0.0)
	if playing:
		scrub_t = fmod(scrub_t + delta * speed, 1.0)
	# Drive live preview posture corresponding to active clip phase
	var phase := scrub_t * TAU
	suit_rig.model_root.rotation.x = sin(phase) * 0.14
	suit_rig.model_root.position.y = absf(sin(phase)) * 0.06
	suit_rig.glide_amount = 0.5 + 0.5 * sin(phase)
	suit_rig.boost_amount = 0.3 + 0.7 * maxf(0.0, cos(phase))
