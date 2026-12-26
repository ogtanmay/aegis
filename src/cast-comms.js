import * as T from 'three'

const V=T.Vector3,{sin,cos,PI,atan2}=Math

// Iconic Cast Radio Comms (Pepper Potts, Rhodey / War Machine, J.A.R.V.I.S., Ultron)
// + Autonomous War Machine (Rhodey) Aerial AI Wingman (Ctrl + W)

export const CAST_LINES={
  balcony_launch:{speaker:'J.A.R.V.I.S.',text:'Balcony drop confirmed, sir. Deploying armor mid-flight.'},
  war_machine_in:{speaker:'RHODEY',text:'War Machine on your six, Tony! Light ’em up!'},
  war_machine_out:{speaker:'RHODEY',text:'RTB to Stark Tower. Call me if you need heavy ordnance.'},
  war_machine_barrage:{speaker:'RHODEY',text:'Boom — you looking for this? Shoulder cannon hot!'},
  roxxon_alert:{speaker:'PEPPER POTTS',text:'Tony, Roxxon’s coastal refinery just brought illegal rail turrets online!'},
  roxxon_clear:{speaker:'PEPPER POTTS',text:'Roxxon power core is offline. Stark legal will handle the rest.'},
  arctic_entry:{speaker:'J.A.R.V.I.S.',text:'Entering Arctic Outpost airspace. Cryo-signatures detected ahead.'},
  stratosphere:{speaker:'J.A.R.V.I.S.',text:'Stratosphere reached. Veronica orbital satellite in direct line of sight.'},
  veronica_drop:{speaker:'J.A.R.V.I.S.',text:'Veronica pod released from orbit. Deploying Hulkbuster Mark 44!'},
  ultron_hack:{speaker:'ULTRON',text:'There are no strings on me, Tony. Your precious J.A.R.V.I.S. is mine.'},
  turbine_save:{speaker:'PEPPER POTTS',text:'Meridian turbine stabilized! That was way too close, Tony.'}
}

export function buildWarMachineRig(){
  const g=new T.Group()
  g.name='War Machine Mk II (Rhodey)'
  const gunmetal=new T.MeshStandardMaterial({color:0x303640,metalness:.88,roughness:.26})
  const silver=new T.MeshStandardMaterial({color:0x9aa4b2,metalness:.92,roughness:.2})
  const dark=new T.MeshStandardMaterial({color:0x171a20,metalness:.75,roughness:.36})
  const redGlow=new T.MeshStandardMaterial({color:0xff4433,emissive:0xff3322,emissiveIntensity:3.0,roughness:.18})
  const jetGlow=new T.MeshStandardMaterial({color:0xffaa44,emissive:0xff7722,emissiveIntensity:2.8,transparent:true,opacity:.82})

  // Torso & chest reactor
  const torso=new T.Mesh(new T.BoxGeometry(.64,.76,.38),gunmetal)
  torso.position.y=1.22
  const chestPlate=new T.Mesh(new T.BoxGeometry(.54,.36,.42),silver)
  chestPlate.position.set(0,1.34,.02)
  const core=new T.Mesh(new T.CylinderGeometry(.085,.085,.05,16),redGlow)
  core.rotation.x=PI/2;core.position.set(0,1.34,.22)

  // Helmet + crimson visor
  const head=new T.Mesh(new T.BoxGeometry(.3,.34,.32),gunmetal)
  head.position.set(0,1.76,0)
  const visor=new T.Mesh(new T.BoxGeometry(.24,.065,.06),redGlow)
  visor.position.set(0,1.79,.15)

  // Pauldrons, arms, legs
  const limbs=new T.Group()
  for(const s of [-1,1]){
    const pauldron=new T.Mesh(new T.BoxGeometry(.26,.28,.34),silver)
    pauldron.position.set(s*.44,1.46,0)
    const arm=new T.Mesh(new T.CylinderGeometry(.085,.075,.64,10),gunmetal)
    arm.position.set(s*.46,1.06,.04);arm.rotation.x=-.2
    const leg=new T.Mesh(new T.CylinderGeometry(.11,.095,.84,10),gunmetal)
    leg.position.set(s*.18,.46,0)
    const bootJet=new T.Mesh(new T.ConeGeometry(.11,.55,10,1,true),jetGlow)
    bootJet.rotation.x=PI;bootJet.position.set(s*.18,-.22,0)
    limbs.add(pauldron,arm,leg,bootJet)
  }

  // Iconic right-shoulder 6-barrel rotating minigun
  const gunPivot=new T.Group()
  gunPivot.position.set(-.34,1.66,-.04)
  const gunArm=new T.Mesh(new T.BoxGeometry(.12,.22,.16),dark)
  const barrelHub=new T.Group()
  barrelHub.position.set(0,.12,.32)
  const bGeo=new T.CylinderGeometry(.016,.016,.58,6)
  for(let i=0;i<6;i++){
    const a=i*PI/3
    const b=new T.Mesh(bGeo,silver)
    b.rotation.x=PI/2
    b.position.set(cos(a)*.042,sin(a)*.042,0)
    barrelHub.add(b)
  }
  const muzzle=new T.Mesh(new T.TorusGeometry(.048,.01,6,14),redGlow)
  muzzle.position.z=.29
  barrelHub.add(muzzle)
  gunPivot.add(gunArm,barrelHub)

  // Left-shoulder micro-missile box pod
  const pod=new T.Mesh(new T.BoxGeometry(.22,.2,.34),dark)
  pod.position.set(.34,1.68,-.04)

  g.add(torso,chestPlate,core,head,visor,limbs,gunPivot,pod)
  return {group:g,barrelHub}
}

