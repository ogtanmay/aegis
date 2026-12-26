import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Scene,Vector3} from 'three'
import {createHero} from '../src/hero.js'
import {finishes,suits} from '../src/suits.js'
import {suitWeaponStyle} from '../src/nano-weapons.js'
import {RIVALS_BLOCKED_KEYS,createRivalsSystem} from '../src/rivals.js'
import {visorPersona} from '../src/jarvis-visor.js'

test('38-suit roster includes Mark 42 Iron Man 3 armor with unique palette, flight, and J.A.R.V.I.S. visor',()=>{
  assert.equal(suits.length,38)
  assert.equal(finishes.length,38)
  const titles=new Set(suits.map(s=>s.title))
  const colors=new Set(suits.map(s=>s.color))
  const jets=new Set(suits.map(s=>s.jet.join(',')))
  assert.equal(titles.size,38,'every suit must have a unique title')
  assert.equal(colors.size,38,'every suit must have a unique visor/accent color')
  assert.equal(jets.size,38,'every suit must have a unique jet profile')

  const mk42=suits[37]
  assert.equal(mk42.title,'Mark 42')
  assert.match(mk42.spec,/Iron Man 3/i)
  assert.equal(mk42.nano,true)
  assert.equal(mk42.prehensile,true)
  assert.equal(mk42.veronica,true)
  // Champagne-gold primary armor shell + crimson trim
  assert.equal(finishes[37][2],0xdcb564)
  assert.equal(finishes[37][4],0xab1c26)
  assert.match(visorPersona(mk42),/^J\.A\.R\.V\.I\.S\./)
  assert.equal(suitWeaponStyle(37),'modular42')
  assert.equal(suitWeaponStyle(36),'chronovium')
  assert.equal(suitWeaponStyle(34),'stealth')
  assert.equal(suitWeaponStyle(32),'heavy')
})

test('every suit (0..37) has a suit-matched deployable forearm Nano Shield that hides at rest and deploys on shieldLife > 0',()=>{
  const hero=createHero(new Scene())
  for(let i=0;i<suits.length;i++){
    hero.setSuit(i)
    hero.update(1/60,{time:1,suit:i,action:'idle',shieldLife:0})
    let shield=null
    hero.root.traverse(obj=>{
      if(obj.name&&obj.name.endsWith('nanoshield'))shield=obj
    })
    assert(shield,`suit ${i} (${suits[i].title}) is missing a forearm nanoshield`)
    assert.equal(shield.visible,false,`suit ${i} (${suits[i].title}) nanoshield must stay hidden when shieldLife === 0`)

    hero.update(1/60,{time:1.2,suit:i,action:'idle',shieldLife:2.4})
    assert.equal(shield.visible,true,`suit ${i} (${suits[i].title}) nanoshield must deploy when shieldLife > 0`)
    assert(shield.children.some(c=>c.isLineSegments),`suit ${i} (${suits[i].title}) nanoshield must include a glowing LineSegments rim`)

    const meshColors=[]
    shield.traverse(c=>{
      if(c.isMesh&&c.material?.color)meshColors.push(c.material.color.getHex())
    })
    assert(meshColors.length>=4,`suit ${i} (${suits[i].title}) nanoshield should be a sculpted multi-part assembly`)
    const shellHex=finishes[i][2],edgeHex=finishes[i][3],accentHex=finishes[i][4],glowHex=finishes[i][7]
    assert(
      meshColors.includes(shellHex)||meshColors.includes(edgeHex)||meshColors.includes(accentHex)||meshColors.includes(glowHex),
      `suit ${i} (${suits[i].title}) nanoshield colors should match finishes[${i}]`
    )
  }
})

