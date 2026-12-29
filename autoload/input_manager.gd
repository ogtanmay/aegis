extends Node
## Manages customizable keybinds, gamepad axis helpers, and mouse capture state.

const REBINDABLE_DEFAULTS := {
	"step_out": {"label": "Step Out of Armor", "keycode": KEY_COMMA, "hint": "Comma / < key"},
	"call_suit": {"label": "Call Suit (as Tony)", "keycode": KEY_ENTER, "hint": "Summons armor"},
	"signature": {"label": "Suit Signature Ultimate", "keycode": KEY_Q, "hint": "Unique per suit"},
	"car_lift": {"label": "Lift / Throw Car", "keycode": KEY_T, "hint": "Model 51 & Hulkbuster"},
	"nanoblades": {"label": "Forearm Blades Slash", "keycode": KEY_Y, "hint": "Close-quarters slash"},
	"radial_wheel": {"label": "Arc Radial Wheel", "keycode": KEY_Z, "hint": "Suits, biomes & tools"},
	"veronica_drop": {"label": "Veronica Hulkbuster Drop", "keycode": KEY_V, "hint": "Ctrl+V or hotkey"},
}

var mouse_captured: bool = false


func _ready() -> void:
	_apply_saved_keybinds()


func _apply_saved_keybinds() -> void:
	var saved: Dictionary = SaveManager.data.get("keybinds", {})
	for action_id in REBINDABLE_DEFAULTS.keys():
		if not InputMap.has_action(action_id):
			InputMap.add_action(action_id)
		var kc := int(saved.get(action_id, REBINDABLE_DEFAULTS[action_id]["keycode"]))
		_set_action_key(action_id, kc)


func _set_action_key(action_id: String, keycode: int) -> void:
	InputMap.action_erase_events(action_id)
	var ev := InputEventKey.new()
	ev.physical_keycode = keycode as Key
	InputMap.action_add_event(action_id, ev)


func rebind_action(action_id: String, keycode: int) -> void:
	if not REBINDABLE_DEFAULTS.has(action_id):
		return
	if keycode in [KEY_EQUAL, KEY_MINUS, KEY_KP_ADD, KEY_KP_SUBTRACT]:
		return
	_set_action_key(action_id, keycode)
	SaveManager.data["keybinds"][action_id] = keycode
	SaveManager.commit()
	GameState.notify("Rebound %s to %s" % [REBINDABLE_DEFAULTS[action_id]["label"], OS.get_keycode_string(keycode)], 1.2)


func reset_keybinds() -> void:
	SaveManager.data["keybinds"] = {}
	SaveManager.commit()
	_apply_saved_keybinds()
	GameState.notify("Keybinds reset to defaults", 1.2)


func get_key_label(action_id: String) -> String:
	var events := InputMap.action_get_events(action_id)
	for ev in events:
		if ev is InputEventKey:
			return OS.get_keycode_string(ev.physical_keycode)
	return "?"


func set_mouse_capture(capture: bool) -> void:
	mouse_captured = capture
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED if capture else Input.MOUSE_MODE_VISIBLE)


func get_move_vector() -> Vector2:
	var x := Input.get_axis("move_left", "move_right")
	var y := Input.get_axis("move_forward", "move_back")
	var gp_x := Input.get_joy_axis(0, JOY_AXIS_LEFT_X)
	var gp_y := Input.get_joy_axis(0, JOY_AXIS_LEFT_Y)
	if absf(gp_x) > 0.16:
		x = gp_x
	if absf(gp_y) > 0.16:
		y = gp_y
	var vec := Vector2(x, y)
	return vec.limit_length(1.0)


func get_gamepad_look() -> Vector2:
	var lx := Input.get_joy_axis(0, JOY_AXIS_RIGHT_X)
	var ly := Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y)
	if absf(lx) < 0.15:
		lx = 0.0
	if absf(ly) < 0.15:
		ly = 0.0
	return Vector2(lx, ly)
