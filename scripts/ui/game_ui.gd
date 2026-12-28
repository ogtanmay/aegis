extends CanvasLayer
class_name GameUI
## Complete AEGIS UI layer: Main Menu (grouped tabs: Missions / Events / Locations),
## Suit Picker (01/37), in-game flight & combat HUD, Power Diversion bar, Boss bar,
## Campaign tracker, Hall of Armor wardrobe bar, Motion Lab controls, Forge, Stats/Settings,
## KO overlay, and toast notifications.

signal launch_mode_requested(mode_id: int)
signal spawn_boss_requested(boss_id: String)
signal veronica_requested
signal restore_city_requested
signal suit_up_requested
signal clip_selected(clip_name: String)
signal lab_playback_changed(playing: bool, speed: float)

var menu_panel: Control
var hud_panel: Control
var hall_bar: HBoxContainer
var lab_bar: HBoxContainer
var ko_panel: PanelContainer
var forge_dialog: ForgeDialog
var console_dialog: StatsSettingsManual

var _menu_group: String = "missions"
var _mode_buttons: Array[Dictionary] = []
var _suit_label: Label
var _suit_name: Label
var _suit_spec: Label
var _suit_stats: Label
var _hp_bar: ProgressBar
var _hp_text: Label
var _energy_bar: ProgressBar
var _km_label: Label
var _alt_label: Label
var _stance_label: Label
var _biome_label: Label
var _power_label: Label
var _boss_box: PanelContainer
var _boss_title: Label
var _boss_phase: Label
var _boss_bar: ProgressBar
var _campaign_box: PanelContainer
var _campaign_title: Label
var _campaign_obj: Label
var _combo_label: Label
var _status_label: Label
var _toast_label: Label
var _toast_timer: float = 0.0
var _outfit_label: Label
var _clip_option: OptionButton
var _lab_playing: bool = true


func _ready() -> void:
	layer = 10
	_build_menu()
	_build_hud()
	_build_hall_bar()
	_build_lab_bar()
	_build_ko_overlay()
	_build_toast()

	forge_dialog = ForgeDialog.new()
	forge_dialog.set_anchors_preset(Control.PRESET_CENTER)
	forge_dialog.position = Vector2(-390, -260)
	add_child(forge_dialog)

	console_dialog = StatsSettingsManual.new()
	console_dialog.set_anchors_preset(Control.PRESET_CENTER)
	console_dialog.position = Vector2(-360, -240)
	add_child(console_dialog)

	GameState.suit_changed.connect(func(_i: int, _s: Dictionary): _refresh_suit_card())
	GameState.power_mode_changed.connect(func(_id: String, s: Dictionary): _refresh_power(s))
	GameState.campaign_updated.connect(func(_m: Dictionary, _c: Array): _refresh_campaign())
	GameState.outfit_changed.connect(func(_id: String, s: Dictionary): _refresh_outfit(s))
	GameState.toast_requested.connect(_show_toast)
	GameState.mode_changed.connect(_on_mode_changed)
	GameState.pause_changed.connect(func(p: bool): menu_panel.visible = (p or GameState.current_mode == GameState.Mode.MENU))

	_refresh_suit_card()
	_refresh_power(GameState.get_power_spec())
	_refresh_campaign()
	_on_mode_changed(GameState.current_mode, GameState.current_mode)


