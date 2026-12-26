import * as T from 'three'

const V=T.Vector3,{sin,cos,PI,hypot,max,min}=Math

// Dynamic Open-World Crime & Heroic Set-Piece Events.
// Spawns live timed emergencies around Manhattan (armored-truck heist, burning tower rescue,
// downed Stark cargo pod, Roxxon tanker spill, rooftop drone ambush) with beacons, timers,
// J.A.R.V.I.S. dispatch callouts, XP rewards, and map blips for the Penthouse crime table.

export const EVENT_CATALOG=[
  {id:'heist',   title:'ARMORED TRUCK HEIST',  color:0xffaa28, duration:95, xp:140, radius:18, pos:[-120,0,165],  brief:'Hostile mercenaries intercepting a Stark Reserve convoy — hover or strike to stop them!'},
  {id:'fire',    title:'HIGH-RISE FIRE RESCUE',color:0xff4428, duration:90, xp:160, radius:18, pos:[145,52,-120], brief:'Upper floors engulfed — fly close or pulse energy to evacuate trapped civilians!'},
  {id:'cargo',   title:'DOWNED STARK CARGO JET',color:0x4ceeff, duration:105,xp:150, radius:20, pos:[-245,0,-210], brief:'Prototype arc-cells scattered along the plaza — secure the crash perimeter!'},
  {id:'spill',   title:'ROXXON TANKER SPILL',  color:0xa8ff3c, duration:100,xp:170, radius:22, pos:[290,2,260],   brief:'Corrosive fuel plume ignited offshore — blast or sweep through to seal the leak!'},
  {id:'ambush',  title:'ROOFTOP DRONE AMBUSH', color:0xff2c6a, duration:85, xp:155, radius:20, pos:[-55,68,85],   brief:'Rogue Hammer drones targeting Manhattan airspace — eliminate the relay beacons!'}
]

