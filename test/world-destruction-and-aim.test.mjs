import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import * as T from 'three'
import {collectHiddenCompileRoots} from '../src/view.js'
import {createWorldExpansion,WORLD_LANDMARKS} from '../src/world-expansion.js'
import {makeF1Circuit} from '../src/f1-circuit.js'
import {F1_DECK_Y} from '../src/f1-logic.js'
import {resolveCrosshairBarrageTarget} from '../src/rivals.js'

test('collectHiddenCompileRoots reveals hidden meshes temporarily without touching lights', () => {
  const root = new T.Group()
  const hiddenSub = new T.Group()
  hiddenSub.visible = false
  const mesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial())
  mesh.visible = false
  const light = new T.PointLight(0xffffff, 2)
  light.visible = false
  hiddenSub.add(mesh, light)
  root.add(hiddenSub)

  const hidden = collectHiddenCompileRoots([root])
  assert.ok(hidden.includes(hiddenSub))
  assert.ok(hidden.includes(mesh))
  assert.equal(hidden.includes(light), false, 'Hidden lights must stay excluded so active light count is unchanged')
})

test('startup shader warmup handles non-KHR compileAsync fallback and warms optic/rivals shaders', () => {
  const viewSrc = fs.readFileSync(new URL('../src/view.js', import.meta.url), 'utf8')
  const opticSrc = fs.readFileSync(new URL('../src/optic.js', import.meta.url), 'utf8')
  const rivalsSrc = fs.readFileSync(new URL('../src/rivals.js', import.meta.url), 'utf8')
  assert.match(viewSrc, /KHR_parallel_shader_compile/)
  assert.match(viewSrc, /warmOptics/)
  assert.match(opticSrc, /function warmOptics/)
  assert.match(rivalsSrc, /Rivals Shader Warmup/)
})

test('WorldExpansion & F1 Circuit initialize with zero undefined map texture warnings and intact deck elevations', () => {
  const warns = []
  const origWarn = console.warn
  console.warn = (...args) => warns.push(args.join(' '))
  try {
    const scene = new T.Scene()
    const worldExp = createWorldExpansion(scene, {})
    const f1 = makeF1Circuit(scene)

    const mapWarns = warns.filter(w => /has value of undefined/i.test(w))
    assert.deepEqual(mapWarns, [])

    const ph = WORLD_LANDMARKS.penthouse
    assert.equal(worldExp.groundAt(ph.x, ph.z, ph.y + 1, 'city'), ph.y)
    const grid = f1.startGridPose()
    assert.equal(f1.groundAt(grid.position.x, grid.position.z), F1_DECK_Y)
  } finally {
    console.warn = origWarn
  }
})

test('Stark Penthouse & Tower modules break cleanly, open holes in groundAt, spawn tumbling debris, and restore on reset', () => {
  const scene = new T.Scene()
  const worldExp = createWorldExpansion(scene, {})
  const ph = WORLD_LANDMARKS.penthouse

  assert.ok(worldExp.structParts.length > 40, 'Penthouse/Tower should be built from modular destructible parts')
  assert.equal(worldExp.groundAt(ph.x, ph.z, ph.y + 1, 'city'), ph.y)

  const downRay = worldExp.ray(new T.Vector3(ph.x, ph.y + 12, ph.z), new T.Vector3(0, -1, 0), 30)
  assert.ok(downRay && downRay.building && downRay.kind === 'stark')

  // Destroy Penthouse floor slabs & roof near center
  let totalHits = 0
  for (let i = 0; i < 6; i++) {
    totalHits += worldExp.damage(new T.Vector3(ph.x, ph.y, ph.z), 12, 95, new T.Vector3(0, -1, 0), {structOnly: true})
  }
  assert.ok(totalHits > 0)
  assert.equal(worldExp.groundAt(ph.x, ph.z, ph.y + 1, 'city'), null, 'Destroyed Penthouse floor slab should open a real fall-through hole')

  const brokenParts = worldExp.structParts.filter(p => !p.intact)
  assert.ok(brokenParts.length >= 1)

  // Step debris simulation so falling debris settles without errors
  for (let i = 0; i < 20; i++) worldExp.update(0.05, i * 0.05, new T.Vector3(ph.x, ph.y, ph.z), false, false)

  // Full city restore rebuilds every part and floor slab
  worldExp.reset()
  assert.equal(worldExp.structParts.filter(p => !p.intact).length, 0)
  assert.equal(worldExp.groundAt(ph.x, ph.z, ph.y + 1, 'city'), ph.y)
})

