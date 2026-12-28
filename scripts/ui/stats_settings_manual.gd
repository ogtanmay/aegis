extends PanelContainer
class_name StatsSettingsManual
## Tabbed modal dialog for Statistics (Session / All Time), Settings & Keybinds,
## and the Flight Manual + AEGIS attribution credits.

signal closed

var _tabs: TabContainer
var _stats_text: Label
var _stats_total_mode: bool = false
var _rebinding_action: String = ""
var _kb_buttons: Dictionary = {}


func _ready() -> void:
	visible = false
	custom_minimum_size = Vector2(720, 480)
	_build_ui()


func open_tab(tab_idx: int) -> void:
	visible = true
	_tabs.current_tab = clampi(tab_idx, 0, _tabs.get_tab_count() - 1)
	refresh_stats()


func _build_ui() -> void:
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 10)
	add_child(root)

	var top := HBoxContainer.new()
	var title := Label.new()
	title.text = "AEGIS SYSTEMS CONSOLE"
	title.add_theme_font_size_override("font_size", 19)
	title.add_theme_color_override("font_color", Color(1.0, 0.78, 0.34))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(title)
	var close_btn := Button.new()
	close_btn.text = "Close [Esc]"
	close_btn.pressed.connect(func():
		visible = false
		_rebinding_action = ""
		closed.emit()
	)
	top.add_child(close_btn)
	root.add_child(top)

	_tabs = TabContainer.new()
	_tabs.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(_tabs)

	_build_stats_tab()
	_build_settings_tab()
	_build_manual_tab()


func _build_stats_tab() -> void:
	var box := VBoxContainer.new()
	box.name = "Statistics"
	box.add_theme_constant_override("separation", 10)
	var row := HBoxContainer.new()
	var b_sess := Button.new()
	b_sess.text = "This Session"
	b_sess.pressed.connect(func():
		_stats_total_mode = false
		refresh_stats()
	)
	var b_tot := Button.new()
	b_tot.text = "All Time"
	b_tot.pressed.connect(func():
		_stats_total_mode = true
		refresh_stats()
	)
	row.add_child(b_sess)
	row.add_child(b_tot)
	box.add_child(row)

	_stats_text = Label.new()
	_stats_text.autowrap_mode = TextServer.AUTOWRAP_WORD
	box.add_child(_stats_text)
	_tabs.add_child(box)


func refresh_stats() -> void:
	var src: Dictionary = SaveManager.data["stats_total"] if _stats_total_mode else GameState.stats_session
	var recs: Dictionary = SaveManager.data.get("records", {})
	var secs := int(float(src.get("playtime_sec", 0.0)))
	var hh := secs / 3600
	var mm := (secs % 3600) / 60
	var ss := secs % 60
	_stats_text.text = (
		"Flight Distance: %.3f km     Running Distance: %.3f km\n"
		+ "Top Flight Speed: %.0f km/h     Peak Altitude: %.0f m\n"
		+ "Longest Flight: %.3f km     Time Played: %02d:%02d:%02d\n\n"
		+ "Damaged Area: %.0f m²     Structural Collapses: %d\n"
		+ "Cars Damaged: %d     Streetlights Down: %d\n"
		+ "Enemies Defeated: %d     Incidents Resolved: %d\n\n"
		+ "Records — Best Gate Run: %.2fs   Best Arena Wave: %d   High Combo: %d HIT"
	) % [
		float(src.get("flight_km", 0.0)), float(src.get("run_km", 0.0)),
		float(src.get("top_speed_kmh", 0.0)), float(src.get("peak_altitude_m", 0.0)),
		float(src.get("longest_flight_km", 0.0)), hh, mm, ss,
		float(src.get("damaged_area_m2", 0.0)), int(src.get("collapses", 0)),
		int(src.get("cars_damaged", 0)), int(src.get("lights_down", 0)),
		int(src.get("enemies_defeated", 0)), int(src.get("incidents_resolved", 0)),
		float(recs.get("best_gate_time", 0.0)), int(recs.get("best_arena_wave", 0)), int(recs.get("high_combo", 0)),
	]