test('nanotech weapons are multi-part sculpted models matched to each suit palette (Mark 50, Bleeding Edge, Mark 85, Mark 42)',()=>{
  const hero=createHero(new Scene())
  for(const [id,label] of [[27,'Mark 50'],[28,'Bleeding Edge'],[30,'Mark 85'],[37,'Mark 42']]){
    hero.setSuit(id)
    hero.update(1/60,{time:2,suit:id,action:'nanoblade',phase:.4,fly:1,boost:1,nanoGun:1,nanoRockets:1,crabCannon:1,displacer:1,shieldLife:2})

    const forearm=hero.root.getObjectByName(`${label} nanotech forearm`)
    assert(forearm,`missing ${label} nanotech forearm`)
    assert(forearm.children.some(c=>c.geometry?.type==='ExtrudeGeometry'),`${label} nanoblade must use sculpted ExtrudeGeometry`)

    const hammer=hero.root.getObjectByName(`${label} nanohammer`)
    assert(hammer&&hammer.children.length>=6,`${label} nanohammer should be a multi-part kinetic ram`)

    const rotary=hero.root.getObjectByName(`${label} retractable rotary gun`)
    assert(rotary&&rotary.visible,`${label} retractable rotary gun should deploy`)
    const barrelGroup=rotary.getObjectByName('Rotating six barrel assembly')
    assert(barrelGroup&&barrelGroup.children.length>=8,`${label} rotary gun should include 6 barrels and clamp rings`)

    const rocketPod=hero.root.getObjectByName(`${label} retractable rocket rack`)
    assert(rocketPod&&rocketPod.visible&&rocketPod.children.length>=12,`${label} rocket rack should have 6 tubes with warheads`)

    const crab=hero.root.getObjectByName(`${label} crab cannon`)
    assert(crab&&crab.visible&&crab.children.length>=4,`${label} crab cannon should deploy 4 articulated emitter arms`)

    const displacer=hero.root.getObjectByName(`${label} energy displacer`)
    assert(displacer&&displacer.visible&&displacer.children.length>=8,`${label} energy displacer should be a multi-rail sculpted cannon`)

    // Confirm weapon primary armor plating inherits finishes[id][2]
    let matchedShell=false
    rotary.traverse(c=>{
      if(c.isMesh&&c.material?.color?.getHex()===finishes[id][2])matchedShell=true
    })
    assert.equal(matchedShell,true,`${label} rotary gun housing should match suit finishes[${id}][2]`)
  }

  // Mark 42 specific dorsal prehensile flight flaps & arc collar
  hero.setSuit(37)
  hero.update(1/60,{time:3,suit:37,action:'idle',fly:1,boost:1})
  assert(hero.root.getObjectByName('Mark 42 chest reactor'),'Mark 42 chest reactor missing')
  assert(hero.root.getObjectByName('Mark 42 dorsal flap 1'),'Mark 42 dorsal flap 1 missing')
  assert(hero.root.getObjectByName('Mark 42 dorsal flap -1'),'Mark 42 dorsal flap -1 missing')
})

test('Marvel Rivals allows melee (J), blocking (K), and Nano Shield (9) while keeping main.js & HUD wired',async()=>{
  const rivals=createRivalsSystem({
    scene:new Scene(),
    hero:createHero(new Scene()),
    trace:()=>null,
    missiles:{launch(){}},
    damageArea(){},
    getHostiles:()=>[]
  })
  assert.equal(RIVALS_BLOCKED_KEYS.has('KeyJ'),false)
  assert.equal(RIVALS_BLOCKED_KEYS.has('KeyK'),false)
  assert.equal(RIVALS_BLOCKED_KEYS.has('Digit9'),false)
  assert.equal(rivals.allowsKey('KeyJ'),true)
  assert.equal(rivals.allowsKey('KeyK'),true)
  assert.equal(rivals.allowsKey('Digit9'),true)
  assert.equal(rivals.allowsKey('KeyY'),true)
  assert.equal(rivals.allowsKey('KeyT'),true)
  assert.equal(rivals.allowsKey('Digit7'),false)

  const mainSrc=await readFile(new URL('../src/main.js',import.meta.url),'utf8')
  assert.match(mainSrc,/if\(kit\?\.rivals\)[\s\S]*?if\(k==='Digit9'\)[\s\S]*?gear\.shield\(\)/,'Marvel Rivals branch must wire Digit9 to gear.shield()')
  assert.match(mainSrc,/if\(kit\?\.rivals\)[\s\S]*?\['KeyJ','KeyK','KeyL','KeyT','KeyB','KeyY','Tab'\]\.includes\(k\)/,'Marvel Rivals branch must route KeyJ, KeyK, KeyT, and KeyY into actions.input')
  assert.match(mainSrc,/shieldOn=true/,'Nano Shield HUD slot should be visible across all suits')
})
