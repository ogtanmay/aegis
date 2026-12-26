import * as T from 'three'

const V=T.Vector3,{sin,cos,PI}=Math

// Environmental Weaponization & Repulsor Grapple (Digit6)
// Grabs nearby taxi cab / Roxxon fuel tanker / steel I-beam / Arctic cryo canister
// with a glowing cyan repulsor tether, levitates it ahead while flying, and hurls it at 118 m/s!

const PROP_KINDS=[
  {id:'taxi',   label:'Yellow Cab',       color:0xf4c430,size:[1.9,1.25,4.1],damage:125,radius:11},
  {id:'tanker', label:'Roxxon Fuel Tank', color:0xd93829,size:[2.1,2.0,4.8], damage:165,radius:15},
  {id:'girder', label:'Steel I-Beam',     color:0x788799,size:[.65,.65,5.8], damage:135,radius:10},
  {id:'cryo',   label:'Cryo Canister',    color:0x66e3ff,size:[1.3,1.3,3.2], damage:145,radius:13}
]

export function createGrappleWeapons(scene,{
  fx,sound,notify,damageArea,onShake,biomeAt
}={}){
  const holder=new T.Group()
  holder.name='Repulsor Grapple Payload'
  holder.visible=false
  scene.add(holder)

  // Glowing cyan repulsor tether line
  const tetherGeo=new T.CylinderGeometry(.065,.065,1,8,1,true)
  tetherGeo.rotateX(PI/2)
  const tetherMat=new T.MeshBasicMaterial({color:0x5cecff,transparent:true,opacity:.85})
  const tether=new T.Mesh(tetherGeo,tetherMat)
  tether.visible=false
  scene.add(tether)

  let state='idle' // 'idle' | 'held' | 'thrown'
  let currentKind=PROP_KINDS[0]
  let payloadMesh=null
  let throwTimer=0
  const pos=new V(),vel=new V(),mid=new V()

  function buildPayload(kind){
    if(payloadMesh){holder.remove(payloadMesh)}
    const g=new T.Group()
    const mat=new T.MeshStandardMaterial({color:kind.color,metalness:.68,roughness:.32})
    const dark=new T.MeshStandardMaterial({color:0x1b2028,metalness:.5,roughness:.5})
    const [sx,sy,sz]=kind.size
    const body=new T.Mesh(new T.BoxGeometry(sx,sy,sz),mat)
    g.add(body)
    if(kind.id==='taxi'){
      const cab=new T.Mesh(new T.BoxGeometry(sx*.82,sy*.55,sz*.48),mat)
      cab.position.set(0,sy*.55,-.15)
      g.add(cab)
    }else if(kind.id==='tanker'||kind.id==='cryo'){
      const cyl=new T.Mesh(new T.CylinderGeometry(sx*.48,sx*.48,sz*.95,12),mat)
      cyl.rotation.x=PI/2
      g.add(cyl)
    }else{
      const cap=new T.Mesh(new T.BoxGeometry(sx*1.3,.14,sz),dark)
      cap.position.y=sy*.5;g.add(cap)
    }
    payloadMesh=g
    holder.add(g)
  }

  function pickKindForBiome(playerPos){
    const b=biomeAt?.(playerPos)?.id||'city'
    if(b==='arctic')return PROP_KINDS[3]
    if(b==='roxxon')return PROP_KINDS[1]
    return Math.random()<.5?PROP_KINDS[0]:PROP_KINDS[2]
  }

  function grab(playerPos,heading){
    currentKind=pickKindForBiome(playerPos)
    buildPayload(currentKind)
    state='held'
    holder.visible=true
    tether.visible=true
    pos.copy(playerPos).addScaledVector(heading,7.5)
    pos.y+=1.4
    holder.position.copy(pos)
    sound?.prime?.(0)
    fx?.flash?.(pos,0x5cecff,1.5,.1)
    notify?.(`REPULSOR GRAPPLE   /   ${currentKind.label} locked — Press [LMB] or [6] to hurl!`,1.8)
    return true
  }

  function hurl(heading,grappleMult=1){
    if(state!=='held')return false
    state='thrown'
    tether.visible=false
    throwTimer=2.4
    vel.copy(heading).normalize().multiplyScalar(118)
    holder.userData.grappleMult=grappleMult
    sound?.impact?.(false)
    fx?.flash?.(pos,0x5cecff,1.9,.1)
    notify?.(`HURLING ${currentKind.label.toUpperCase()}!`,1.1)
    return true
  }

  function toggleOrThrow(playerPos,heading,grappleMult=1){
    if(state==='held')return hurl(heading,grappleMult)
    if(state==='idle')return grab(playerPos,heading)
    return false
  }

  function detonate(impactPos){
    const mult=holder.userData.grappleMult||1
    const dmg=currentKind.damage*mult
    state='idle'
    holder.visible=false
    tether.visible=false
    fx?.wave?.(impactPos.clone(),currentKind.radius)
    fx?.hit?.(impactPos.clone(),new V(0,1,0),2.4)
    fx?.flash?.(impactPos.clone(),currentKind.color,2.4,.14)
    sound?.impact?.(true)
    onShake?.(.13,.2)
    damageArea?.(impactPos,currentKind.radius,dmg,vel.clone().normalize(),'shock',true)
  }

  function update(dt,time,playerPos,heading,trace,land){
    if(state==='held'){
      const anchor=playerPos.clone().setY(playerPos.y+1.35)
      const desired=anchor.clone().addScaledVector(heading,7.2)
      desired.y+=sin(time*4.5)*.28
      pos.lerp(desired,1-Math.exp(-dt*14))
      holder.position.copy(pos)
      holder.rotation.set(sin(time*2.1)*.25,time*1.6,cos(time*1.8)*.2)

      // Update repulsor tether beam between palm and held object
      mid.addVectors(anchor,pos).multiplyScalar(.5)
      tether.position.copy(mid)
      tether.lookAt(pos)
      tether.scale.set(1,1,Math.max(.4,anchor.distanceTo(pos)))
      return
    }
    if(state==='thrown'){
      throwTimer-=dt
      const stepDist=vel.length()*dt
      const dir=vel.clone().normalize()
      const hit=trace?.(pos,dir,stepDist+1.4,.85,true)
      if(hit?.point){
        detonate(hit.point)
        return
      }
      pos.addScaledVector(vel,dt)
      vel.y-=14*dt
      holder.position.copy(pos)
      holder.rotation.x+=dt*9
      holder.rotation.y+=dt*6
      const groundY=land?.ground?.(pos.x,pos.z)??0
      if(pos.y<=groundY+.8||throwTimer<=0){
        detonate(pos)
      }
    }
  }

  function reset(){
    state='idle';holder.visible=false;tether.visible=false
  }

  return {
    grab,hurl,toggleOrThrow,update,reset,
    get holding(){return state==='held'},
    get active(){return state!=='idle'},
    get label(){return state==='held'?currentKind.label:''}
  }
}