func _build_menu() -> void:
	menu_panel = Control.new()
	menu_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(menu_panel)

	var left := VBoxContainer.new()
	left.position = Vector2(48, 42)
	left.custom_minimum_size = Vector2(360, 0)
	left.add_theme_constant_override("separation", 10)
	menu_panel.add_child(left)

	var brand := Label.new()
	brand.text = "AEGIS"
	brand.add_theme_font_size_override("font_size", 56)
	brand.add_theme_color_override("font_color", Color(1.0, 0.78, 0.34))
	left.add_child(brand)

	var sub := Label.new()
	sub.text = "GODOT 4.3+ FORWARD+ EDITION"
	sub.add_theme_font_size_override("font_size", 13)
	sub.add_theme_color_override("font_color", Color(0.36, 0.92, 1.0))
	left.add_child(sub)

	# Group tabs
	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 6)
	for g in ["missions", "events", "locations"]:
		var tb := Button.new()
		tb.text = g.to_upper()
		tb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tb.pressed.connect(func(): _set_menu_group(g))
		tabs.add_child(tb)
	left.add_child(tabs)

	var mode_defs := [
		["missions", "Story Campaign", "5-chapter campaign", GameState.Mode.CAMPAIGN],
		["missions", "Free Flight", "Explore the city", GameState.Mode.FREE_FLIGHT],
		["missions", "City Patrol", "Fight street gangs", GameState.Mode.PATROL],
		["missions", "Combat Sim", "Wave endurance", GameState.Mode.ARENA],
		["missions", "Invasion", "Close the rift", GameState.Mode.INVASION],
		["missions", "Gate Run", "Race the clock", GameState.Mode.GATE_RUN],
		["events", "Northstar Pier", "Explore the rides", GameState.Mode.PIER],
		["events", "Grand Prix", "Coastal F1 circuit", GameState.Mode.GRAND_PRIX],
		["locations", "Stark Penthouse", "Balcony dive launch", GameState.Mode.PENTHOUSE],
		["locations", "Arctic Outpost", "Global cryo biome", GameState.Mode.ARCTIC],
		["locations", "Meridian Skyport", "Tilting carrier deck", GameState.Mode.MERIDIAN],
		["locations", "Hall of Armor", "Walk as Tony Stark", GameState.Mode.HALL_OF_ARMOR],
	]
	for d in mode_defs:
		var btn := Button.new()
		btn.text = "%s  —  %s" % [d[1], d[2]]
		btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
		var mode_val: int = d[3]
		btn.pressed.connect(func(): launch_mode_requested.emit(mode_val))
		left.add_child(btn)
		_mode_buttons.append({"group": d[0], "btn": btn})
	_set_menu_group("missions")

	var resume_btn := Button.new()
	resume_btn.text = "Resume / Return to City"
	resume_btn.pressed.connect(func():
		if GameState.current_mode == GameState.Mode.MENU:
			launch_mode_requested.emit(GameState.Mode.FREE_FLIGHT)
		else:
			GameState.set_paused(false)
			InputManager.set_mouse_capture(true)
	)
	left.add_child(resume_btn)

	# Bottom-center suit picker
	var picker := PanelContainer.new()
	picker.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	picker.position = Vector2(-210, -112)
	picker.custom_minimum_size = Vector2(420, 82)
	var ph := HBoxContainer.new()
	ph.add_theme_constant_override("separation", 12)
	var prev_b := Button.new()
	prev_b.text = "◀"
	prev_b.pressed.connect(func(): GameState.cycle_suit(-1))
	ph.add_child(prev_b)
	var pv := VBoxContainer.new()
	pv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_suit_label = Label.new()
	_suit_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_suit_label.add_theme_color_override("font_color", Color(0.62, 0.78, 0.92))
	_suit_name = Label.new()
	_suit_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_suit_name.add_theme_font_size_override("font_size", 22)
	_suit_spec = Label.new()
	_suit_spec.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_suit_spec.add_theme_color_override("font_color", Color(1.0, 0.78, 0.34))
	_suit_stats = Label.new()
	_suit_stats.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	pv.add_child(_suit_label)
	pv.add_child(_suit_name)
	pv.add_child(_suit_spec)
	pv.add_child(_suit_stats)
	ph.add_child(pv)
	var next_b := Button.new()
	next_b.text = "▶"
	next_b.pressed.connect(func(): GameState.cycle_suit(1))
	ph.add_child(next_b)
	picker.add_child(ph)
	menu_panel.add_child(picker)

	# Top-right utility toolbar
	var tools := HBoxContainer.new()
	tools.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tools.position = Vector2(-620, 26)
	tools.add_theme_constant_override("separation", 8)
	var tool_defs := [
		["Suit Forge", func(): forge_dialog.open_forge()],
		["Motion Lab", func(): launch_mode_requested.emit(GameState.Mode.MOTION_LAB)],
		["Suit Up", func(): suit_up_requested.emit()],
		["Restore City", func(): restore_city_requested.emit()],
		["Stats", func(): console_dialog.open_tab(0)],
		["Settings", func(): console_dialog.open_tab(1)],
		["Manual", func(): console_dialog.open_tab(2)],
		["Light", func(): GameState.cycle_light_mode()],
		["Weather", func(): GameState.cycle_weather_mode()],
		["Sound", func(): AudioManager.toggle_mute()],
	]
	for td in tool_defs:
		var tb := Button.new()
		tb.text = td[0]
		tb.pressed.connect(td[1])
		tools.add_child(tb)
	menu_panel.add_child(tools)


