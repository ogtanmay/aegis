import test from 'node:test'
import assert from 'node:assert/strict'

import {suits,finishes} from '../src/suits.js'
import {
  evaluateParryWindow,computeCraterScaling,computeWindTunnelBonus,
  computeHydroSkim,computeStratospherePhysics,isBossFinisherReady
} from '../src/combat-advanced.js'
import {computeForgeModifiers,FORGE_MODULES,DEFAULT_LOADOUT_SLOTS} from '../src/suit-forge.js'
import {MASTERY_TIERS,recordSuitUsagePure,computeSuitMasteryBonuses} from '../src/progression.js'
import {BOSS_WEAKPOINTS} from '../src/bosses.js'
import {computeThreatLevel} from '../src/heavy-units.js'
import {F1_LIVERIES,MANHATTAN_GP_WAYPOINTS,qualifyingGridPosition,createF1RaceState} from '../src/f1-logic.js'
import {createF1CarState,computeSlipstreamDrafting,triggerPitStop,stepF1CarPhysics} from '../src/f1-car-physics.js'
import {computeDummyDps} from '../src/workshop-npcs.js'
import {computeBenchmarkStats} from '../src/settings32.js'

test('Section I & II: Combat and Flight Physics pure math',()=>{
  assert.equal(evaluateParryWindow(0.18).parried,true)
  assert.equal(evaluateParryWindow(0.18).powerRestore,0.10)
  assert.equal(evaluateParryWindow(0.35).parried,false)
  const small=computeCraterScaling(18),huge=computeCraterScaling(72)
  assert.ok(huge.radius>small.radius&&huge.carTossForce>small.carTossForce)
  assert.equal(computeWindTunnelBonus({leftDist:8,rightDist:9,speed:38,altitude:45}).rechargeBonus,0.15)
  assert.equal(computeWindTunnelBonus({leftDist:40,rightDist:40,speed:38,altitude:45}).rechargeBonus,0)
  assert.equal(computeHydroSkim({isWater:true,heightAboveWater:1.2,speed:52}).active,true)
  assert.equal(computeHydroSkim({isWater:true,heightAboveWater:6.0,speed:52}).active,false)
  const strat=computeStratospherePhysics(465,false)
  assert.ok(strat.zeroG&&strat.gravityScale<0.5&&strat.spinRate>0)
  assert.equal(isBossFinisherReady({hp:100,maxHp:1000}),true)
  assert.equal(isBossFinisherReady({hp:250,maxHp:1000}),false)
})

test('Section III & IV: 37-Suit Roster parity (8 suits removed, Mark 86 present), Suit Forge, and Mastery Ranks',()=>{
  assert.equal(suits.length,37)
  assert.equal(finishes.length,37)
  const titles=suits.map(s=>s.title)
  for(const removed of ['War Machine','Hulkbuster','Mark 38 Igor','Mark 17 Heartbreaker','Mark 25 Striker','Mark 37 Hammerhead','Model 70','Mark 85 Rivals','Mark 42','Mark 40 Shotgun']){
    assert.ok(!titles.includes(removed),`${removed} must be removed from roster`)
  }
  for(const expected of ['Model 51','Mark 85','Mark 86']){
    assert.ok(titles.some(t=>t.includes(expected)),`Missing suit ${expected}`)
  }
  assert.equal(DEFAULT_LOADOUT_SLOTS.length,5)
  assert.ok(FORGE_MODULES.some(n=>n.slot==='overclock'))
  const stats=computeForgeModifiers(['O1','B2','C2','A1','C1',null,null,null,null])
  assert.ok(stats.damageMult>1.15)
  assert.ok(stats.grappleMult>1.0)
  assert.ok(stats.multiLockCap>=5)
  assert.equal(MASTERY_TIERS.length,3)
  const mState={}
  const rec=recordSuitUsagePure(mState,'Mark 86',{xpBonus:400,distance:950})
  const bonuses=computeSuitMasteryBonuses(mState,'Mark 86')
  assert.ok(rec.tier>=2&&bonuses.damageMult>1.0)
})

test('Section V: Boss Weakpoints and Threat Levels',()=>{
  assert.ok(Object.keys(BOSS_WEAKPOINTS).length>=7)
  assert.equal(computeThreatLevel(0).level,1)
  assert.equal(computeThreatLevel(220).level,5)
})

test('Section VIII: Grand Prix Physics, Slipstream & Pit Stop',()=>{
  assert.equal(F1_LIVERIES.length,4)
  assert.ok(MANHATTAN_GP_WAYPOINTS.length>=8)
  assert.equal(qualifyingGridPosition(46.2),1)
  const race=createF1RaceState({checkpointCount:12})
  race.startQualifying()
  assert.equal(race.phase,'qualifying')
  const draft=computeSlipstreamDrafting(0,0,0,-1,[{x:0,z:-12}])
  assert.equal(draft.drafting,true)
  assert.ok(draft.speedBonusMs>0)
  const car=createF1CarState({x:0,z:0,yaw:0})
  car.tireWear=0.8;car.ers=0.2
  triggerPitStop(car,'soft')
  assert.equal(car.pitTimer,2.5)
  for(let i=0;i<30;i++)stepF1CarPhysics(car,{throttle:0,brake:0,steer:0},0.1)
  assert.equal(car.pitTimer,0)
  assert.equal(car.tireWear,0)
  assert.equal(car.ers,1)
})

test('Section IX & X: Live-Fire DPS & 1%-Low FPS Benchmark',()=>{
  const dps=computeDummyDps([{t:10.0,dmg:60},{t:11.0,dmg:90},{t:12.0,dmg:150}],12.5,3.0)
  assert.equal(dps,100)
  const bench=computeBenchmarkStats([...Array(99).fill(16.6),33.3])
  assert.ok(bench.avgFps>=58&&bench.onePercentLowFps<=32)
})