func _build_settings_tab() -> void:
	var scroll := ScrollContainer.new()
	scroll.name = "Settings & Keys"
	var box := VBoxContainer.new()
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.add_theme_constant_override("separation", 8)

	var master_slider := _make_slider_row(box, "Master Volume", 0.0, 1.0, AudioManager.master_volume, func(v: float):
		AudioManager.master_volume = v
		SaveManager.set_value("settings", "master_volume", v)
	)
	var _sfx_slider := _make_slider_row(box, "SFX Volume", 0.0, 1.0, AudioManager.sfx_volume, func(v: float):
		AudioManager.sfx_volume = v
		SaveManager.set_value("settings", "sfx_volume", v)
	)
	var _mus_slider := _make_slider_row(box, "Music Volume", 0.0, 1.0, AudioManager.music_volume, func(v: float):
		AudioManager.music_volume = v
		SaveManager.set_value("settings", "music_volume", v)
	)
	var _shake_slider := _make_slider_row(box, "Camera Shake", 0.0, 1.5, float(SaveManager.get_value("settings", "camera_shake", 1.0)), func(v: float):
		SaveManager.set_value("settings", "camera_shake", v)
	)
	master_slider.tooltip_text = "Master audio level"

	var kb_hdr := Label.new()
	kb_hdr.text = "CUSTOMIZABLE KEYBINDS"
	kb_hdr.add_theme_color_override("font_color", Color(0.36, 0.92, 1.0))
	box.add_child(kb_hdr)

	for aid in InputManager.REBINDABLE_DEFAULTS.keys():
		var spec: Dictionary = InputManager.REBINDABLE_DEFAULTS[aid]
		var r := HBoxContainer.new()
		var lbl := Label.new()
		lbl.text = "%s (%s)" % [spec["label"], spec["hint"]]
		lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		r.add_child(lbl)
		var btn := Button.new()
		btn.custom_minimum_size = Vector2(120, 0)
		btn.text = InputManager.get_key_label(aid)
		btn.pressed.connect(func():
			_rebinding_action = aid
			btn.text = "Press key..."
		)
		r.add_child(btn)
		_kb_buttons[aid] = btn
		box.add_child(r)

	var reset_kb := Button.new()
	reset_kb.text = "Reset Keybinds to Default"
	reset_kb.pressed.connect(func():
		InputManager.reset_keybinds()
		for k in _kb_buttons.keys():
			_kb_buttons[k].text = InputManager.get_key_label(k)
	)
	box.add_child(reset_kb)
	scroll.add_child(box)
	_tabs.add_child(scroll)


func _make_slider_row(parent: VBoxContainer, label_text: String, min_v: float, max_v: float, cur_v: float, on_change: Callable) -> HSlider:
	var row := HBoxContainer.new()
	var lbl := Label.new()
	lbl.text = label_text
	lbl.custom_minimum_size = Vector2(180, 0)
	row.add_child(lbl)
	var sl := HSlider.new()
	sl.min_value = min_v
	sl.max_value = max_v
	sl.step = 0.05
	sl.value = cur_v
	sl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sl.value_changed.connect(on_change)
	row.add_child(sl)
	parent.add_child(row)
	return sl


func _build_manual_tab() -> void:
	var box := VBoxContainer.new()
	box.name = "Manual & Credits"
	box.add_theme_constant_override("separation", 10)
	var txt := Label.new()
	txt.autowrap_mode = TextServer.AUTOWRAP_WORD
	txt.text = (
		"FLIGHT & MOVEMENT\n"
		+ "WASD / Arrows — Move & Steer    |    Space / C — Lift / Descend\n"
		+ "Shift — Boost / Sprint          |    F — Toggle Flight\n"
		+ "B — Air Dash   |   V — Flip (S+V Back Vault)   |   L / Double-Tap A,D — Evasive Roll\n\n"
		+ "COMBAT & ARMOR\n"
		+ "LMB — Palm Pulse   |   RMB — Twin Beams / Unibeam   |   J — Melee   |   K — Guard\n"
		+ "Q — Suit Signature Ultimate   |   X — Fracture Blast   |   Y — Nanoblades\n"
		+ "` (Backquote) — Cycle Arc Power (BAL / THR / WPN / SHD)\n"
		+ "Comma (<) — Step Out as Tony Stark   |   Enter — Recall Suit\n"
		+ "N — City Light   |   O — Weather   |   M — Mute   |   H — Manual   |   Esc — Pause\n\n"
		+ "CREDITS & LICENSE\n"
		+ "AEGIS by Mnilax (https://github.com/Mnilax/aegis · https://x.com/mnilax)\n"
		+ "Ported to Godot 4.3+ GDScript (Forward+). Retain LICENSE and CREDITS.md with all distributions."
	)
	box.add_child(txt)
	_tabs.add_child(box)


func _input(event: InputEvent) -> void:
	if _rebinding_action != "" and event is InputEventKey and event.pressed:
		get_viewport().set_input_as_handled()
		if event.physical_keycode != KEY_ESCAPE:
			InputManager.rebind_action(_rebinding_action, event.physical_keycode)
		if _kb_buttons.has(_rebinding_action):
			_kb_buttons[_rebinding_action].text = InputManager.get_key_label(_rebinding_action)
		_rebinding_action = ""
