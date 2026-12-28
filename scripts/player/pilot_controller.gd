extends CharacterBody3D
class_name PilotController
## Full AEGIS flight + ground controller preserving exponential drift blending,
## barrel rolls, flips, back-vault rebounds, air dashes, reversals, moving-deck
## parenting, portal rim sliding, and Tony Stark step-out/call-suit state.

signal hp_changed(hp: float, max_hp: float)
signal energy_changed(energy: float)
signal armor_offline
signal maneuver_triggered(label: String)
signal telemetry_updated(speed_kmh: float, alt_m: float, stance: String)

const ION_SHADER := preload("res://shaders/ion_front.gdshader")
const GRAVITY := 22.0

var suit_rig: SuitRig
var camera_rig: Node3D
var camera: Camera3D
var ion_front_mesh: MeshInstance3D

var flying: bool = false
var boost_holding: bool = false
var guarding: bool = false
var stepped_out: bool = false
var max_hp: float = 100.0
var hp: float = 100.0
var energy: float = 1.0
var yaw: float = 0.0
var pitch: float = -0.14
var cam_distance: float = 6.2
var shake_timer: float = 0.0
var shake_strength: float = 0.0
var controls_enabled: bool = true

# Maneuver state (ported from src/aero.js)
var _maneuver_active: bool = false
var _maneuver_clock: float = 0.0
var _maneuver_duration: float = 0.62
var _maneuver_slide: float = 0.0
var _maneuver_reverse: float = 0.0
var _maneuver_dash: float = 0.0
var _maneuver_delay: float = 0.0
var _evade_timer: float = 0.0
var _dash_dir: Vector3 = Vector3.FORWARD
var _ion_age: float = 1.0
var _last_tap: Dictionary = {"left": -10.0, "right": -10.0}
var _clock: float = 0.0
var _steady_high_alt_time: float = 0.0
var _bank_roll: float = 0.0
var _active_deck: Node3D = null
var _deck_prev_xform: Transform3D = Transform3D.IDENTITY
var _deck_local_foot: Vector3 = Vector3.ZERO
var _parked_suit_pos: Vector3 = Vector3.ZERO


func _ready() -> void:
	collision_layer = 2
	collision_mask = 1
	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.42
	cap.height = 1.85
	col.shape = cap
	col.position = Vector3(0, 0.925, 0)
	add_child(col)

	suit_rig = SuitRig.new()
	suit_rig.name = "SuitRig"
	add_child(suit_rig)

	camera_rig = Node3D.new()
	camera_rig.name = "CameraRig"
	camera_rig.position = Vector3(0, 1.55, 0)
	add_child(camera_rig)

	camera = Camera3D.new()
	camera.fov = float(SaveManager.get_value("settings", "fov_base", 70.0))
	camera.far = 4200.0
	camera.position = Vector3(0, 0.45, cam_distance)
	camera_rig.add_child(camera)

	ion_front_mesh = MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(2.6, 2.6)
	var im := ShaderMaterial.new()
	im.shader = ION_SHADER
	plane.material = im
	ion_front_mesh.mesh = plane
	ion_front_mesh.visible = false
	add_child(ion_front_mesh)

	GameState.suit_changed.connect(_on_suit_changed)
	GameState.forge_updated.connect(_on_forge_updated)
	_recompute_max_hp()


func _on_suit_changed(_idx: int, spec: Dictionary) -> void:
	suit_rig.apply_suit(_idx)
	_recompute_max_hp()
	var title: String = spec.get("title", "Armor")
	GameState.notify("EQUIPPED  /  %s" % title, 1.2)


func _on_forge_updated(_mods: Dictionary) -> void:
	_recompute_max_hp()


func _recompute_max_hp() -> void:
	var shield_mult := float(GameState.forge_modifiers.get("shield_mult", 1.0))
	var old_ratio := hp / maxf(1.0, max_hp)
	max_hp = roundf(100.0 * shield_mult)
	hp = clampf(max_hp * old_ratio, 1.0, max_hp)
	hp_changed.emit(hp, max_hp)


