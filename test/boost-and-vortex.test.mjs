import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {Scene,Vector3} from 'three'
import {BOOST_LOCKOUT_SECONDS,stepBoostEnergy} from '../src/flight-feel.js'
import {createAtmosphereAndUnibeam} from '../src/atmosphere.js'
import {createAdvancedCombatFlight} from '../src/combat-advanced.js'
import {createHero} from '../src/hero.js'
import {suits} from '../src/suits.js'

test('Stark supercar is completely removed from source and runtime wiring',()=>{
  assert.equal(existsSync(new URL('../src/supercar.js',import.meta.url)),false,'src/supercar.js must be deleted')
  const mainSrc=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  assert.equal(/supercar/i.test(mainSrc),false,'main.js must contain zero references to Stark supercar')
})

test('Boosted flight keeps only subtle light wind vapor cone without reddish vortex plasma',()=>{
  const scene=new Scene()
  const hero=createHero(scene)
  const atmo=createAtmosphereAndUnibeam(scene,{hero,trace:()=>null,damageArea:()=>{}})

  // Dive & boost at high speed (>95m altitude, steep downward speed)
  for(let i=0;i<10;i++){
    atmo.update({
      dt:.05,time:i*.05,kit:suits[0],suit:0,
      pos:new Vector3(0,180,0),vel:new Vector3(0,-55,-75),flying:true,heading:new Vector3(0,-.5,-.86).normalize(),
      holdingKey1:false,power:1,drainPower:()=>true,cutFlight(){}
    })
  }
  const aeroFx=scene.getObjectByName('Mach Cone & Re-Entry Plasma')
  assert(aeroFx,'Mach shimmer group should exist')
  assert.equal(aeroFx.children.length,1,'aeroFx should only hold the light wind Mach vapor cone')
  assert.equal(aeroFx.children[0].material.name,'Prandtl-Glauert Mach vapor')
  assert.equal(aeroFx.getObjectByName('Re-entry bow plasma'),undefined,'reddish re-entry plasma cone must be removed')

  const adv=createAdvancedCombatFlight(scene,{hero,camera:new Scene(),blocks:{},bosses:{}})
  adv.update({dt:.05,time:.5,pos:new Vector3(0,220,0),vel:new Vector3(0,-75,-60),yaw:0,pitch:-.8,flying:true,landed:false,boosting:true})
  assert.equal(adv.state.reentryPlasma,0,'re-entry plasma state must remain 0')
  let orangeCones=0
  adv.root.traverse(o=>{
    if(o.isMesh&&o.material?.color?.getHex?.()===0xff6a1f&&o.geometry?.type==='ConeGeometry')orangeCones++
  })
  assert.equal(orangeCones,0,'advanced combat root must not contain the orange-red plasma cone')
})

test('Depleted boost energy enforces a full 3-second cooldown lockout before renewing boost',()=>{
  assert.equal(BOOST_LOCKOUT_SECONDS,3.0)

  // Boost from just above cutoff until energy runs out
  let state=stepBoostEnergy({
    power:.02,boostCooldown:0,lockedOut:false,fast:true,flying:true,dt:.1,chargeRate:.165
  })
  assert.equal(state.burning,true)
  assert.equal(state.lockedOut,true,'exhausting boost energy should trigger lockout')
  assert.equal(state.justLockedOut,true)
  assert.equal(state.boostCooldown,3.0)

  // Releasing and re-pressing Shift during the 3s window must stay locked while energy renews
  for(let i=0;i<5;i++){
    state=stepBoostEnergy({
      power:state.power,boostCooldown:state.boostCooldown,lockedOut:state.lockedOut,
      fast:i%2===0,flying:true,dt:.5
    })
    assert.equal(state.lockedOut,true,`boost must stay locked out at ${(i+1)*0.5}s`)
    assert.equal(state.burning,false,'burning must remain false during 3s boost lockout')
  }
  assert(state.power>.65,'boost energy should renew itself over the 3-second cooldown')

  // Finishing the remaining 0.5s unlocks boost with renewed energy
  state=stepBoostEnergy({
    power:state.power,boostCooldown:state.boostCooldown,lockedOut:state.lockedOut,
    fast:true,flying:true,dt:.55
  })
  assert.equal(state.lockedOut,false,'boost should unlock after 3.0s cooldown completes')
  assert.equal(state.burning,true,'boosting should resume cleanly once unlocked')
})
