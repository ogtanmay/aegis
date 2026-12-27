import * as T from 'three'

const V=T.Vector3,{sin,cos,PI,max,min,abs}=Math

// Item 75: Drivable Manhattan Stark Supercar (Audi R8-Inspired)
// Parked outside Stark Tower Plaza (x: -22, z: 36). Tony or Armored Iron Man can board with [E],
// drive through Manhattan avenues with headlights & drift physics, and press [Space] or [X]
// to eject through the panoramic sunroof straight into flying Iron Man armor!

function buildStarkSupercarMesh(){
  const g=new T.Group()
  g.name='Stark R8 Supercar'
  const paint=new T.MeshStandardMaterial({color:0xb81a24,metalness:.92,roughness:.16})
  const carbon=new T.MeshStandardMaterial({color:0x161920,metalness:.55,roughness:.38})
  const silver=new T.MeshStandardMaterial({color:0xd8e0ec,metalness:.95,roughness:.14})
  const glass=new T.MeshStandardMaterial({color:0x0c1420,metalness:.94,roughness:.06,transparent:true,opacity:.82})
  const headMat=new T.MeshBasicMaterial({color:0xe8f9ff})
  const tailMat=new T.MeshBasicMaterial({color:0xff2233})
  const tireMat=new T.MeshStandardMaterial({color:0x14161a,roughness:.88})

  // Low sculpted wedge chassis + front splitter + rear diffuser + side carbon blades
  const body=new T.Mesh(new T.BoxGeometry(2.04,.64,4.52),paint)
  body.position.set(0,.58,0);body.castShadow=true
  const hood=new T.Mesh(new T.BoxGeometry(1.88,.22,1.65),paint)
  hood.position.set(0,.88,-1.35);hood.rotation.x=.16
  const cabin=new T.Mesh(new T.BoxGeometry(1.56,.46,1.88),glass)
  cabin.position.set(0,1.06,.12)
  const roof=new T.Mesh(new T.BoxGeometry(1.42,.08,1.24),carbon)
  roof.position.set(0,1.30,.14)
  const splitter=new T.Mesh(new T.BoxGeometry(2.08,.09,.48),carbon)
  splitter.position.set(0,.26,-2.16)
  const rearWing=new T.Mesh(new T.BoxGeometry(1.94,.07,.32),carbon)
  rearWing.position.set(0,1.08,2.08)
  const diffuser=new T.Mesh(new T.BoxGeometry(1.96,.26,.42),carbon)
  diffuser.position.set(0,.34,2.14)
  // Signature R8 carbon side-blades
  for(const s of [-1,1]){
    const blade=new T.Mesh(new T.BoxGeometry(.08,.62,.88),carbon)
    blade.position.set(s*1.03,.76,.55)
    const hl=new T.Mesh(new T.BoxGeometry(.46,.12,.08),headMat)
    hl.position.set(s*.68,.64,-2.27)
    const tl=new T.Mesh(new T.BoxGeometry(.56,.11,.08),tailMat)
    tl.position.set(s*.66,.68,2.27)
    g.add(blade,hl,tl)
  }
  // Headlight volumetric cones (visible at dusk/night)
  const beamMat=new T.MeshBasicMaterial({color:0xddf6ff,transparent:true,opacity:.14,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending})
  const beamGeo=new T.ConeGeometry(2.2,16,12,1,true)
  beamGeo.rotateX(PI*.5)
  const beamL=new T.Mesh(beamGeo,beamMat);beamL.position.set(-.68,.55,-10.2)
  const beamR=new T.Mesh(beamGeo,beamMat);beamR.position.set(.68,.55,-10.2)
  g.add(body,hood,cabin,roof,splitter,rearWing,diffuser,beamL,beamR)

  // 4 alloy wheels + steering pivots
  const wheelGeo=new T.CylinderGeometry(.35,.35,.28,16);wheelGeo.rotateZ(PI*.5)
  const rimGeo=new T.CylinderGeometry(.24,.24,.30,10);rimGeo.rotateZ(PI*.5)
  const wheels=[],frontPivots=[]
  for(const [wx,wz,front] of [[-1.02,-1.38,true],[1.02,-1.38,true],[-1.04,1.34,false],[1.04,1.34,false]]){
    const piv=new T.Group();piv.position.set(wx,.35,wz)
    const spin=new T.Group()
    spin.add(new T.Mesh(wheelGeo,tireMat),new T.Mesh(rimGeo,silver))
    piv.add(spin);g.add(piv)
    wheels.push(spin)
    if(front)frontPivots.push(piv)
  }

  return {group:g,wheels,frontPivots,beamL,beamR,roof}
}