func reset_state(spawn_pos: Vector3, start_flying: bool = false) -> void:
	global_position = spawn_pos
	velocity = Vector3.ZERO
	flying = start_flying
	stepped_out = false
	hp = max_hp
	energy = 1.0
	_maneuver_active = false
	_maneuver_dash = 0.0
	_maneuver_delay = 0.0
	_evade_timer = 0.0
	_steady_high_alt_time = 0.0
	_active_deck = null
	hp_changed.emit(hp, max_hp)
	energy_changed.emit(energy)


func add_shake(strength: float, duration: float) -> void:
	var mult := float(SaveManager.get_value("settings", "camera_shake", 1.0))
	shake_strength = maxf(shake_strength, strength * mult)
	shake_timer = maxf(shake_timer, duration)


func heal(amount: float) -> void:
	hp = clampf(hp + amount, 0.0, max_hp)
	hp_changed.emit(hp, max_hp)


func apply_damage(raw_amount: float) -> void:
	if _evade_timer > 0.0 or hp <= 0.0:
		return
	var spec := GameState.get_current_suit()
	var power := GameState.get_power_spec()
	var suit_guard := float(spec.get("guard", 0.18))
	var power_shd := float(power.get("shieldMult", 1.0))
	var mult := 1.0 / maxf(0.5, power_shd)
	if guarding:
		mult *= suit_guard
	hp = maxf(0.0, hp - raw_amount * mult)
	hp_changed.emit(hp, max_hp)
	add_shake(0.24, 0.2)
	if hp <= 0.0:
		GameState.ko_active = true
		armor_offline.emit()


func set_moving_deck(deck: Node3D) -> void:
	if deck == _active_deck:
		return
	_active_deck = deck
	if deck != null:
		_deck_prev_xform = deck.global_transform
		_deck_local_foot = _deck_prev_xform.affine_inverse() * global_position


func apply_portal_rim_slide(portal_center: Vector3, ring_radius: float, tube_radius: float) -> void:
	# Glancing hit on the rift rim: v' = v - min(0, v . n) * n
	var rel := global_position - portal_center
	var planar := Vector3(rel.x, rel.y, 0.0)
	var dist := planar.length()
	if dist < 0.001:
		return
	var rim_point := portal_center + planar.normalized() * ring_radius
	var offset := global_position - rim_point
	var d := offset.length()
	if d < tube_radius and d > 0.0001:
		var n := offset / d
		global_position = rim_point + n * tube_radius
		var vn := velocity.dot(n)
		if vn < 0.0:
			velocity -= n * vn


func _unhandled_input(event: InputEvent) -> void:
	if not controls_enabled or GameState.paused or GameState.current_mode in [GameState.Mode.MENU, GameState.Mode.MOTION_LAB]:
		return

	if event is InputEventMouseMotion and InputManager.mouse_captured:
		var sens := float(SaveManager.get_value("settings", "mouse_sensitivity", 0.0024))
		var inv := -1.0 if bool(SaveManager.get_value("settings", "invert_y", false)) else 1.0
		yaw -= event.relative.x * sens
		pitch = clampf(pitch - event.relative.y * sens * inv, -1.25, 1.1)

	if event.is_action_pressed("toggle_flight") and not stepped_out:
		flying = not flying
		if flying and velocity.y < 3.5:
			velocity.y = 4.5
		AudioManager.play_trick("dash" if flying else "roll")
		GameState.notify("FLIGHT %s" % ("ONLINE" if flying else "OFFLINE"), 0.8)

	if event.is_action_pressed("maneuver_flip") and not stepped_out:
		if Input.is_action_pressed("move_back"):
			_start_maneuver("backvault", 0.9, 0.0, 0.0)
		else:
			_start_maneuver("flip", 0.81, 0.0, 0.0)

	if event.is_action_pressed("maneuver_dash") and _maneuver_delay <= 0.0 and not stepped_out:
		_dash_dir = _aim_forward()
		_maneuver_dash = 0.29
		_maneuver_delay = 1.09
		_trigger_ion()
		AudioManager.play_trick("dash")
		maneuver_triggered.emit("Air dash")

	if event.is_action_pressed("dodge") and flying and not _maneuver_active:
		var side := -1.0 if Input.is_action_pressed("move_left") else 1.0
		_start_maneuver("roll", 0.56, side, 0.0)

	if event.is_action_pressed("radial_wheel"):
		return

	if event.is_action_pressed("move_left"):
		if _clock - float(_last_tap["left"]) < 0.325 and flying and not _maneuver_active:
			_start_maneuver("roll", 0.62, -1.0, 0.0)
		_last_tap["left"] = _clock
	if event.is_action_pressed("move_right"):
		if _clock - float(_last_tap["right"]) < 0.325 and flying and not _maneuver_active:
			_start_maneuver("roll", 0.62, 1.0, 0.0)
		_last_tap["right"] = _clock

	if event.is_action_pressed("step_out") and not stepped_out and not flying:
		stepped_out = true
		_parked_suit_pos = global_position
		GameState.notify("Stepped out as Tony Stark  /  Press Enter to recall suit", 1.8)
	elif event.is_action_pressed("call_suit") and stepped_out:
		stepped_out = false
		suit_rig.replay_assembly()
		GameState.notify("Armor recalled — systems online", 1.4)


