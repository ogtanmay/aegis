import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {
  MAX_FLIGHT_SPEED,
  THRUSTER_MAX_FLIGHT_SPEED,
  classifyFlightState,
  computeAeroFlapAngles,
  computeAirbrakeRate,
  detectCorkscrewCombo,
  getEffectiveMaxFlightSpeed,
  stepAutoAirbrake,
  stepFlightVelocity
} from '../src/flight-feel.js'
import {POWER_MODES} from '../src/power-routing.js'
import {shouldUseMissilePaintOnF} from '../src/skill-bindings.js'
import {flightMoves} from '../src/stunts.js'

function simulateAutoAirbrakeStop(startSpeed,maxSteps=600){
  const vel=new Vector3(0,0,-startSpeed)
  const zero=new Vector3()
  let ab=stepAutoAirbrake({wasSpeeding:false,autoAirbraking:false,flying:true,diving:false,speed:startSpeed,burning:true,anyInput:true})
  ab=stepAutoAirbrake({...ab,flying:true,diving:false,speed:vel.length(),burning:false,anyInput:false})
  let speedAtHalfSec=0
  let reachedZero=false
  let stepsToZero=0
  for(let i=1;i<=maxSteps;i++){
    stepFlightVelocity(vel,zero,{dt:1/60,airbraking:ab.autoAirbraking,autoAirbraking:ab.autoAirbraking})
    if(i===30)speedAtHalfSec=vel.length()
    ab=stepAutoAirbrake({...ab,flying:true,diving:false,speed:vel.length(),burning:false,anyInput:false})
    if(ab.reachedZero){
      vel.setScalar(0)
      reachedZero=true
      stepsToZero=i
      break
    }
  }
  return {vel,ab,speedAtHalfSec,reachedZero,stepsToZero}
}

test('Auto Airbrake Stop scales deceleration time with initial speed, slows down gradually, and settles to 0',()=>{
  // Hovering slowly below threshold does not trigger auto-airbrake on release
  let ab=stepAutoAirbrake({wasSpeeding:false,autoAirbraking:false,flying:true,diving:false,speed:10,burning:false,anyInput:true})
  ab=stepAutoAirbrake({...ab,flying:true,diving:false,speed:10,burning:false,anyInput:false})
  assert.equal(ab.autoAirbraking,false,'slow hover should not trigger auto-airbrake')

  // Airbrake decay rate decreases smoothly at higher speeds so faster flight takes longer to bleed down
  assert(computeAirbrakeRate(138,true)<computeAirbrakeRate(95,true),'500 km/h airbrake rate must be gentler than 342 km/h')
  assert(computeAirbrakeRate(95,true)<computeAirbrakeRate(35,true),'342 km/h airbrake rate must be gentler than 126 km/h')

  // Speeding at Mach boost (95 m/s) then releasing all inputs triggers auto-airbrake
  ab=stepAutoAirbrake({wasSpeeding:false,autoAirbraking:false,flying:true,diving:false,speed:95,burning:true,anyInput:true})
  assert.equal(ab.wasSpeeding,true)
  assert.equal(ab.autoAirbraking,false)

  const vel=new Vector3(0,0,-95)
  ab=stepAutoAirbrake({...ab,flying:true,diving:false,speed:vel.length(),burning:false,anyInput:false})
  assert.equal(ab.autoAirbraking,true,'releasing controls after speeding must trigger auto-airbrake')

  // Flaps flare and stance classifies as airbrake even as speed passes below 14 m/s toward 0
  const flaps=computeAeroFlapAngles({speed:vel.length(),airbraking:true})
  assert.equal(flaps.flare,1,'dorsal aero-flaps must flare to 1 during airbrake stop')
  assert.equal(classifyFlightState({flying:true,speed:8,airbraking:true,autoAirbraking:true}),'airbrake')

  const midSim=simulateAutoAirbrakeStop(45)
  const highSim=simulateAutoAirbrakeStop(95)
  const maxSim=simulateAutoAirbrakeStop(THRUSTER_MAX_FLIGHT_SPEED)

  assert(highSim.speedAtHalfSec>58,'flaps must decelerate gradually rather than snapping speed to 0 in 0.5s (got '+highSim.speedAtHalfSec.toFixed(1)+')')
  assert.equal(midSim.reachedZero,true)
  assert.equal(highSim.reachedZero,true,'auto-airbrake should reach 0 cleanly')
  assert.equal(maxSim.reachedZero,true)
  assert(highSim.stepsToZero>=260&&highSim.stepsToZero<=440,`auto-airbrake from 95 m/s should take ~4.3-7.3s (took ${(highSim.stepsToZero/60).toFixed(2)}s)`)
  assert(maxSim.stepsToZero>highSim.stepsToZero,'500 km/h stop must take longer than 342 km/h stop')
  assert(highSim.stepsToZero>midSim.stepsToZero,'342 km/h stop must take longer than 162 km/h stop')
  assert.equal(highSim.vel.length(),0,'speed must settle at exact 0 when airbrake completes')
  assert.equal(highSim.ab.autoAirbraking,false,'auto-airbrake clears once speed hits 0')

  // Pressing a new input mid-airbrake immediately cancels auto-airbrake
  let mid=stepAutoAirbrake({wasSpeeding:true,autoAirbraking:false,flying:true,diving:false,speed:60,anyInput:false})
  assert.equal(mid.autoAirbraking,true)
  mid=stepAutoAirbrake({...mid,flying:true,diving:false,speed:45,anyInput:true})
  assert.equal(mid.autoAirbraking,false,'resuming input must cancel auto-airbrake immediately')
})