func _set_menu_group(group: String) -> void:
	_menu_group = group
	for item in _mode_buttons:
		item["btn"].visible = (item["group"] == _menu_group)


func _build_hud() -> void:
	hud_panel = Control.new()
	hud_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(hud_panel)

	# Center reticle
	var ret := Label.new()
	ret.text = "◎"
	ret.add_theme_font_size_override("font_size", 24)
	ret.add_theme_color_override("font_color", Color(0.36, 0.92, 1.0, 0.78))
	ret.set_anchors_preset(Control.PRESET_CENTER)
	ret.position = Vector2(-11, -16)
	hud_panel.add_child(ret)

	# Campaign Tracker (Top-left)
	_campaign_box = PanelContainer.new()
	_campaign_box.position = Vector2(22, 22)
	_campaign_box.custom_minimum_size = Vector2(300, 0)
	var cv := VBoxContainer.new()
	_campaign_title = Label.new()
	_campaign_title.add_theme_color_override("font_color", Color(1.0, 0.78, 0.34))
	_campaign_obj = Label.new()
	_campaign_obj.autowrap_mode = TextServer.AUTOWRAP_WORD
	cv.add_child(_campaign_title)
	cv.add_child(_campaign_obj)
	_campaign_box.add_child(cv)
	hud_panel.add_child(_campaign_box)

	# Boss Bar (Top-center)
	_boss_box = PanelContainer.new()
	_boss_box.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_boss_box.position = Vector2(-240, 22)
	_boss_box.custom_minimum_size = Vector2(480, 0)
	_boss_box.visible = false
	var bv := VBoxContainer.new()
	var bh := HBoxContainer.new()
	_boss_title = Label.new()
	_boss_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_boss_title.add_theme_color_override("font_color", Color(1.0, 0.42, 0.32))
	_boss_phase = Label.new()
	bh.add_child(_boss_title)
	bh.add_child(_boss_phase)
	_boss_bar = ProgressBar.new()
	_boss_bar.max_value = 100.0
	_boss_bar.show_percentage = false
	_boss_bar.custom_minimum_size = Vector2(0, 14)
	bv.add_child(bh)
	bv.add_child(_boss_bar)
	_boss_box.add_child(bv)
	hud_panel.add_child(_boss_box)

	# Arc Power Diversion Bar (Top-right)
	var pbox := PanelContainer.new()
	pbox.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	pbox.position = Vector2(-330, 22)
	var ph := HBoxContainer.new()
	ph.add_theme_constant_override("separation", 6)
	_power_label = Label.new()
	_power_label.text = "ARC: BALANCED"
	_power_label.add_theme_color_override("font_color", Color(0.36, 0.92, 1.0))
	ph.add_child(_power_label)
	for m_id in ["balanced", "thrusters", "weapons", "shields"]:
		var pb := Button.new()
		pb.text = m_id.substr(0, 3).to_upper()
		pb.pressed.connect(func(): GameState.set_power_mode(m_id))
		ph.add_child(pb)
	pbox.add_child(ph)
	hud_panel.add_child(pbox)

	# Combo & status labels
	_combo_label = Label.new()
	_combo_label.set_anchors_preset(Control.PRESET_CENTER_RIGHT)
	_combo_label.position = Vector2(-240, -24)
	_combo_label.add_theme_font_size_override("font_size", 20)
	_combo_label.add_theme_color_override("font_color", Color(1.0, 0.82, 0.36))
	hud_panel.add_child(_combo_label)

	_status_label = Label.new()
	_status_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_status_label.position = Vector2(-180, 96)
	_status_label.custom_minimum_size = Vector2(360, 0)
	_status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hud_panel.add_child(_status_label)

	# Bottom Flight Telemetry Cluster
	var bottom := PanelContainer.new()
	bottom.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bottom.position = Vector2(-310, -102)
	bottom.custom_minimum_size = Vector2(620, 82)
	var bvb := VBoxContainer.new()
	var row1 := HBoxContainer.new()
	row1.add_theme_constant_override("separation", 18)
	_hp_text = Label.new()
	_hp_text.text = "ARMOR 100"
	_km_label = Label.new()
	_km_label.text = "0 KM/H"
	_km_label.add_theme_font_size_override("font_size", 24)
	_km_label.add_theme_color_override("font_color", Color(1.0, 0.78, 0.34))
	_alt_label = Label.new()
	_alt_label.text = "0 M"
	_alt_label.add_theme_font_size_override("font_size", 22)
	_stance_label = Label.new()
	_stance_label.text = "GROUND"
	_biome_label = Label.new()
	_biome_label.text = "MANHATTAN SKYLINE"
	_biome_label.add_theme_color_override("font_color", Color(0.36, 0.92, 1.0))
	row1.add_child(_hp_text)
	row1.add_child(_km_label)
	row1.add_child(_alt_label)
	row1.add_child(_stance_label)
	row1.add_child(_biome_label)
	bvb.add_child(row1)

	_hp_bar = ProgressBar.new()
	_hp_bar.max_value = 100.0
	_hp_bar.value = 100.0
	_hp_bar.show_percentage = false
	_hp_bar.custom_minimum_size = Vector2(0, 10)
	_energy_bar = ProgressBar.new()
	_energy_bar.max_value = 1.0
	_energy_bar.value = 1.0
	_energy_bar.show_percentage = false
	_energy_bar.custom_minimum_size = Vector2(0, 8)
	bvb.add_child(_hp_bar)
	bvb.add_child(_energy_bar)
	bottom.add_child(bvb)
	hud_panel.add_child(bottom)