func _start_maneuver(kind: String, duration: float, slide: float, reverse: float) -> void:
	_maneuver_active = true
	_maneuver_clock = 0.0
	_maneuver_duration = duration
	_maneuver_slide = slide
	_maneuver_reverse = reverse
	if kind == "roll":
		_evade_timer = duration
		maneuver_triggered.emit("Evasive roll")
	elif kind == "backvault":
		maneuver_triggered.emit("Back vault")
		velocity = -_flat_forward() * 18.0 + Vector3.UP * 12.0
	else:
		maneuver_triggered.emit("Flip")
		if global_position.y < 2.0:
			velocity.y = maxf(velocity.y, 6.0)
	_trigger_ion()
	AudioManager.play_trick(kind)


func _trigger_ion() -> void:
	_ion_age = 0.0
	ion_front_mesh.visible = true
	var glow := Color.html(GameState.get_current_suit().get("color", "#55dfff"))
	if ion_front_mesh.mesh.material is ShaderMaterial:
		ion_front_mesh.mesh.material.set_shader_parameter("ink", glow)


func _flat_forward() -> Vector3:
	return Vector3(-sin(yaw), 0.0, -cos(yaw)).normalized()


func _aim_forward() -> Vector3:
	var basis := Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, pitch)
	return (-basis.z).normalized()


func get_aim_origin() -> Vector3:
	return camera.global_position


func get_aim_dir() -> Vector3:
	return (-camera.global_transform.basis.z).normalized()