test('Global top flight speed is 400 km/h by default and 500 km/h in Arc Power Thrusters mode',()=>{
  assert.equal(Math.round(MAX_FLIGHT_SPEED*3.6),400,'default global top flight speed must be 400 km/h')
  assert.equal(Math.round(THRUSTER_MAX_FLIGHT_SPEED*3.6),500,'Thrusters global top flight speed must be 500 km/h')
  assert.equal(getEffectiveMaxFlightSpeed('balanced'),MAX_FLIGHT_SPEED)
  assert.equal(getEffectiveMaxFlightSpeed('weapons'),MAX_FLIGHT_SPEED)
  assert.equal(getEffectiveMaxFlightSpeed('shields'),MAX_FLIGHT_SPEED)
  assert.equal(getEffectiveMaxFlightSpeed('thrusters'),THRUSTER_MAX_FLIGHT_SPEED)

  // Step flight velocity respects 400 km/h default cap
  const defVel=new Vector3(0,0,-100)
  const defHeading=new Vector3(0,0,-1)
  const defDest=defHeading.clone().multiplyScalar(140)
  for(let i=0;i<180;i++){
    stepFlightVelocity(defVel,defDest,{dt:1/60,burning:true,throttle:5.5,boostCap:150,heading:defHeading,maxSpeed:getEffectiveMaxFlightSpeed('balanced')})
  }
  assert(Math.round(defVel.length()*3.6)<=400,'Balanced mode must never exceed 400 km/h')

  // Step flight velocity reaches 500 km/h in Arc Power Thrusters mode
  const thrVel=new Vector3(0,0,-100)
  const thrDest=defHeading.clone().multiplyScalar(108*POWER_MODES.thrusters.flightMult)
  for(let i=0;i<240;i++){
    stepFlightVelocity(thrVel,thrDest,{dt:1/60,burning:true,throttle:5.5,boostCap:108*POWER_MODES.thrusters.flightMult,powerMult:POWER_MODES.thrusters.flightMult,heading:defHeading,maxSpeed:getEffectiveMaxFlightSpeed('thrusters')})
  }
  assert.equal(Math.round(thrVel.length()*3.6),500,'Arc Power Thrusters mode should reach the 500 km/h global top flight speed')
})