export function createDynamicEvents({scene,notify,sound,fx,progression,voice}={}){
  const root=new T.Group()
  root.name='Dynamic Open-World Events'
  scene?.add?.(root)

  const beaconGeo=new T.CylinderGeometry(1.1,2.6,180,14,1,true)
  const ringGeo=new T.TorusGeometry(11,.55,10,36)
  const coreGeo=new T.OctahedronGeometry(2.6,0)
  const droneGeo=new T.BoxGeometry(1.4,.55,1.8)

  const activeEvents=[]
  let nextSpawnTimer=18
  let eventSeq=0

  function makeEventVisual(def,p){
    const g=new T.Group()
    g.position.set(p[0],p[1],p[2])
    const mat=new T.MeshBasicMaterial({color:def.color,transparent:true,opacity:.20,side:T.DoubleSide,depthWrite:false})
    const beam=new T.Mesh(beaconGeo,mat)
    beam.position.y=90
    g.add(beam)

    const ringMat=new T.MeshBasicMaterial({color:def.color,transparent:true,opacity:.85})
    const ring=new T.Mesh(ringGeo,ringMat)
    ring.rotation.x=PI*.5
    ring.position.y=1.2
    g.add(ring)

    const coreMat=new T.MeshStandardMaterial({color:def.color,emissive:def.color,emissiveIntensity:2.2,roughness:.25,metalness:.4})
    const core=new T.Mesh(coreGeo,coreMat)
    core.position.y=6.5
    g.add(core)

    // Small circling hazard props/drones
    const orbs=[]
    for(let i=0;i<3;i++){
      const om=new T.Mesh(droneGeo,coreMat)
      g.add(om)
      orbs.push({mesh:om,phase:i*PI*2/3})
    }

    root.add(g)
    return {group:g,beam,beamMat:mat,ring,core,orbs}
  }

  function spawn(forcedId=null){
    if(activeEvents.length>=2)return activeEvents[0]
    const candidates=EVENT_CATALOG.filter(c=>!activeEvents.some(e=>e.def.id===c.id))
    if(!candidates.length)return null
    const def=(forcedId&&EVENT_CATALOG.find(c=>c.id===forcedId))||candidates[Math.floor(Math.random()*candidates.length)]
    const jitterX=forcedId?0:(Math.random()-.5)*28
    const jitterZ=forcedId?0:(Math.random()-.5)*28
    const pos=new V(def.pos[0]+jitterX,def.pos[1],def.pos[2]+jitterZ)
    const vis=makeEventVisual(def,[pos.x,pos.y,pos.z])
    const ev={
      uid:++eventSeq,
      def,
      pos,
      timeLeft:def.duration,
      progress:0, // 0 -> 100
      hp:100,
      vis
    }
    activeEvents.push(ev)
    sound?.click?.()
    notify?.(`ALERT: ${def.title}   /   ${def.brief}`,3.4)
    voice?.(`${def.title}. Coordinates locked on your HUD.`,true)
    return ev
  }

  function resolveEvent(idx,success){
    const ev=activeEvents[idx]
    if(!ev)return
    root.remove(ev.vis.group)
    activeEvents.splice(idx,1)
    if(success){
      fx?.wave?.(ev.pos.clone().setY(ev.pos.y+3),22)
      fx?.flash?.(ev.pos.clone().setY(ev.pos.y+4),ev.def.color,2.8,.22)
      sound?.prime?.(1)
      progression?.award?.(ev.def.xp,'events')
      if(ev.def.id==='fire'||ev.def.id==='cargo')progression?.award?.(35,'rescues')
      notify?.(`RESOLVED: ${ev.def.title}   /   +${ev.def.xp} XP`,2.4)
      voice?.(`${ev.def.title} contained. Nice work, sir.`,true)
    }else{
      notify?.(`EVENT EXPIRED: ${ev.def.title}`,1.8)
    }
  }

  function damage(point,radius,amount){
    let hits=0
    for(let i=activeEvents.length-1;i>=0;i--){
      const ev=activeEvents[i]
      if(hypot(point.x-ev.pos.x,point.z-ev.pos.z)<=ev.def.radius+radius&&Math.abs(point.y-(ev.pos.y+5))<=18+radius){
        ev.hp-=amount*.55
        ev.progress=min(100,ev.progress+amount*.6)
        fx?.hit?.(ev.pos.clone().setY(ev.pos.y+5),new V(0,1,0),1.4)
        hits++
        if(ev.hp<=0||ev.progress>=100)resolveEvent(i,true)
      }
    }
    return hits
  }

  function update(dt,time,playerPos,activeMap='city',inPatrol=false){
    const allowed=activeMap==='city'&&inPatrol
    root.visible=allowed
    if(!allowed){
      if(activeEvents.length>0)clear()
      return
    }

    nextSpawnTimer-=dt
    if(nextSpawnTimer<=0&&activeEvents.length<1){
      spawn()
      nextSpawnTimer=52+Math.random()*30
    }

    for(let i=activeEvents.length-1;i>=0;i--){
      const ev=activeEvents[i]
      ev.timeLeft-=dt
      ev.vis.ring.rotation.z=time*1.3
      const pulse=1+.14*sin(time*4.5+ev.uid)
      ev.vis.ring.scale.setScalar(pulse)
      ev.vis.core.rotation.y=time*1.8
      ev.vis.core.position.y=6.5+sin(time*2.6+ev.uid)*.9
      ev.vis.beamMat.opacity=.16+.06*sin(time*5.2)
      for(const orb of ev.vis.orbs){
        const a=time*1.9+orb.phase
        orb.mesh.position.set(cos(a)*8,7.2+sin(a*2)*.9,sin(a)*8)
        orb.mesh.rotation.y=-a
      }

      // Close-proximity heroic containment / rescue progress
      if(playerPos){
        const d=hypot(playerPos.x-ev.pos.x,playerPos.z-ev.pos.z)
        const dy=Math.abs(playerPos.y-(ev.pos.y+4))
        if(d<ev.def.radius&&dy<22){
          ev.progress=min(100,ev.progress+dt*36)
          if(ev.progress>=100){resolveEvent(i,true);continue}
        }
      }
      if(ev.timeLeft<=0){resolveEvent(i,false)}
    }
  }

  function clear(){
    while(activeEvents.length){
      const ev=activeEvents.pop()
      root.remove(ev.vis.group)
    }
    nextSpawnTimer=18
  }

  function listBlips(){
    return activeEvents.map(ev=>({
      id:ev.def.id,
      title:ev.def.title,
      x:ev.pos.x,
      y:ev.pos.y,
      z:ev.pos.z,
      color:ev.def.color,
      timeLeft:Math.max(0,Math.ceil(ev.timeLeft)),
      progress:Math.round(ev.progress)
    }))
  }

  function hudSummary(){
    if(!activeEvents.length)return ''
    const ev=activeEvents[0]
    return `${ev.def.title} · ${Math.max(0,Math.ceil(ev.timeLeft))}s · ${Math.round(ev.progress)}%`
  }

  return {
    root,spawn,damage,update,clear,listBlips,hudSummary,
    get activeCount(){return activeEvents.length}
  }
}
