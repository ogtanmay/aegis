extends Node
## Procedural audio & thruster/music engine using Godot AudioStreamGenerator.
## Replaces Web Audio synthesis from sound.js and adaptive-music.js cleanly.

const MIX_RATE := 44100.0

var muted: bool = false
var master_volume: float = 0.85
var sfx_volume: float = 0.9
var music_volume: float = 0.55

var _thruster_player: AudioStreamPlayer
var _thruster_pb: AudioStreamGeneratorPlayback
var _sfx_player: AudioStreamPlayer
var _sfx_pb: AudioStreamGeneratorPlayback
var _music_player: AudioStreamPlayer
var _music_pb: AudioStreamGeneratorPlayback

var _thruster_phase: float = 0.0
var _thruster_intensity: float = 0.0
var _thruster_speed: float = 0.0
var _combat_intensity: float = 0.0
var _music_phase: float = 0.0
var _music_lfo: float = 0.0
var _active_sfx: Array = []


func _ready() -> void:
	muted = bool(SaveManager.get_value("settings", "muted", false))
	master_volume = float(SaveManager.get_value("settings", "master_volume", 0.85))
	sfx_volume = float(SaveManager.get_value("settings", "sfx_volume", 0.9))
	music_volume = float(SaveManager.get_value("settings", "music_volume", 0.55))

	_thruster_player = _make_gen_player(0.12)
	_sfx_player = _make_gen_player(0.25)
	_music_player = _make_gen_player(0.2)

	if _thruster_player.get_stream_playback() is AudioStreamGeneratorPlayback:
		_thruster_pb = _thruster_player.get_stream_playback()
	if _sfx_player.get_stream_playback() is AudioStreamGeneratorPlayback:
		_sfx_pb = _sfx_player.get_stream_playback()
	if _music_player.get_stream_playback() is AudioStreamGeneratorPlayback:
		_music_pb = _music_player.get_stream_playback()


func _make_gen_player(buffer_len: float) -> AudioStreamPlayer:
	var gen := AudioStreamGenerator.new()
	gen.mix_rate = MIX_RATE
	gen.buffer_length = buffer_len
	var player := AudioStreamPlayer.new()
	player.stream = gen
	add_child(player)
	player.play()
	return player


func _process(_delta: float) -> void:
	var gain := 0.0 if muted else master_volume
	_fill_thruster(gain * sfx_volume)
	_fill_sfx(gain * sfx_volume)
	_fill_music(gain * music_volume)


func set_muted(flag: bool) -> void:
	muted = flag
	SaveManager.set_value("settings", "muted", muted)
	GameState.notify("SOUND %s" % ("OFF" if muted else "ON"), 0.9)


func toggle_mute() -> void:
	set_muted(not muted)


func set_thruster(intensity: float, speed_norm: float) -> void:
	_thruster_intensity = clampf(intensity, 0.0, 1.0)
	_thruster_speed = clampf(speed_norm, 0.0, 1.5)


func set_combat_intensity(level: float) -> void:
	_combat_intensity = clampf(level, 0.0, 1.0)


func play_repulsor(pitch_scale: float = 1.0) -> void:
	_push_sfx(980.0 * pitch_scale, 220.0, 0.16, 0.34, "saw")


func play_beam() -> void:
	_push_sfx(320.0, 190.0, 0.22, 0.26, "sine")


func play_impact(heavy: bool = false) -> void:
	_push_sfx(145.0 if heavy else 220.0, 42.0, 0.32 if heavy else 0.16, 0.45 if heavy else 0.28, "noise")


func play_sonic_boom() -> void:
	_push_sfx(180.0, 32.0, 0.55, 0.52, "noise")


func play_thunderclap() -> void:
	_push_sfx(125.0, 26.0, 0.65, 0.58, "noise")


func play_lightning() -> void:
	_push_sfx(1600.0, 95.0, 0.42, 0.4, "noise")