test('Skill Wheel F-key only paints/fires missiles when Shoulder Salvo is chosen, never when another skill is chosen',()=>{
  for(const nonMissile of ['unibeam','fire','sweep','shield','tether','shock','signature','fracture','rotary','rockets','blades','hammer','drones','turret','crab','displacer','camo','rv_unibeam','rv_blade','rv_shield','rv_overdrive','rv_ult','hb_clap','hb_slam']){
    assert.equal(
      shouldUseMissilePaintOnF({quadControls:true,activeSkillId:nonMissile,skillWheelOpen:false}),
      false,
      `${nonMissile} selected in Skill Wheel must NOT hijack F to paint/fire missiles`
    )
  }
  assert.equal(shouldUseMissilePaintOnF({quadControls:true,activeSkillId:'salvo',skillWheelOpen:false}),true,'Shoulder Salvo should allow F hold-to-paint missiles when quadControls is enabled')
  assert.equal(shouldUseMissilePaintOnF({quadControls:true,activeSkillId:'salvo',skillWheelOpen:true}),false,'Open skill wheel must not enter missile paint')
  assert.equal(shouldUseMissilePaintOnF({quadControls:false,activeSkillId:'salvo',skillWheelOpen:false}),false)

  const mainSrc=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  assert.match(mainSrc,/shouldUseMissilePaintOnF\(/)
  assert.match(mainSrc,/const canFirePainted=shouldUseMissilePaintOnF\(/)
})

test('A+D and D+A key combinations trigger Corkscrew in both cruise and boosted flight up to 500 km/h',()=>{
  const tapA=detectCorkscrewCombo({key:'KeyA',pressedA:true,pressedD:false,lastTapKey:'',lastTapTime:-1e6,now:100})
  assert.equal(tapA.trigger,false)
  const chordAD=detectCorkscrewCombo({key:'KeyD',pressedA:true,pressedD:true,lastTapKey:tapA.lastTapKey,lastTapTime:tapA.lastTapTime,now:450})
  assert.equal(chordAD.trigger,true)
  assert.equal(chordAD.side,1)

  const tapD=detectCorkscrewCombo({key:'KeyD',pressedA:false,pressedD:true,lastTapKey:'',lastTapTime:-1e6,now:100})
  const chordDA=detectCorkscrewCombo({key:'KeyA',pressedA:true,pressedD:true,lastTapKey:tapD.lastTapKey,lastTapTime:tapD.lastTapTime,now:500})
  assert.equal(chordDA.trigger,true)
  assert.equal(chordDA.side,-1)

  const seq1=detectCorkscrewCombo({key:'KeyA',pressedA:true,pressedD:false,lastTapKey:'',lastTapTime:-1e6,now:1000})
  const seq2=detectCorkscrewCombo({key:'KeyD',pressedA:false,pressedD:true,lastTapKey:seq1.lastTapKey,lastTapTime:seq1.lastTapTime,now:1180})
  assert.equal(seq2.trigger,true)
  assert.equal(seq2.side,1)

  const seq3=detectCorkscrewCombo({key:'KeyD',pressedA:false,pressedD:true,lastTapKey:'',lastTapTime:-1e6,now:2000})
  const seq4=detectCorkscrewCombo({key:'KeyA',pressedA:true,pressedD:false,lastTapKey:seq3.lastTapKey,lastTapTime:seq3.lastTapTime,now:2180})
  assert.equal(seq4.trigger,true)
  assert.equal(seq4.side,-1)

  const aa1=detectCorkscrewCombo({key:'KeyA',pressedA:true,pressedD:false,lastTapKey:'',lastTapTime:-1e6,now:3000})
  const aa2=detectCorkscrewCombo({key:'KeyA',pressedA:true,pressedD:false,lastTapKey:aa1.lastTapKey,lastTapTime:aa1.lastTapTime,now:3150})
  assert.equal(aa2.trigger,false)
  const rep=detectCorkscrewCombo({key:'KeyD',repeat:true,pressedA:true,pressedD:true,lastTapKey:'KeyA',lastTapTime:3150,now:3200})
  assert.equal(rep.trigger,false)

  const tricked=[]
  const acro=flightMoves({trick:(kind,side)=>tricked.push({kind,side})})
  const boostVel=new Vector3(0,0,-138)
  assert.equal(acro.begin('Corkscrew',1,boostVel,0,80),true)
  assert.equal(acro.name,'Corkscrew')
  assert.deepEqual(tricked[0],{kind:'roll',side:1})

  acro.move(1/60,boostVel,new Vector3(0,0,-138))
  assert(Math.hypot(boostVel.x,boostVel.z)>=130,'boosted Corkscrew in Thrusters mode must preserve up to 500 km/h forward velocity')
  assert(Math.abs(acro.cork)>0,'Corkscrew must drive non-zero cork roll angle')

  for(let i=0;i<70;i++){
    acro.move(1/60,boostVel,new Vector3(0,0,-138))
    acro.update(1/60,true)
  }
  assert.equal(acro.name,'','Corkscrew should complete cleanly after ~1s')
})

test('main.js wires stepAutoAirbrake, getEffectiveMaxFlightSpeed, and detectCorkscrewCombo cleanly',()=>{
  const mainSrc=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  assert.match(mainSrc,/stepAutoAirbrake\(/)
  assert.match(mainSrc,/detectCorkscrewCombo\(/)
  assert.match(mainSrc,/getEffectiveMaxFlightSpeed\(/)
  assert.match(mainSrc,/handleAirStuntKey\(k,e\)/)
})