export function createCastAndWingman(scene,{
  fx,sound,notify,voice,getTargets,damageArea
}={}){
  const rig=buildWarMachineRig()
  rig.group.visible=false
  scene.add(rig.group)

  let active=false,fireCD=0,salvoCD=0,lastSpeak=0
  const pos=new V(),vel=new V(),desired=new V(),toTarget=new V(),muzzlePos=new V()

  function speak(key,force=false){
    const entry=CAST_LINES[key]
    if(!entry)return
    const now=typeof performance!=='undefined'?performance.now():Date.now()
    if(!force&&now-lastSpeak<2400)return
    lastSpeak=now
    notify?.(`${entry.speaker}   /   ${entry.text}`,2.2)
    voice?.(entry.text,force)
  }

  function toggle(playerPos,yaw=0){
    active=!active
    rig.group.visible=active
    if(active){
      const rx=cos(yaw),rz=-sin(yaw)
      pos.set(playerPos.x+rx*6.5,playerPos.y+3.2,playerPos.z+rz*6.5)
      vel.set(0,0,0)
      rig.group.position.copy(pos)
      fx?.wave?.(pos.clone(),5.5)
      sound?.impact?.(false)
      speak('war_machine_in',true)
    }else{
      speak('war_machine_out',true)
    }
    return active
  }

  function update(dt,time,playerPos,yaw,playerVel,teamUpPulse=false){
    if(!active)return
    // Right-wing escort formation behind & slightly above Tony
    const sy=sin(yaw),cy=cos(yaw)
    const rx=cy,rz=-sy
    desired.set(
      playerPos.x+rx*5.2+sy*3.8,
      Math.max(2.6,playerPos.y+2.4+sin(time*2.6)*.45),
      playerPos.z+rz*5.2+cy*3.8
    )
    const diff=desired.clone().sub(pos)
    vel.lerp(diff.multiplyScalar(4.8),1-Math.exp(-dt*7.5))
    if(playerVel)vel.addScaledVector(playerVel,dt*1.2)
    if(vel.length()>140)vel.setLength(140)
    pos.addScaledVector(vel,dt)
    rig.group.position.copy(pos)

    // Orient toward nearest hostile or match player heading
    const targets=getTargets?.()||[]
    let nearest=null,bestD=130
    for(const t of targets){
      const tp=Array.isArray(t.pos)?new V(t.pos[0],t.pos[1]+1.1,t.pos[2]):t.pos
      if(!tp)continue
      const d=pos.distanceTo(tp)
      if(d<bestD){bestD=d;nearest=tp}
    }

    const lookYaw=nearest?atan2(nearest.x-pos.x,nearest.z-pos.z):yaw+PI
    rig.group.rotation.set(Math.min(.42,vel.length()*.007),lookYaw,Math.max(-.45,Math.min(.45,-vel.x*.01)),'YXZ')

    // Minigun fire & team-up barrage
    fireCD-=dt
    salvoCD-=dt
    if(nearest){
      rig.barrelHub.rotation.z+=dt*38
      if(fireCD<=0){
        fireCD=.24
        muzzlePos.copy(pos).add(new V(0,1.65,0))
        fx?.shot?.(muzzlePos,nearest,true)
        fx?.flash?.(muzzlePos,0xff6633,1.1,.06)
        sound?.combat?.('hostile')
        toTarget.subVectors(nearest,muzzlePos).normalize()
        damageArea?.(nearest,3.6,15,toTarget,'gun',true)
      }
      if((teamUpPulse||salvoCD<=0)&&bestD<115){
        salvoCD=5.5
        muzzlePos.copy(pos).add(new V(0,1.72,0))
        fx?.shot?.(muzzlePos,nearest,true)
        fx?.wave?.(nearest,6.5)
        fx?.hit?.(nearest,new V(0,1,0),1.4)
        toTarget.subVectors(nearest,muzzlePos).normalize()
        damageArea?.(nearest,6.5,42,toTarget,'missile',true)
        if(teamUpPulse)speak('war_machine_barrage',true)
      }
    }else{
      rig.barrelHub.rotation.z+=dt*4
    }
  }

  return {
    toggle,speak,update,
    get active(){return active},
    get position(){return pos}
  }
}
