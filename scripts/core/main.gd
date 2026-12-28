extends Node3D
## Root AEGIS scene orchestrator connecting world, pilot, weapons, bosses,
## campaign/side modes, Motion Lab, and the CanvasLayer UI.

var env_ctrl: EnvironmentController
var city_world: CityWorld
var meridian: MeridianCarrier
var side_locs: SideLocations
var pilot: PilotController
var weapons: WeaponsSystem
var boss_ctrl: BossController
var invasion_mode: InvasionMode
var gate_run: GateRunMode
var patrol_arena: PatrolAndArena
var motion_lab: MotionLab
var ui: GameUI

var _hangar_orbit: float = 0.0


func _ready() -> void:
	env_ctrl = EnvironmentController.new()
	add_child(env_ctrl)

	city_world = CityWorld.new()
	add_child(city_world)

	meridian = MeridianCarrier.new()
	meridian.visible = false
	add_child(meridian)

	side_locs = SideLocations.new()
	add_child(side_locs)

	pilot = PilotController.new()
	pilot.global_position = Vector3(0, 1.0, 18.0)
	add_child(pilot)

	weapons = WeaponsSystem.new()
	add_child(weapons)
	weapons.setup(pilot)

	boss_ctrl = BossController.new()
	add_child(boss_ctrl)

	invasion_mode = InvasionMode.new()
	add_child(invasion_mode)

	gate_run = GateRunMode.new()
	add_child(gate_run)

	patrol_arena = PatrolAndArena.new()
	add_child(patrol_arena)

	motion_lab = MotionLab.new()
	motion_lab.visible = false
	add_child(motion_lab)

	ui = GameUI.new()
	add_child(ui)

	_wire_signals()
	_enter_mode(GameState.Mode.MENU)


func _wire_signals() -> void:
	pilot.telemetry_updated.connect(ui.update_telemetry)
	pilot.hp_changed.connect(ui.update_hp)
	pilot.energy_changed.connect(ui.update_energy)
	pilot.armor_offline.connect(ui.show_ko)
	pilot.maneuver_triggered.connect(func(lbl: String): GameState.notify(lbl, 0.9))

	weapons.combo_updated.connect(ui.update_combo)
	weapons.damage_dealt.connect(_on_damage_dealt)

	boss_ctrl.boss_state_changed.connect(ui.update_boss)
	invasion_mode.relays_updated.connect(func(rem: int, tot: int): ui.set_status("RELAYS %d / %d" % [rem, tot]))
	gate_run.race_updated.connect(func(idx: int, tot: int, t: float, fin: bool):
		ui.set_status(("DONE %.2fs" % t) if fin else "GATE %d / %d  ·  %.1fs" % [idx, tot, t])
	)
	patrol_arena.wave_updated.connect(func(lbl: String, w: int, rem: int):
		ui.set_status("%s  ·  WAVE %d  ·  %d LEFT" % [lbl, w, rem])
	)
	motion_lab.clips_loaded.connect(ui.populate_lab_clips)

	ui.launch_mode_requested.connect(_enter_mode)
	ui.spawn_boss_requested.connect(func(id: String): boss_ctrl.spawn_boss(id, pilot, pilot.global_position + Vector3(0, 8, -32)))
	ui.veronica_requested.connect(weapons.deploy_veronica_hulkbuster)
	ui.restore_city_requested.connect(func():
		city_world.build_world()
		GameState.notify("City restored!", 1.2)
	)
	ui.suit_up_requested.connect(func(): pilot.suit_rig.replay_assembly())
	ui.clip_selected.connect(motion_lab.select_clip)
	ui.lab_playback_changed.connect(func(p: bool, s: float):
		motion_lab.playing = p
		motion_lab.speed = s
	)


func _on_damage_dealt(origin: Vector3, radius: float, amount: float, _kind: String) -> void:
	city_world.damage_area(origin, radius, amount)
	if meridian.visible:
		meridian.damage_area(origin, radius, amount)
	if boss_ctrl.active:
		boss_ctrl.damage_area(origin, radius, amount)
	if invasion_mode.active:
		invasion_mode.damage_area(origin, radius, amount)
	if patrol_arena.active:
		patrol_arena.damage_area(origin, radius, amount)