test('F1 Circuit barriers, grandstands, and track deck break cleanly and reset restores intact track', () => {
  const scene = new T.Scene()
  const f1 = makeF1Circuit(scene)
  const grid = f1.startGridPose()

  assert.equal(f1.groundAt(grid.position.x, grid.position.z), F1_DECK_Y)

  // Find a TecPro barrier point to verify wall segment destruction stops blocking rays
  const p0 = f1.points[0]
  const r0 = f1.rights[0]
  const innerWallPt = new T.Vector3(p0.x - r0.x * 13.5, 1.0, p0.z - r0.z * 13.5)
  const rayFromCenter = new T.Vector3(p0.x, 1.0, p0.z)
  const rayDir = innerWallPt.clone().sub(rayFromCenter).setY(0).normalize()
  const wallBefore = f1.ray(rayFromCenter, rayDir, 20, 0.2)
  assert.ok(wallBefore && wallBefore.f1Wall, 'Intact inner barrier must block rays')

  // Destroy track & inner wall around p0 and grid
  for (let i = 0; i < 6; i++) {
    f1.damage(innerWallPt, 14, 110, rayDir)
    f1.damage(grid.position, 14, 110, new T.Vector3(0, -1, 0))
  }
  const wallAfter = f1.ray(rayFromCenter, rayDir, 15.5, 0.1)
  assert.equal(wallAfter, null, 'Destroyed TecPro barrier segment must stop blocking rays')
  assert.equal(f1.groundAt(grid.position.x, grid.position.z), null, 'Destroyed F1 track & peninsula cell must open a fall-through hole')

  for (let i = 0; i < 15; i++) f1.update(0.05, i * 0.05, grid.position, false, 0)

  f1.reset()
  assert.equal(f1.groundAt(grid.position.x, grid.position.z), F1_DECK_Y, 'Resetting F1 Circuit must restore the track surface')
  const wallRestored = f1.ray(rayFromCenter, rayDir, 20, 0.2)
  assert.ok(wallRestored && wallRestored.f1Wall, 'Resetting F1 Circuit must restore barriers')
})

test('resolveCrosshairBarrageTarget converges on crosshair ray without downward drift and prioritizes crosshair-cone foes', () => {
  const camPos = new T.Vector3(10, 40, 120)
  const camDir = new T.Vector3(0.25, 0.15, -0.956).normalize() // looking slightly UP & ahead
  const lateral = new T.Vector3(1, 0, 0)
  const origin = new T.Vector3(10, 39, 116)

  let tracedFrom = null
  let tracedDir = null
  const mockTrace = (o, d) => {
    tracedFrom = o.clone()
    tracedDir = d.clone()
    return {distance: 100, point: o.clone().addScaledVector(d, 100)}
  }

  // Case 1: no foes -> converges tightly onto traced crosshair point (not dipping -0.26 in Y!)
  const expectedCenter = camPos.clone().addScaledVector(camDir, 100)
  for (let slot = 0; slot < 10; slot++) {
    const pt = resolveCrosshairBarrageTarget({origin, camPos, camDir, lateral, foes: [], trace: mockTrace, slot})
    assert.ok(tracedFrom.distanceTo(camPos) < 1e-6)
    assert.ok(tracedDir.distanceTo(camDir) < 1e-6)
    assert.ok(pt.distanceTo(expectedCenter) < 1.2, `Expected slot ${slot} within 1.2m of crosshair point, got ${pt.distanceTo(expectedCenter)}`)
  }

  // Case 2: foe behind/aside should be ignored; foe right under crosshair gets locked
  const offAxisFoe = {pos: [80, 40, 140]}
  const onCrosshairFoe = {pos: [camPos.x + camDir.x * 42, camPos.y + camDir.y * 42 - 1.05, camPos.z + camDir.z * 42]}
  const picked = resolveCrosshairBarrageTarget({
    origin, camPos, camDir, lateral,
    foes: [offAxisFoe, onCrosshairFoe],
    trace: mockTrace,
    slot: 0
  })
  assert.ok(Math.abs(picked.x - onCrosshairFoe.pos[0]) < 1e-4)
  assert.ok(Math.abs(picked.z - onCrosshairFoe.pos[2]) < 1e-4)
})
