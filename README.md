# AEGIS (Godot 4.3+ Forward+)

Native **Godot 4.3+ (Forward+ / GDScript)** port of **AEGIS** — a 3D armored flight sandbox with destructible city blocks, 37 modular suits, Suit Forge, Hall of Armor, Motion Lab, side events, and a 5-chapter story campaign.

## Open & Run

1. Install **Godot 4.3 or newer** (standard build, GDScript).
2. Open Godot Project Manager → **Import** → select `project.godot` at the root of this repository.
3. Wait for Godot to import the GLB models, PBR textures, and shaders inside `res://assets/`.
4. Press **F5** (Play Project) to launch into the Hangar & Main Menu.

> Note: The Forward+ renderer requires a Vulkan / Direct3D 12 / Metal capable GPU. Desktop export presets (Windows, Linux, macOS) are preconfigured in `export_presets.cfg`.

## Controls

| Input | Action |
|---|---|
| **WASD / Arrows + Mouse** | Move and steer |
| **Space / C** | Lift off & climb / Descend & land |
| **Shift / F** | Boost (or sprint) / Toggle flight |
| **LMB / RMB** | Palm pulse / Twin beams |
| **J / K / L** | Melee strike / Guard / Evasive roll |
| **Q / X / Y** | Suit signature ultimate / Fracture blast / Nanoblades |
| **B / V / S+V** | Air dash / Flip / Back vault |
| **` (Backquote)** | Cycle Arc Reactor power (BAL / THR / WPN / SHD) |
| **Comma (<) / Enter** | Step out as Tony Stark / Recall suit |
| **Ctrl+B / Ctrl+V** | Spawn Iron Monger boss / Veronica Hulkbuster drop |
| **N / O / M / H / Esc** | Light / Weather / Mute / Manual / Pause |

## Included Systems

- **37 Suits** (`data/suits.json`) with distinct stats, 12-slot finish palettes, drive ribbons, wings/thrusters, optical camo, and signature ultimates.
- **Modular Suit Forge**: 3×3 circuit matrix, 11 modules, adjacent link synergies, and 5 saveable loadouts (`user://save.json`).
- **Story Campaign (5 Chapters)**: Workshop → First Flight → Weapons Run → Iron Monger → Riftfall.
- **Modes & Locations**: Free Flight, City Patrol, Combat Sim, Invasion (Sky Breach portal & shield relays), Gate Run, Northstar Pier, Grand Prix F1 circuit, Stark Penthouse, Arctic Outpost, Meridian Skyport (tilting deck), Hall of Armor (4 wings, 7 Tony Stark outfits), and Motion Lab (`data/generated/motion32_clips.json`).
- **Converted Assets**: 14 GLB models (`assets/models/`), PBR asphalt & sky textures (`assets/textures/`), audio sample maps (`assets/audio/`), and all 9 generated JSON datasets (`data/generated/`).

## Credits & License

**[AEGIS](https://github.com/Mnilax/aegis) by [Mnilax](https://x.com/mnilax)**

Retain `LICENSE` and `CREDITS.md` with any distribution.
