extends Node3D
class_name EnvironmentController
## Controls dynamic time-of-day lighting (auto/sunset/day/night) and weather
## (auto/clear/rain/storm/snow) using Godot 4 Forward+ WorldEnvironment + sun light.

var world_env: WorldEnvironment
var sun: DirectionalLight3D
var precip_particles: GPUParticles3D
var _storm_timer: float = 4.0
var is_storm_active: bool = false


func _ready() -> void:
	world_env = WorldEnvironment.new()
	var env: Resource = load("res://resources/default_env.tres")
	if env is Environment:
		world_env.environment = env.duplicate(true)
	add_child(world_env)

	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 450.0
	add_child(sun)

	_build_precipitation()
	GameState.light_mode_changed.connect(func(_m: String): apply_state())
	GameState.weather_mode_changed.connect(func(_m: String): apply_state())
	GameState.mode_changed.connect(func(_n: int, _p: int): apply_state())
	apply_state()


func _build_precipitation() -> void:
	precip_particles = GPUParticles3D.new()
	precip_particles.amount = 900
	precip_particles.lifetime = 1.6
	precip_particles.emitting = false
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(45, 2, 45)
	pm.direction = Vector3(0.08, -1.0, 0.05)
	pm.spread = 4.0
	pm.initial_velocity_min = 24.0
	pm.initial_velocity_max = 32.0
	pm.gravity = Vector3.ZERO
	precip_particles.process_material = pm

	var drop := BoxMesh.new()
	drop.size = Vector3(0.04, 0.7, 0.04)
	var dmat := StandardMaterial3D.new()
	dmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	dmat.albedo_color = Color(0.75, 0.88, 1.0, 0.55)
	dmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	drop.material = dmat
	precip_particles.draw_pass_1 = drop
	precip_particles.position = Vector3(0, 32, 0)
	add_child(precip_particles)


func apply_state() -> void:
	if world_env.environment == null:
		return
	var env := world_env.environment
	var sky_mat: ProceduralSkyMaterial = env.sky.sky_material if env.sky and env.sky.sky_material is ProceduralSkyMaterial else null

	var eff_light := GameState.light_mode
	if eff_light == "auto":
		eff_light = "day" if GameState.current_mode == GameState.Mode.ARCTIC else ("night" if GameState.current_mode == GameState.Mode.INVASION else "sunset")

	match eff_light:
		"day":
			sun.rotation_degrees = Vector3(-52, 32, 0)
			sun.light_color = Color(1.0, 0.96, 0.88)
			sun.light_energy = 1.9
			if sky_mat:
				sky_mat.sky_top_color = Color(0.18, 0.42, 0.78)
				sky_mat.sky_horizon_color = Color(0.74, 0.84, 0.96)
			env.fog_light_color = Color(0.76, 0.85, 0.94)
		"night":
			sun.rotation_degrees = Vector3(-35, -140, 0)
			sun.light_color = Color(0.45, 0.62, 0.96)
			sun.light_energy = 0.55
			if sky_mat:
				sky_mat.sky_top_color = Color(0.02, 0.04, 0.09)
				sky_mat.sky_horizon_color = Color(0.08, 0.14, 0.25)
			env.fog_light_color = Color(0.07, 0.12, 0.22)
		_:
			sun.rotation_degrees = Vector3(-16, 48, 0)
			sun.light_color = Color(1.0, 0.68, 0.42)
			sun.light_energy = 1.65
			if sky_mat:
				sky_mat.sky_top_color = Color(0.09, 0.22, 0.44)
				sky_mat.sky_horizon_color = Color(0.95, 0.63, 0.36)
			env.fog_light_color = Color(0.76, 0.6, 0.48)

	var eff_weather := GameState.weather_mode
	if eff_weather == "auto":
		eff_weather = "snow" if GameState.current_mode == GameState.Mode.ARCTIC else ("storm" if GameState.current_mode == GameState.Mode.INVASION else "clear")

	is_storm_active = (eff_weather == "storm")
	precip_particles.emitting = eff_weather in ["rain", "storm", "snow"]
	env.fog_density = 0.0014 if eff_weather in ["storm", "snow"] else (0.0009 if eff_weather == "rain" else 0.00055)
	if precip_particles.process_material is ParticleProcessMaterial:
		var pm: ParticleProcessMaterial = precip_particles.process_material
		pm.initial_velocity_min = 6.0 if eff_weather == "snow" else 24.0
		pm.initial_velocity_max = 9.0 if eff_weather == "snow" else 34.0


func _process(delta: float) -> void:
	if is_storm_active:
		_storm_timer -= delta
		if _storm_timer <= 0.0:
			_storm_timer = randf_range(5.0, 12.0)
			AudioManager.play_lightning()
			sun.light_energy = 3.2
		else:
			sun.light_energy = lerpf(sun.light_energy, 0.65, 1.0 - exp(-delta * 6.0))
