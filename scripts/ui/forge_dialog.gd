extends PanelContainer
class_name ForgeDialog
## Interactive Modular Suit Forge: 3x3 circuit matrix, 11 modules, 5 saveable loadouts,
## live synergy links, and computed stat multipliers persisted under user://save.json.

signal closed

var _selected_mod_id: String = "A1"
var _grid_buttons: Array[Button] = []
var _slot_buttons: Array[Button] = []
var _stats_label: Label
var _links_label: Label
var _mod_desc_label: Label


func _ready() -> void:
	visible = false
	custom_minimum_size = Vector2(780, 520)
	_build_ui()


func open_forge() -> void:
	visible = true
	refresh()


func close_forge() -> void:
	visible = false
	closed.emit()


func _build_ui() -> void:
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 12)
	add_child(root)

	# Header
	var head := HBoxContainer.new()
	var title := Label.new()
	title.text = "MODULAR SUIT FORGE  ·  3×3 CIRCUIT MATRIX"
	title.add_theme_font_size_override("font_size", 20)
	title.add_theme_color_override("font_color", Color(1.0, 0.78, 0.34))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(title)
	var close_btn := Button.new()
	close_btn.text = "Close [Esc]"
	close_btn.pressed.connect(close_forge)
	head.add_child(close_btn)
	root.add_child(head)

	# 5 Loadout Slots
	var slots_row := HBoxContainer.new()
	slots_row.add_theme_constant_override("separation", 8)
	for i in range(5):
		var sb := Button.new()
		sb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		sb.pressed.connect(func(): _select_slot(i))
		slots_row.add_child(sb)
		_slot_buttons.append(sb)
	root.add_child(slots_row)

	# Body split: Grid | Module Palette | Modifiers
	var body := HBoxContainer.new()
	body.add_theme_constant_override("separation", 16)
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(body)

	var grid_wrap := VBoxContainer.new()
	grid_wrap.add_theme_constant_override("separation", 8)
	var grid_lbl := Label.new()
	grid_lbl.text = "Click a cell to install / clear module"
	grid_lbl.add_theme_color_override("font_color", Color(0.62, 0.75, 0.88))
	grid_wrap.add_child(grid_lbl)
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 8)
	for idx in range(9):
		var b := Button.new()
		b.custom_minimum_size = Vector2(92, 74)
		b.pressed.connect(func(): _toggle_cell(idx))
		grid.add_child(b)
		_grid_buttons.append(b)
	grid_wrap.add_child(grid)
	_links_label = Label.new()
	_links_label.add_theme_color_override("font_color", Color(0.36, 0.92, 1.0))
	grid_wrap.add_child(_links_label)
	body.add_child(grid_wrap)

	var palette_scroll := ScrollContainer.new()
	palette_scroll.custom_minimum_size = Vector2(230, 290)
	var palette := VBoxContainer.new()
	palette.add_theme_constant_override("separation", 5)
	for m in DataRegistry.forge_modules:
		var mb := Button.new()
		var mid: String = m.get("id", "")
		mb.text = "%s  %s" % [mid, m.get("name", "")]
		mb.alignment = HORIZONTAL_ALIGNMENT_LEFT
		mb.pressed.connect(func():
			_selected_mod_id = mid
			_mod_desc_label.text = "%s — %s" % [m.get("name", ""), m.get("desc", "")]
		)
		palette.add_child(mb)
	palette_scroll.add_child(palette)
	body.add_child(palette_scroll)

	var stats_box := VBoxContainer.new()
	stats_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var st_head := Label.new()
	st_head.text = "ACTIVE MULTIPLIERS"
	st_head.add_theme_color_override("font_color", Color(1.0, 0.78, 0.34))
	stats_box.add_child(st_head)
	_stats_label = Label.new()
	_stats_label.autowrap_mode = TextServer.AUTOWRAP_WORD
	stats_box.add_child(_stats_label)
	body.add_child(stats_box)

	_mod_desc_label = Label.new()
	_mod_desc_label.add_theme_color_override("font_color", Color(0.75, 0.85, 0.95))
	_mod_desc_label.text = "Select any module from the list, then click a circuit cell."
	root.add_child(_mod_desc_label)


func _select_slot(idx: int) -> void:
	SaveManager.data["forge"]["active_slot"] = idx
	SaveManager.commit()
	GameState.recompute_forge()
	AudioManager.play_click()
	refresh()


func _toggle_cell(idx: int) -> void:
	var fdata: Dictionary = SaveManager.data["forge"]
	var active := clampi(int(fdata.get("active_slot", 0)), 0, 4)
	var grid: Array = fdata["slots"][active]["grid"]
	if grid[idx] == _selected_mod_id:
		grid[idx] = null
	else:
		grid[idx] = _selected_mod_id
	SaveManager.commit()
	GameState.recompute_forge()
	AudioManager.play_power_shift()
	refresh()


func refresh() -> void:
	var fdata: Dictionary = SaveManager.data.get("forge", {})
	var active := clampi(int(fdata.get("active_slot", 0)), 0, 4)
	var slots: Array = fdata.get("slots", [])
	for i in range(_slot_buttons.size()):
		if i < slots.size():
			_slot_buttons[i].text = "%d: %s%s" % [i + 1, slots[i].get("name", "Slot"), " ★" if i == active else ""]
	var grid: Array = slots[active].get("grid", []) if active < slots.size() else []
	for i in range(9):
		var val: Variant = grid[i] if i < grid.size() else null
		if val == null or typeof(val) != TYPE_STRING:
			_grid_buttons[i].text = "EMPTY"
		else:
			var m := DataRegistry.get_forge_module(val)
			_grid_buttons[i].text = "%s\n%s" % [val, m.get("slot", "").to_upper()]
	var mods := DataRegistry.compute_forge_modifiers(grid)
	_links_label.text = "Synergy Links: %d (+%d%%)" % [int(mods["synergy_links"]), int(mods["synergy_links"]) * 4]
	_stats_label.text = (
		"Flight Speed: %.2f×\n"
		+ "Weapon Damage: %.2f×\n"
		+ "Salvo Power: %.2f×\n"
		+ "Melee Force: %.2f×\n"
		+ "Shield Integrity: %.2f×\n"
		+ "Nanite Regen: %.1f HP/s\n"
		+ "Arc Recharge: %.2f×\n"
		+ "Multi-Lock Cap: %d\n"
		+ "Ice Shield: %s"
	) % [
		mods["flight_mult"], mods["damage_mult"], mods["salvo_mult"], mods["melee_mult"],
		mods["shield_mult"], mods["hp_regen"], mods["recharge_mult"],
		int(mods["multi_lock_cap"]), "ACTIVE" if bool(mods["ice_shield"]) else "OFF",
	]