func _build_hall_bar() -> void:
	hall_bar = HBoxContainer.new()
	hall_bar.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	hall_bar.position = Vector2(24, -60)
	hall_bar.add_theme_constant_override("separation", 8)
	hall_bar.visible = false
	_outfit_label = Label.new()
	_outfit_label.text = "Outfit: Executive"
	hall_bar.add_child(_outfit_label)
	var cyc := Button.new()
	cyc.text = "Cycle Outfit [C]"
	cyc.pressed.connect(func(): GameState.cycle_tony_outfit(1))
	hall_bar.add_child(cyc)
	var boss_btn := Button.new()
	boss_btn.text = "Spawn Iron Monger"
	boss_btn.pressed.connect(func(): spawn_boss_requested.emit("iron_monger"))
	hall_bar.add_child(boss_btn)
	var exit_btn := Button.new()
	exit_btn.text = "Back to Menu"
	exit_btn.pressed.connect(func(): launch_mode_requested.emit(GameState.Mode.MENU))
	hall_bar.add_child(exit_btn)
	add_child(hall_bar)


func _build_lab_bar() -> void:
	lab_bar = HBoxContainer.new()
	lab_bar.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	lab_bar.offset_top = -64
	lab_bar.offset_left = 24
	lab_bar.offset_right = -24
	lab_bar.add_theme_constant_override("separation", 10)
	lab_bar.visible = false

	_clip_option = OptionButton.new()
	_clip_option.custom_minimum_size = Vector2(220, 0)
	_clip_option.item_selected.connect(func(idx: int):
		clip_selected.emit(_clip_option.get_item_text(idx))
	)
	lab_bar.add_child(_clip_option)

	var play_btn := Button.new()
	play_btn.text = "Pause / Play"
	play_btn.pressed.connect(func():
		_lab_playing = not _lab_playing
		lab_playback_changed.emit(_lab_playing, 1.0)
	)
	lab_bar.add_child(play_btn)

	var spd := HSlider.new()
	spd.min_value = 0.25
	spd.max_value = 2.0
	spd.step = 0.25
	spd.value = 1.0
	spd.custom_minimum_size = Vector2(140, 0)
	spd.value_changed.connect(func(v: float): lab_playback_changed.emit(_lab_playing, v))
	lab_bar.add_child(spd)

	var back := Button.new()
	back.text = "Back to Menu"
	back.pressed.connect(func(): launch_mode_requested.emit(GameState.Mode.MENU))
	lab_bar.add_child(back)
	add_child(lab_bar)


func _build_ko_overlay() -> void:
	ko_panel = PanelContainer.new()
	ko_panel.set_anchors_preset(Control.PRESET_CENTER)
	ko_panel.position = Vector2(-180, -90)
	ko_panel.custom_minimum_size = Vector2(360, 180)
	ko_panel.visible = false
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	var t := Label.new()
	t.text = "ARMOR OFFLINE"
	t.add_theme_font_size_override("font_size", 28)
	t.add_theme_color_override("font_color", Color(1.0, 0.35, 0.3))
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var retry := Button.new()
	retry.text = "Retry [R]"
	retry.pressed.connect(func():
		ko_panel.visible = false
		launch_mode_requested.emit(GameState.current_mode)
	)
	v.add_child(t)
	v.add_child(retry)
	ko_panel.add_child(v)
	add_child(ko_panel)