func _physics_process(delta: float) -> void:
	if not controls_enabled or GameState.paused or GameState.current_mode in [GameState.Mode.MENU, GameState.Mode.MOTION_LAB]:
		return

	_clock += delta
	_maneuver_delay = maxf(0.0, _maneuver_delay - delta)
	_maneuver_dash = maxf(0.0, _maneuver_dash - delta)
	_evade_timer = maxf(0.0, _evade_timer - delta)

	# Keep pilot anchored to moving harbor boat / tilting Meridian deck
	var prev_pos := global_position
	if _active_deck != null and not flying and is_on_floor():
		var next_xform := _active_deck.global_transform
		var carried := next_xform * _deck_local_foot
		global_position = carried
		_deck_prev_xform = next_xform
		prev_pos = global_position

	# Gamepad look
	var gp_look := InputManager.get_gamepad_look()
	if gp_look.length_squared() > 0.0:
		yaw -= gp_look.x * delta * 2.4
		pitch = clampf(pitch - gp_look.y * delta * 1.9, -1.25, 1.1)

	var spec := GameState.get_current_suit()
	var power := GameState.get_power_spec()
	var forge := GameState.forge_modifiers
	var move_in := InputManager.get_move_vector()
	boost_holding = Input.is_action_pressed("boost") and energy > 0.04 and not stepped_out
	guarding = Input.is_action_pressed("guard") and not stepped_out

	# Passive nanite regen from SHIELDS power mode or Forge Nano-Weave Plating
	var regen := float(power.get("hpRegen", 0.0)) + float(forge.get("hp_regen", 0.0))
	if regen > 0.0 and hp > 0.0 and hp < max_hp:
		heal(regen * delta)

	# Exponential recharge / drain
	var high_alt_bonus := 1.45 if bool(spec.get("flags", {}).get("highAltitude", false)) and global_position.y > 120.0 else 1.0
	if boost_holding and move_in.length() > 0.05:
		var drain := float(spec.get("charge", 0.16)) * 0.85
		energy = maxf(0.0, energy - drain * delta)
	else:
		var recharge := 0.22 * float(power.get("rechargeMult", 1.0)) * float(forge.get("recharge_mult", 1.0)) * high_alt_bonus
		energy = minf(1.0, energy + recharge * delta)
	energy_changed.emit(energy)

	var fwd := _aim_forward() if flying else _flat_forward()
	var right := Vector3(cos(yaw), 0.0, -sin(yaw)).normalized()
	var wish := (right * move_in.x + fwd * (-move_in.y))
	if wish.length() > 1.0:
		wish = wish.normalized()

	var flight_mult := float(power.get("flightMult", 1.0)) * float(forge.get("flight_mult", 1.0))
	if stepped_out:
		flight_mult = 0.55

	if Input.is_action_pressed("ascend") and not stepped_out:
		if not flying and is_on_floor():
			flying = true
			velocity.y = 11.0
			_trigger_ion()
			AudioManager.play_trick("dash")
		elif flying:
			wish += Vector3.UP * 0.85
	if Input.is_action_pressed("descend") and flying:
		wish -= Vector3.UP * 0.85

	# Target speed in m/s
	var cruise := float(spec.get("cruise", 32.0)) * flight_mult
	var boost_spd := float(spec.get("boost", 82.0)) * flight_mult
	var run_spd := float(spec.get("run", 6.9)) * flight_mult
	var sprint_spd := float(spec.get("sprint", 12.6)) * flight_mult
	var target_speed := (boost_spd if boost_holding else cruise) if flying else (sprint_spd if boost_holding else run_spd)
	var dest := wish * target_speed

	# Frame-rate-independent exponential drift response (1 - exp(-k * dt))
	if _maneuver_dash > 0.0:
		velocity = velocity.lerp(_dash_dir * 111.0, 1.0 - exp(-delta * 26.0))
	elif _maneuver_active:
		_maneuver_clock += delta
		var u := clampf(_maneuver_clock / maxf(0.01, _maneuver_duration), 0.0, 1.0)
		var smooth_u := u * u * (3.0 - 2.0 * u)
		if _maneuver_slide != 0.0:
			var lat_target := _maneuver_slide * (7.0 + 25.0 * sin(u * PI))
			velocity = velocity.lerp(dest, 1.0 - exp(-delta * 2.7)) + right * (lat_target * delta * 6.0)
			suit_rig.rotation.z = -_maneuver_slide * TAU * (0.2 * u + 0.8 * smooth_u)
		else:
			suit_rig.rotation.x = -TAU * smooth_u
			velocity.y = lerpf(velocity.y, 9.0 * sin(u * TAU), 1.0 - exp(-delta * 10.0))
		if u >= 1.0:
			_maneuver_active = false
			suit_rig.rotation.x = 0.0
			suit_rig.rotation.z = 0.0
	elif flying:
		var k := float(spec.get("throttle", 4.1)) * (1.25 if boost_holding else 0.92)
		if move_in.length() < 0.05 and float(spec.get("carry", 0.0)) > 0.2:
			k *= 1.0 - clampf(float(spec.get("carry", 0.0)) * 0.65, 0.0, 0.72)
		velocity = velocity.lerp(dest, 1.0 - exp(-delta * k))
		# Soft ceiling matching altitude36 cryo icing feel unless Cryo-Stabilized Wing equipped
		if global_position.y > 420.0 and not bool(forge.get("ice_shield", false)):
			velocity.y -= (global_position.y - 420.0) * 0.45 * delta
	else:
		var ground_vel := Vector3(dest.x, velocity.y, dest.z)
		velocity.x = lerpf(velocity.x, ground_vel.x, 1.0 - exp(-delta * 11.0))
		velocity.z = lerpf(velocity.z, ground_vel.z, 1.0 - exp(-delta * 11.0))
		if not is_on_floor():
			velocity.y -= GRAVITY * delta
		else:
			velocity.y = 0.0

	# Move & collide
	move_and_slide()

	if global_position.y < 0.0:
		global_position.y = 0.0
		velocity.y = maxf(0.0, velocity.y)
		if flying and Input.is_action_pressed("descend"):
			flying = false

	# Update deck local foot after motion
	if _active_deck != null and not flying and is_on_floor():
		_deck_local_foot = _active_deck.global_transform.affine_inverse() * global_position
	elif not is_on_floor() or flying:
		_active_deck = null

	# Model facing, banking & thruster FX
	rotation.y = yaw
	var speed := velocity.length()
	var speed_kmh := roundf(speed * 3.6)
	var target_bank := clampf(-move_in.x * 0.35, -0.45, 0.45) if flying else 0.0
	_bank_roll = lerpf(_bank_roll, target_bank, 1.0 - exp(-delta * 9.5))
	if not _maneuver_active:
		suit_rig.rotation.z = _bank_roll
		var target_pitch := (-0.55 if boost_holding else -0.22) * clampf(speed / 35.0, 0.0, 1.0) if flying else 0.0
		suit_rig.rotation.x = lerpf(suit_rig.rotation.x, target_pitch, 1.0 - exp(-delta * 8.0))

	suit_rig.glide_amount = 1.0 if flying else 0.0
	suit_rig.boost_amount = 1.0 if (flying and boost_holding) else (0.35 if flying else 0.0)
	suit_rig.brake_amount = 1.0 if (flying and move_in.y > 0.25) else 0.0
	suit_rig.shield_active = guarding
	suit_rig.stealth_active = bool(spec.get("flags", {}).get("stealthCamo", false)) and not boost_holding

	# Update camera & FOV warp
	camera_rig.rotation.x = pitch
	var target_fov := float(SaveManager.get_value("settings", "fov_base", 70.0)) + clampf(speed_kmh * 0.08, 0.0, 26.0)
	camera.fov = lerpf(camera.fov, target_fov, 1.0 - exp(-delta * 6.0))
	var shake_off := Vector3.ZERO
	if shake_timer > 0.0:
		shake_timer = maxf(0.0, shake_timer - delta)
		shake_off = Vector3(randf_range(-1, 1), randf_range(-1, 1), 0.0) * shake_strength
		if shake_timer <= 0.0:
			shake_strength = 0.0
	camera.position = Vector3(0, 0.45, cam_distance) + shake_off

	# Update ion wave visual
	if ion_front_mesh.visible:
		_ion_age += delta
		var iu := _ion_age / 0.22
		if iu >= 1.0:
			ion_front_mesh.visible = false
		else:
			ion_front_mesh.scale = Vector3.ONE * (0.45 + 3.8 * iu)
			ion_front_mesh.position = Vector3(0, 1.05, 0)
			if ion_front_mesh.mesh.material is ShaderMaterial:
				ion_front_mesh.mesh.material.set_shader_parameter("progress", iu)

	# Audio & statistics telemetry
	var dist := global_position.distance_to(prev_pos)
	if dist < 50.0:
		GameState.record_movement(dist, flying, speed_kmh, global_position.y)
	AudioManager.set_thruster(1.0 if (flying and boost_holding) else (0.45 if flying else 0.08), clampf(speed_kmh / 240.0, 0.0, 1.4))

	# Campaign Chapter 02 objective tracking: climb >120 m & hold steady flight for 5s
	var active_m := GameState.get_active_campaign_mission()
	if active_m.get("id", "") == "flight":
		if flying and global_position.y >= 120.0:
			_steady_high_alt_time += delta
			if _steady_high_alt_time >= 5.0:
				GameState.complete_campaign_mission("flight")
		else:
			_steady_high_alt_time = maxf(0.0, _steady_high_alt_time - delta * 0.5)

	var stance := "TONY STARK" if stepped_out else ("BOOST" if (flying and boost_holding) else ("FLIGHT" if flying else "GROUND"))
	telemetry_updated.emit(speed_kmh, maxf(0.0, global_position.y), stance)