export function createStarkSupercar(scene,{land,fx,sound,notify,voice,onEject}){
  const car=buildStarkSupercarMesh()
  const spawnX=-22,spawnZ=36
  const spawnY=max(0,land?.ground?.(spawnX,spawnZ)??0)+.04
  car.group.position.set(spawnX,spawnY,spawnZ)
  car.group.rotation.y=0
  scene.add(car.group)

  let driving=false
  const pos=new V(spawnX,spawnY,spawnZ)
  let yaw=0,speed=0,steer=0,wheelSpin=0
  let ejectRoofTimer=0

  function enter(){
    if(driving)return false
    driving=true
    sound?.latch?.(0)
    notify?.('STARK R8 SUPERCAR   /   WASD Drive · Shift Turbo · [Space/X] Sunroof Eject into Flight!',2.8)
    voice?.('Stark R8 online. Enjoy Manhattan traffic, sir.',true)
    return true
  }

  function exit(ejectToFlight=false){
    if(!driving)return false
    driving=false
    if(ejectToFlight){
      ejectRoofTimer=1.2
      fx?.wave?.(pos.clone().setY(pos.y+1.6),9)
      fx?.flash?.(pos.clone().setY(pos.y+1.8),0x66f0ff,2.4,.14)
      sound?.prime?.(1)
      notify?.('SUNROOF EJECT   /   Launching straight into Iron Man flight!',2.0)
      onEject?.(pos.clone().setY(pos.y+2.6),yaw,speed)
    }else{
      notify?.('EXITED STARK SUPERCAR',1.4)
    }
    return true
  }

  function isNear(playerPos,dist=6.5){
    return !driving&&playerPos.distanceTo(pos)<=dist
  }

  function update(dt,time,inputOrOpts,cam){
    const isOpts=!!(inputOrOpts&&typeof inputOrOpts==='object'&&('pressed' in inputOrOpts||'isNight' in inputOrOpts||'activeMap' in inputOrOpts))
    const pressed=isOpts?inputOrOpts.pressed:inputOrOpts
    const isNight=isOpts?!!inputOrOpts.isNight:false
    const activeMap=isOpts?(inputOrOpts.activeMap||'city'):'city'
    car.group.visible=activeMap==='city'
    if(!car.group.visible)return null
    car.beamL.visible=isNight||driving
    car.beamR.visible=isNight||driving

    if(ejectRoofTimer>0){
      ejectRoofTimer=max(0,ejectRoofTimer-dt)
      car.roof.position.y=1.30+Math.sin((1-ejectRoofTimer/1.2)*PI)*.55
    }else{
      car.roof.position.y=1.30
    }

    if(!driving)return null

    let throttle=0,steerIn=0,turbo=false,ejectReq=false
    if(typeof pressed==='function'){
      throttle=(+!!pressed('KeyW','ArrowUp'))-(+!!pressed('KeyS','ArrowDown'))
      steerIn=(+!!pressed('KeyD','ArrowRight'))-(+!!pressed('KeyA','ArrowLeft'))
      turbo=!!pressed('ShiftLeft','ShiftRight')
    }else if(pressed&&typeof pressed==='object'){
      throttle=(pressed.throttle||0)-(pressed.brake||0)
      steerIn=pressed.steer||0
      turbo=!!pressed.boost
      ejectReq=!!pressed.eject
    }
    if(ejectReq){
      const ejectPos=exit(true)||pos.clone().add(new V(0,3.2,0))
      return {ejected:true,ejectPos,ejectYaw:yaw,x:pos.x,y:pos.y,z:pos.z,pos:pos.clone(),yaw,speed,kmh:Math.round(abs(speed)*3.6)}
    }

    const maxSpd=turbo?64:44
    const accel=turbo?36:24

    if(throttle>0)speed=min(maxSpd,speed+accel*dt)
    else if(throttle<0)speed=max(-16,speed-(speed>2?46:18)*dt)
    else speed*=Math.exp(-dt*2.4)

    steer+=(steerIn-steer)*(1-Math.exp(-dt*10))
    if(abs(speed)>.4){
      const turnRate=(2.4-min(1.1,abs(speed)/65))*Math.sign(speed)
      yaw-=steer*turnRate*dt
    }
    const fwdX=-sin(yaw),fwdZ=-cos(yaw)
    pos.x+=fwdX*speed*dt
    pos.z+=fwdZ*speed*dt
    pos.x=max(-760,min(760,pos.x))
    pos.z=max(-760,min(760,pos.z))
    pos.y=max(0,land?.ground?.(pos.x,pos.z)??0)+.04

    car.group.position.copy(pos)
    car.group.rotation.y=yaw
    wheelSpin+=(speed/.35)*dt
    for(const w of car.wheels)w.rotation.x=-wheelSpin
    for(const p of car.frontPivots)p.rotation.y=-steer*.44

    // Chase camera if provided
    if(arguments[3]&&arguments[3].position){
      const cam=arguments[3]
      const targetCam=new V(pos.x-fwdX*8.2,pos.y+3.0,pos.z-fwdZ*8.2)
      cam.position.lerp(targetCam,1-Math.exp(-dt*7.5))
      cam.lookAt(pos.x+fwdX*6,pos.y+1.2,pos.z+fwdZ*6)
    }

    return {x:pos.x,y:pos.y,z:pos.z,pos:pos.clone(),yaw,speed,kmh:Math.round(abs(speed)*3.6)}
  }

  function reset(){
    driving=false;speed=0;steer=0
    pos.set(spawnX,spawnY,spawnZ);yaw=0
    car.group.position.copy(pos);car.group.rotation.y=0
  }

  return {
    enter,enterCar:enter,exit,exitCar:exit,isNear,nearCar:isNear,update,reset,
    get driving(){return driving},
    get pos(){return pos},
    get yaw(){return yaw},
    get speed(){return speed}
  }
}