func _build_toast() -> void:
	_toast_label = Label.new()
	_toast_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_toast_label.position = Vector2(-320, 138)
	_toast_label.custom_minimum_size = Vector2(640, 0)
	_toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast_label.add_theme_font_size_override("font_size", 16)
	_toast_label.add_theme_color_override("font_color", Color(1.0, 0.9, 0.6))
	add_child(_toast_label)


func _on_mode_changed(new_mode: int, _prev: int) -> void:
	menu_panel.visible = (new_mode == GameState.Mode.MENU)
	hud_panel.visible = (new_mode != GameState.Mode.MENU and new_mode != GameState.Mode.MOTION_LAB)
	hall_bar.visible = (new_mode == GameState.Mode.HALL_OF_ARMOR)
	lab_bar.visible = (new_mode == GameState.Mode.MOTION_LAB)
	ko_panel.visible = false
	_biome_label.text = GameState.current_biome
	_refresh_campaign()


func populate_lab_clips(names: Array) -> void:
	_clip_option.clear()
	for n in names:
		_clip_option.add_item(str(n))


func update_telemetry(speed_kmh: float, alt_m: float, stance: String) -> void:
	_km_label.text = "%.0f KM/H" % speed_kmh
	_alt_label.text = "%.0f M" % alt_m
	_stance_label.text = stance


func update_hp(hp: float, max_hp: float) -> void:
	_hp_bar.max_value = max_hp
	_hp_bar.value = hp
	_hp_text.text = "ARMOR %.0f / %.0f" % [hp, max_hp]


func update_energy(energy: float) -> void:
	_energy_bar.value = energy


func update_boss(active: bool, title: String, phase: String, ratio: float) -> void:
	_boss_box.visible = active
	if active:
		_boss_title.text = title
		_boss_phase.text = phase
		_boss_bar.value = ratio * 100.0


func update_combo(hits: int, mult: int, score: int) -> void:
	_combo_label.text = "" if hits <= 0 else "%d HIT · ×%d\n%d PTS" % [hits, mult, score]


func set_status(text: String) -> void:
	_status_label.text = text


func show_ko() -> void:
	ko_panel.visible = true
	InputManager.set_mouse_capture(false)


func _refresh_suit_card() -> void:
	var s := GameState.get_current_suit()
	if s.is_empty():
		return
	_suit_label.text = "%02d / %02d" % [GameState.suit_index + 1, DataRegistry.suits.size()]
	_suit_name.text = str(s.get("title", "Titan"))
	_suit_spec.text = str(s.get("spec", ""))
	_suit_stats.text = "Top %.0f km/h · Impact %.2f× · Boost %.1fs" % [
		roundf(float(s.get("boost", 82.0)) * 3.6),
		float(s.get("damage", 1.0)),
		1.0 / maxf(0.05, float(s.get("charge", 0.16))),
	]


func _refresh_power(spec: Dictionary) -> void:
	_power_label.text = "ARC: %s" % spec.get("label", "BALANCED")
	_power_label.add_theme_color_override("font_color", Color.html(spec.get("color", "#5cecff")))


func _refresh_campaign() -> void:
	var m := GameState.get_active_campaign_mission()
	if m.is_empty():
		_campaign_title.text = "CAMPAIGN COMPLETE"
		_campaign_obj.text = "All 5 chapters cleared. Free flight & Replay active."
	else:
		_campaign_title.text = "%s  ·  %s" % [m.get("chapter", ""), m.get("title", "")]
		_campaign_obj.text = str(m.get("objective", ""))


func _refresh_outfit(spec: Dictionary) -> void:
	_outfit_label.text = "Outfit: %s" % spec.get("shortName", "Executive")


func _show_toast(text: String, duration: float) -> void:
	_toast_label.text = text
	_toast_timer = duration


func _process(delta: float) -> void:
	if _toast_timer > 0.0:
		_toast_timer -= delta
		if _toast_timer <= 0.0:
			_toast_label.text = ""