func _enter_mode(mode_id: int) -> void:
	invasion_mode.stop()
	gate_run.stop()
	patrol_arena.stop()
	boss_ctrl.clear_boss()
	side_locs.clear_location()
	ui.set_status("")

	var is_lab := (mode_id == GameState.Mode.MOTION_LAB)
	var is_menu := (mode_id == GameState.Mode.MENU)
	motion_lab.visible = is_lab
	city_world.visible = not is_lab and mode_id != GameState.Mode.HALL_OF_ARMOR
	meridian.visible = (mode_id in [GameState.Mode.MERIDIAN, GameState.Mode.INVASION, GameState.Mode.FREE_FLIGHT])
	pilot.visible = not is_lab
	pilot.controls_enabled = not is_lab and not is_menu

	if is_lab:
		motion_lab.camera.make_current()
		InputManager.set_mouse_capture(false)
	else:
		pilot.camera.make_current()
		InputManager.set_mouse_capture(not is_menu)

	GameState.set_mode(mode_id)

	match mode_id:
		GameState.Mode.MENU:
			pilot.reset_state(Vector3(0, 1.0, 18.0), false)
		GameState.Mode.CAMPAIGN:
			var m := GameState.get_active_campaign_mission()
			var mid: String = m.get("id", "flight")
			pilot.reset_state(Vector3(0, 14.0, 18.0), mid != "workshop")
			if mid == "workshop":
				GameState.complete_campaign_mission("workshop")
			elif mid == "convoy":
				patrol_arena.start(pilot, false)
			elif mid == "monger":
				boss_ctrl.spawn_boss("iron_monger", pilot, Vector3(0, 12, -32))
			elif mid == "riftfall":
				invasion_mode.start(pilot)
		GameState.Mode.FREE_FLIGHT:
			pilot.reset_state(Vector3(0, 24.0, 20.0), true)
		GameState.Mode.PENTHOUSE:
			pilot.reset_state(city_world.stark_balcony_pos + Vector3(0, 1.2, 0), false)
			GameState.notify("STARK PENTHOUSE  /  Step off the balcony and hold Shift!", 2.2)
		GameState.Mode.PATROL:
			pilot.reset_state(Vector3(0, 6.0, 18.0), false)
			patrol_arena.start(pilot, false)
		GameState.Mode.ARENA:
			pilot.reset_state(Vector3(0, 16.0, 18.0), true)
			patrol_arena.start(pilot, true)
		GameState.Mode.INVASION:
			pilot.reset_state(Vector3(0, 48.0, 28.0), true)
			invasion_mode.start(pilot)
		GameState.Mode.GATE_RUN:
			pilot.reset_state(Vector3(0, 28.0, -8.0), true)
			gate_run.start(pilot)
		GameState.Mode.PIER:
			var sp := side_locs.load_location("pier")
			pilot.reset_state(sp, false)
		GameState.Mode.GRAND_PRIX:
			var sp2 := side_locs.load_location("grand_prix")
			pilot.reset_state(sp2, false)
		GameState.Mode.ARCTIC:
			var sp3 := side_locs.load_location("arctic")
			pilot.reset_state(sp3, true)
		GameState.Mode.HALL_OF_ARMOR:
			var sp4 := side_locs.load_location("hall")
			pilot.reset_state(sp4, false)
			pilot.stepped_out = true
		GameState.Mode.MERIDIAN:
			pilot.reset_state(meridian.global_position + Vector3(0, 6.0, 20.0), false)
			GameState.notify("MERIDIAN SKYPORT  /  Destroy the 4 hull rotors to tilt the deck!", 2.4)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		if ui.forge_dialog.visible:
			ui.forge_dialog.close_forge()
		elif ui.console_dialog.visible:
			ui.console_dialog.visible = false
		elif GameState.current_mode != GameState.Mode.MENU:
			var next_pause := not GameState.paused
			GameState.set_paused(next_pause)
			InputManager.set_mouse_capture(not next_pause)
	elif event.is_action_pressed("power_cycle"):
		var spec := GameState.cycle_power_mode(1)
		AudioManager.play_power_shift()
		GameState.notify("ARC POWER  /  %s" % spec.get("label", ""), 1.0)
	elif event.is_action_pressed("toggle_light"):
		GameState.cycle_light_mode()
	elif event.is_action_pressed("toggle_weather"):
		GameState.cycle_weather_mode()
	elif event.is_action_pressed("toggle_mute"):
		AudioManager.toggle_mute()
	elif event.is_action_pressed("toggle_manual"):
		ui.console_dialog.open_tab(2)
	elif event.is_action_pressed("toggle_settings"):
		ui.console_dialog.open_tab(1)
	elif event.is_action_pressed("restart_mode") and GameState.current_mode != GameState.Mode.MENU:
		_enter_mode(GameState.current_mode)
	elif event is InputEventKey and event.pressed and event.physical_keycode == KEY_C and GameState.current_mode == GameState.Mode.HALL_OF_ARMOR:
		GameState.cycle_tony_outfit(1)
	elif event is InputEventKey and event.pressed and event.ctrl_pressed and event.physical_keycode == KEY_B:
		boss_ctrl.spawn_boss("iron_monger", pilot, pilot.global_position + Vector3(0, 10, -30))
	elif event is InputEventKey and event.pressed and event.ctrl_pressed and event.physical_keycode == KEY_V:
		weapons.deploy_veronica_hulkbuster()


func _process(delta: float) -> void:
	if GameState.current_mode == GameState.Mode.MENU:
		_hangar_orbit += delta * 0.28
		pilot.yaw = _hangar_orbit
		pilot.pitch = -0.1
		pilot.cam_distance = 4.2
	else:
		pilot.cam_distance = 6.2
		if invasion_mode.active:
			invasion_mode.apply_pilot_portal_physics(pilot)
		if city_world.harbor_boat != null and pilot.global_position.distance_to(city_world.harbor_boat.global_position) < 24.0 and not pilot.flying:
			pilot.set_moving_deck(city_world.harbor_boat)
		elif meridian.visible and pilot.global_position.distance_to(meridian.global_position) < 88.0 and not pilot.flying:
			pilot.set_moving_deck(meridian.deck_body)