func play_trick(kind: String) -> void:
	match kind:
		"dash":
			_push_sfx(640.0, 180.0, 0.26, 0.3, "saw")
		"roll":
			_push_sfx(480.0, 310.0, 0.2, 0.22, "sine")
		"reverse":
			_push_sfx(260.0, 740.0, 0.28, 0.26, "saw")
		_:
			_push_sfx(390.0, 520.0, 0.18, 0.2, "sine")


func play_click() -> void:
	_push_sfx(880.0, 520.0, 0.045, 0.12, "sine")


func play_power_shift() -> void:
	_push_sfx(320.0, 680.0, 0.14, 0.2, "sine")


func play_alarm() -> void:
	_push_sfx(620.0, 410.0, 0.36, 0.28, "saw")


func _push_sfx(f_start: float, f_end: float, dur: float, amp: float, wave: String) -> void:
	if muted:
		return
	if _active_sfx.size() > 16:
		_active_sfx.pop_front()
	_active_sfx.append({
		"t": 0.0, "dur": dur, "f0": f_start, "f1": f_end,
		"amp": amp, "wave": wave, "phase": 0.0,
	})


func _fill_thruster(gain: float) -> void:
	if _thruster_pb == null:
		return
	var frames := _thruster_pb.get_frames_available()
	var inv_rate := 1.0 / MIX_RATE
	for _i in range(frames):
		var freq := 58.0 + _thruster_speed * 92.0
		_thruster_phase = fmod(_thruster_phase + freq * inv_rate, 1.0)
		var hum := sin(_thruster_phase * TAU) * 0.65 + sin(_thruster_phase * TAU * 2.0) * 0.25
		var hiss := (randf() * 2.0 - 1.0) * 0.22 * _thruster_speed
		var sample := (hum + hiss) * _thruster_intensity * 0.2 * gain
		_thruster_pb.push_frame(Vector2(sample, sample))


func _fill_sfx(gain: float) -> void:
	if _sfx_pb == null:
		return
	var frames := _sfx_pb.get_frames_available()
	var dt := 1.0 / MIX_RATE
	for _i in range(frames):
		var sum := 0.0
		var idx := _active_sfx.size() - 1
		while idx >= 0:
			var s: Dictionary = _active_sfx[idx]
			var u: float = float(s["t"]) / maxf(0.001, float(s["dur"]))
			if u >= 1.0:
				_active_sfx.remove_at(idx)
				idx -= 1
				continue
			var freq: float = lerpf(float(s["f0"]), float(s["f1"]), u)
			s["phase"] = fmod(float(s["phase"]) + freq * dt, 1.0)
			var env := (1.0 - u) * (1.0 - u)
			var v := 0.0
			match s["wave"]:
				"saw":
					v = (float(s["phase"]) * 2.0 - 1.0)
				"noise":
					v = (randf() * 2.0 - 1.0) * 0.7 + sin(float(s["phase"]) * TAU) * 0.5
				_:
					v = sin(float(s["phase"]) * TAU)
			sum += v * env * float(s["amp"])
			s["t"] = float(s["t"]) + dt
			idx -= 1
		sum = clampf(sum * gain, -0.92, 0.92)
		_sfx_pb.push_frame(Vector2(sum, sum))


func _fill_music(gain: float) -> void:
	if _music_pb == null:
		return
	var frames := _music_pb.get_frames_available()
	var dt := 1.0 / MIX_RATE
	var base := 55.0 + _combat_intensity * 18.0
	for _i in range(frames):
		_music_phase = fmod(_music_phase + base * dt, 1.0)
		_music_lfo = fmod(_music_lfo + (0.2 + _combat_intensity * 0.9) * dt, 1.0)
		var pad := (
			sin(_music_phase * TAU) * 0.5
			+ sin(_music_phase * TAU * 1.498) * 0.3
			+ sin(_music_phase * TAU * 2.0) * 0.18 * (0.4 + _combat_intensity * 0.6)
		)
		var pulse := 0.68 + 0.32 * sin(_music_lfo * TAU)
		var s := pad * pulse * 0.12 * gain
		_music_pb.push_frame(Vector2(s, s))
