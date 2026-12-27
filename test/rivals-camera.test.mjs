import test from 'node:test'
import assert from 'node:assert/strict'
import {computeRivalsIronManCamera} from '../src/flight-camera.js'

test('Marvel Rivals Iron Man camera frames suit cleanly in left-lower third during hover',()=>{
  const hover=computeRivalsIronManCamera({flying:true,speed:0,boost:0,aim:0})
  assert.ok(hover.lateralOffset>=1.0&&hover.lateralOffset<=1.4,'right-shoulder offset keeps center reticle clear')
  assert.ok(hover.dist>=3.4&&hover.dist<=4.3,'hover camera stays close enough for strong hero presence')
  assert.ok(hover.fov>=58&&hover.fov<=66,'tactical hover FOV stays crisp')
  assert.ok(hover.verticalOffset>=.25,'elevates sightline slightly above shoulder')
})

test('Aim and Unibeam tighten smoothly over the right shoulder with lower FOV',()=>{
  const hover=computeRivalsIronManCamera({flying:true,speed:8,boost:0,aim:0})
  const aimed=computeRivalsIronManCamera({flying:true,speed:8,boost:0,aim:1})
  const beam=computeRivalsIronManCamera({flying:true,speed:8,boost:0,aim:0,unibeam:1})
  assert.ok(aimed.fov<hover.fov-6,'aiming tightens FOV significantly')
  assert.ok(aimed.dist<hover.dist-.5,'aiming pulls camera closer over right shoulder')
  assert.ok(beam.fov<hover.fov-4,'unibeam tightens FOV for focused beam tracking')
  assert.ok(beam.lateralOffset>=1.0,'unibeam keeps suit clear of center beam')
})

test('Hyper-Velocity Boost pulls back, widens FOV, and adds banking roll',()=>{
  const hover=computeRivalsIronManCamera({flying:true,speed:0,boost:0,aim:0})
  const hyper=computeRivalsIronManCamera({flying:true,speed:72,boost:1,aim:0,bank:.8,turn:.6})
  assert.ok(hyper.fov>hover.fov+12,'hyper-velocity boost widens FOV dynamically')
  assert.ok(hyper.dist>hover.dist+1.1,'hyper-velocity boost pulls camera back')
  assert.ok(hyper.lateralOffset<hover.lateralOffset,'hyper-velocity boost centers suit slightly')
  assert.ok(hyper.rollAngle>0.12,'banking turn tilts horizon smoothly')
})

test('Hulkbuster scales camera distance, height, and FOV proportionally',()=>{
  const normal=computeRivalsIronManCamera({flying:true,speed:10,hulkbuster:false})
  const hb=computeRivalsIronManCamera({flying:true,speed:10,hulkbuster:true})
  assert.ok(hb.dist>normal.dist+1.0,'Hulkbuster pulls camera further back')
  assert.ok(hb.fov>normal.fov+5,'Hulkbuster widens FOV')
  assert.ok(hb.baseHeight>normal.baseHeight+.3,'Hulkbuster elevates camera anchor')
})

test('Mark 86 authentic Marvel Rivals camera keeps tight right-shoulder hover framing and crisp Hyper-Velocity pullback',()=>{
  const hover=computeRivalsIronManCamera({flying:true,speed:0,boost:0,aim:0,rivalsEndgame:true})
  const overdrive=computeRivalsIronManCamera({flying:true,speed:0,boost:0,aim:0,overdrive:1,rivalsEndgame:true})
  const hyper=computeRivalsIronManCamera({flying:true,speed:95,boost:1,aim:0,bank:.8,turn:.5,rivalsEndgame:true})
  const unibeam=computeRivalsIronManCamera({flying:true,speed:6,boost:0,unibeam:1,rivalsEndgame:true})
  assert.ok(hover.lateralOffset>=1.1&&hover.lateralOffset<=1.28,'Mark 86 frames hero cleanly in left-lower third')
  assert.ok(hover.dist>=3.3&&hover.dist<=3.7,'Mark 86 hover distance matches Marvel Rivals hero-shooter framing')
  assert.equal(hover.rollAngle,0,'Mark 86 hover maintains rock-steady shooter horizon')
  assert.ok(overdrive.dist>hover.dist+.25,'Armor Overdrive pulls camera slightly wider for floating guns')
  assert.ok(hyper.dist>hover.dist+1.1&&hyper.fov>hover.fov+11,'Hyper-Velocity pulls back and widens FOV')
  assert.ok(unibeam.fov<hover.fov-3&&unibeam.lateralOffset>=1.05,'Unibeam keeps chest beam centered cleanly past right shoulder')
})
