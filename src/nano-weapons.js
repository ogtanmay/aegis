import * as T from 'three'

const PI=Math.PI
const clamp01=x=>Math.max(0,Math.min(1,x))
const ease=x=>{x=clamp01(x);return x*x*(3-2*x)}

function toHex(val,fallback){
  if(val==null)return fallback
  if(typeof val==='number')return val
  if(val.isColor)return val.getHex()
  return fallback
}

// Builds a physically-based material palette derived directly from a suit's
// finishes[id] 12-slot color array so every nanotech weapon & shield inherits
// the exact shell, edge, accent, gunmetal frame, and Arc Reactor energy tint.
export function createSuitWeaponPalette(finish,style='fluid',wrapMat=null){
  const wrap=m=>wrapMat?wrapMat(m):m
  const shellHex=toHex(finish?.[2],0xa51d28)
  const edgeHex=toHex(finish?.[3],0xd7a94f)
  const accentHex=toHex(finish?.[4],0xf0ca72)
  const underHex=toHex(finish?.[5],0x5b111b)
  const darkHex=toHex(finish?.[1],0x20242a)
  const frameHex=toHex(finish?.[9],0xb9873e)
  const glowHex=toHex(finish?.[7],0x55dfff)
  const hotHex=toHex(finish?.[8],0xe8fbff)

  const stealth=style==='stealth'
  const heavy=style==='heavy'
  const comic=style==='comic'
  const chronovium=style==='chronovium'
  const modular42=style==='modular42'

  const shellMetal=stealth?.62:heavy?.82:chronovium?.88:.86
  const shellRough=stealth?.36:chronovium?.17:comic?.22:.20
  const accentMetal=stealth?.72:.92
  const accentRough=stealth?.28:chronovium?.15:.17
  const emissiveBoost=stealth?1.55:chronovium?2.45:2.15

  const shell=wrap(new T.MeshStandardMaterial({color:shellHex,metalness:shellMetal,roughness:shellRough}))
  const edge=wrap(new T.MeshStandardMaterial({color:edgeHex,metalness:.86,roughness:.21}))
  const accent=wrap(new T.MeshStandardMaterial({color:accentHex,metalness:accentMetal,roughness:accentRough}))
  const under=wrap(new T.MeshStandardMaterial({color:underHex,metalness:.76,roughness:.28}))
  const dark=wrap(new T.MeshStandardMaterial({color:darkHex,metalness:.74,roughness:.31}))
  const frame=wrap(new T.MeshStandardMaterial({color:frameHex,metalness:.85,roughness:.23}))
  const glow=wrap(new T.MeshStandardMaterial({
    color:glowHex,emissive:glowHex,emissiveIntensity:emissiveBoost,
    metalness:.22,roughness:.16
  }))
  const hot=wrap(new T.MeshStandardMaterial({
    color:hotHex,emissive:glowHex,emissiveIntensity:emissiveBoost*1.25,
    metalness:.14,roughness:.14
  }))
  // Mark 42 ("Prodigal Son") puts champagne-gold on primary broad panels with crimson trim accents.
  const primary=modular42?shell:shell
  const trim=modular42?accent:accent
  const rimHex=stealth?edgeHex:accentHex

  return {
    style,
    hex:{shell:shellHex,edge:edgeHex,accent:accentHex,under:underHex,dark:darkHex,frame:frameHex,glow:glowHex,hot:hotHex,rim:rimHex},
    shell:primary,edge,accent:trim,under,dark,frame,glow,hot
  }
}

export function suitWeaponStyle(id){
  if(id===27)return 'fluid'
  if(id===28)return 'comic'
  if(id===30)return 'endgame'
  if(id===32)return 'heavy'
  if(id===33)return 'rescue'
  if(id===34)return 'stealth'
  if(id===35)return 'centurion'
  if(id===36)return 'chronovium'
  if(id===37)return 'modular42'
  return 'classic'
}

// Sculpted profile helper: builds a beveled ExtrudeGeometry centered along Z.
function extrude(points,depth,{bevelSize=.007,bevelThickness=.006,bevelSegments=2}={}){
  const s=new T.Shape()
  s.moveTo(points[0][0],points[0][1])
  for(let i=1;i<points.length;i++)s.lineTo(points[i][0],points[i][1])
  s.closePath()
  const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSegments,steps:1,bevelSize,bevelThickness})
  g.translate(0,0,-depth*.5)
  return {shape:s,geometry:g}
}

// Builds a suit-matched, multi-layered beveled forearm Nano Shield.
// Used both inside full nanotech suites AND on every other suit (Marvel Rivals,
// Rescue, Stealth, Silver Centurion, Hulkbuster, Mark 42, and classic suits).
export function createNanoshieldMesh(label,palette){
  const {style,shell,edge,accent,under,dark,glow,hot,hex}=palette
  const shield=new T.Group()
  shield.name=label+' nanoshield'

  let outerPts,innerPts,wingPts
  if(style==='chronovium'){
    // Marvel Rivals: elongated angular Chronovium diamond-kite energy buckler
    outerPts=[[0,.41],[.26,.14],[.21,-.20],[0,-.40],[-.21,-.20],[-.26,.14]]
    innerPts=[[0,.32],[.19,.11],[.15,-.15],[0,-.31],[-.15,-.15],[-.19,.11]]
    wingPts=[[0,.38],[.10,.26],[.23,.14],[.19,.04],[.08,.14],[0,.23],[-.08,.14],[-.19,.04],[-.23,.14],[-.10,.26]]
  }else if(style==='stealth'){
    // Stealth Mk 15: angular faceted radar-deflecting chevron buckler
    outerPts=[[0,.37],[.22,.22],[.25,-.06],[.14,-.30],[0,-.37],[-.14,-.30],[-.25,-.06],[-.22,.22]]
    innerPts=[[0,.28],[.16,.16],[.18,-.05],[.10,-.22],[0,-.28],[-.10,-.22],[-.18,-.05],[-.16,.16]]
    wingPts=[[0,.34],[.17,.19],[.19,.06],[0,.19],[-.19,.06],[-.17,.19]]
  }else if(style==='heavy'){
    // Hulkbuster Mk 44: broad brutalist siege hex buckler
    outerPts=[[.11,.38],[.31,.21],[.29,-.21],[.11,-.38],[-.11,-.38],[-.29,-.21],[-.31,.21],[-.11,.38]]
    innerPts=[[.08,.29],[.23,.15],[.21,-.15],[.08,-.29],[-.08,-.29],[-.21,-.15],[-.23,.15],[-.08,.29]]
    wingPts=[[.10,.35],[.27,.19],[.25,.05],[.09,.19],[-.09,.19],[-.25,.05],[-.27,.19],[-.10,.35]]
  }else if(style==='modular42'){
    // Iron Man 3 Mark 42: layered champagne-gold modular armor buckler with crimson corner clamps
    outerPts=[[0,.36],[.24,.21],[.22,-.19],[0,-.36],[-.22,-.19],[-.24,.21]]
    innerPts=[[0,.27],[.18,.15],[.16,-.14],[0,-.27],[-.16,-.14],[-.18,.15]]
    wingPts=[[0,.33],[.20,.19],[.18,.08],[.08,.14],[0,.19],[-.08,.14],[-.18,.08],[-.20,.19]]
  }else{
    // Mark 50 / Mark 85 / Bleeding Edge / Rescue / Silver Centurion / Classic: contoured nanotech hex-kite
    outerPts=[[0,.37],[.255,.19],[.22,-.20],[0,-.37],[-.22,-.20],[-.255,.19]]
    innerPts=[[0,.285],[.195,.14],[.165,-.15],[0,-.285],[-.165,-.15],[-.195,.14]]
    wingPts=[[0,.34],[.21,.16],[.17,.05],[0,.16],[-.17,.05],[-.21,.16]]
  }

  const outer=extrude(outerPts,.026,{bevelSize:.011,bevelThickness:.008,bevelSegments:2})
  const plate=new T.Mesh(outer.geometry,shell)
  plate.castShadow=true
  shield.add(plate)

  // Inner dark recessed emitter bed
  const recess=extrude(innerPts,.022,{bevelSize:.005,bevelThickness:.004,bevelSegments:1})
  const bed=new T.Mesh(recess.geometry,dark)
  bed.position.z=.009
  shield.add(bed)

  // Glowing faceted energy core surface
  const coreField=new T.Mesh(new T.ShapeGeometry(recess.shape),glow)
  coreField.position.z=.024
  coreField.scale.set(.91,.91,1)
  shield.add(coreField)

  // Upper sculpted accent brow / armor wing overlay
  const brow=extrude(wingPts,.016,{bevelSize:.004,bevelThickness:.003,bevelSegments:2})
  const browMesh=new T.Mesh(brow.geometry,accent)
  browMesh.position.z=.018
  shield.add(browMesh)

  // Lower mirror keel clamp
  const lowerClamp=new T.Mesh(brow.geometry,style==='modular42'?accent:edge)
  lowerClamp.rotation.z=PI
  lowerClamp.scale.set(.82,.72,1)
  lowerClamp.position.z=.016
  shield.add(lowerClamp)

  // Radial energy conduit ribs converging on central projector emitter
  const ribGeo=new T.BoxGeometry(.016,.24,.012)
  for(const angle of [0,PI/3,-PI/3]){
    const rib=new T.Mesh(ribGeo,under)
    rib.rotation.z=angle
    rib.position.z=.028
    shield.add(rib)
  }

  // Central Arc projector boss + incandescent lens
  const bossSegs=style==='chronovium'?4:style==='stealth'?6:18
  const boss=new T.Mesh(new T.TorusGeometry(.078,.014,7,bossSegs),accent)
  boss.position.z=.035
  if(style==='chronovium')boss.rotation.z=PI/4
  shield.add(boss)

  const innerRing=new T.Mesh(new T.TorusGeometry(.044,.008,6,bossSegs),hot)
  innerRing.position.z=.039
  if(style==='chronovium')innerRing.rotation.z=PI/4
  shield.add(innerRing)

  const centerGem=new T.Mesh(new T.CylinderGeometry(.028,.036,.016,bossSegs),hot)
  centerGem.rotation.x=PI/2
  centerGem.position.z=.036
  shield.add(centerGem)

  // Side emitter clamps gripping the rim
  const clampGeo=new T.BoxGeometry(.032,.095,.038)
  for(const sx of [-1,1]){
    const c=new T.Mesh(clampGeo,edge)
    c.position.set(sx*.215,0,.008)
    c.rotation.z=sx*.09
    shield.add(c)
  }

  // Crisp metallic edge highlight (LineSegments preserves test/mark50.mjs contract)
  const rim=new T.LineSegments(
    new T.EdgesGeometry(outer.geometry),
    new T.LineBasicMaterial({color:hex.rim})
  )
  shield.add(rim)

  shield.position.set(-.028,-.12,-.195)
  shield.rotation.z=-.08
  shield.visible=false
  return {shield,boss,innerRing,coreField}
}

// Mounts a standalone suit-aesthetic forearm Nano Shield onto the left wrist
// of ANY suit (classic 0-26, Mark 47, Starboost, Hulkbuster, Rescue, Stealth,
// Silver Centurion, Marvel Rivals).
export function attachSuitNanoshield(limbs,modules,label,finish,style='classic',wrapMat=null){
  const left=limbs.find(l=>l.s<0)
  if(!left)return null
  const palette=createSuitWeaponPalette(finish,style,wrapMat)
  const {shield,innerRing}=createNanoshieldMesh(label,palette)
  modules.push({
    mesh:shield,
    parent:left.wrist,
    s:left.s,
    driver(_mesh,_side,k,state){
      const raw=state.showcase||state.statue?0:(state.shieldLife??0)
      const gain=ease(raw/.3)
      shield.visible=gain>.015
      if(!shield.visible)return
      shield.scale.setScalar(gain)
      shield.rotation.y=.14*(1-gain)
      innerRing.rotation.z=(style==='chronovium'?PI/4:0)+k.t*3.2*gain
    }
  })
  return shield
}

// Builds a sculpted twin-edge nanoblade geometry + shroud for Stealth or Silver Centurion.
export function buildSpecialtyWristBlades({limbs,modules,label,finish,style,wrapMat=null}){
  const pal=createSuitWeaponPalette(finish,style,wrapMat)
  const isCenturion=style==='centurion'
  const pts=isCenturion
    ?[[-.044,.12],[.044,.12],[.056,-.22],[.038,-.44],[0,-.64],[-.038,-.44],[-.056,-.22]]
    :[[-.034,.11],[.028,.11],[.042,-.18],[.032,-.39],[-.008,-.58],[-.042,-.36],[-.038,-.16]]
  const {geometry:bladeGeo}=extrude(pts,.022,{bevelSize:.009,bevelThickness:.007,bevelSegments:3})
  const shroudPts=[[-.052,.13],[.052,.13],[.064,-.04],[.044,-.15],[-.044,-.15],[-.064,-.04]]
  const {geometry:shroudGeo}=extrude(shroudPts,.048,{bevelSize:.006,bevelThickness:.005,bevelSegments:2})

  for(const limb of limbs){
    const side=limb.s
    const group=new T.Group()
    group.name=label+' '+side

    const shroud=new T.Mesh(shroudGeo,isCenturion?pal.shell:pal.dark)
    shroud.position.set(side*.062,-.045,-.125)
    shroud.rotation.y=side*.28
    shroud.visible=false
    group.add(shroud)

    const trimRail=new T.Mesh(new T.BoxGeometry(.024,.18,.032),pal.accent)
    trimRail.position.set(side*.064,-.06,-.152)
    trimRail.visible=false
    group.add(trimRail)

    const blade=new T.Mesh(bladeGeo,isCenturion?pal.edge:pal.edge)
    blade.position.set(side*.064,-.18,-.148)
    blade.rotation.y=side*.26
    blade.castShadow=true
    blade.visible=false
    group.add(blade)

    const fuller=new T.Mesh(new T.BoxGeometry(.010,.38,.012),pal.dark)
    fuller.position.set(side*.064,-.22,-.156)
    fuller.visible=false
    group.add(fuller)

    const plasma=new T.Mesh(new T.BoxGeometry(.012,.52,.014),pal.glow)
    plasma.position.set(side*.064,-.24,-.182)
    plasma.visible=false
    group.add(plasma)

    const parts=[shroud,trimRail,blade,fuller,plasma]
    modules.push({
      mesh:group,
      parent:limb.wrist,
      s:side,
      driver(_mesh,_side,_k,state){
        const on=state.action==='nanoblade'||state.action==='sweep'||state.action==='fracture'
        const p=state.phase??0
        const g=on?ease(Math.min(1,p/.14))*(1-.25*ease((p-.8)/.2)):ease(state.nanoBlades||0)
        const vis=g>.015
        for(const part of parts){
          part.visible=vis
          if(vis)part.scale.set(1,g,1)
        }
      }
    })
  }
}

// Full upgraded Nanotech Weapon Suite (Mark 50, Bleeding Edge, Mark 85, Mark 42)
// Every weapon uses sculpted composite beveled 3D geometry & suit-specific finishes.
export function buildNanotechSuite({limbs,spine},modules,label='Mark 50',finish=null,style='fluid'){
  const pal=createSuitWeaponPalette(finish,style)
  const {shell,edge,accent,under,dark,frame,glow,hot}=pal

  // 1. Sculpted Tapered Nanoblades (beveled ExtrudeGeometry + emitter cuff + fuller + plasma edge)
  const bladePts=style==='comic'
    ?[[-.042,.12],[.042,.12],[.068,-.22],[.052,-.44],[0,-.65],[-.052,-.44],[-.068,-.22]]
    :style==='modular42'
    ?[[-.044,.11],[.044,.11],[.058,-.24],[.042,-.43],[0,-.60],[-.042,-.43],[-.058,-.24]]
    :[[-.046,.115],[.046,.115],[.064,-.23],[.048,-.45],[0,-.63],[-.048,-.45],[-.064,-.23]]
  const {geometry:bladeGeo}=extrude(bladePts,.028,{bevelSize:.011,bevelThickness:.008,bevelSegments:3})

  const guardPts=[[-.062,.08],[.062,.08],[.078,-.04],[.045,-.12],[-.045,-.12],[-.078,-.04]]
  const {geometry:guardGeo}=extrude(guardPts,.044,{bevelSize:.006,bevelThickness:.005,bevelSegments:2})

  // 2. Sculpted Nanohammer / Kinetic Battering Ram geometries
  const ramHeadPts=[
    [-.165,.095],[.165,.095],[.215,.035],[.215,-.055],
    [.155,-.105],[-.155,-.105],[-.215,-.055],[-.215,.035]
  ]
  const {geometry:ramHeadGeo}=extrude(ramHeadPts,.165,{bevelSize:.016,bevelThickness:.014,bevelSegments:3})
  const ramCrownPts=[[-.135,.075],[.135,.075],[.175,.02],[.175,-.035],[.125,-.078],[-.125,-.078],[-.175,-.035],[-.175,.02]]
  const {geometry:ramCrownGeo}=extrude(ramCrownPts,.192,{bevelSize:.009,bevelThickness:.008,bevelSegments:2})

  // 3. Sculpted Rotary Gun receiver shroud geometry
  const rotaryShroudPts=[
    [-.074,.052],[.074,.052],[.094,.005],[.078,-.062],
    [-.078,-.062],[-.094,.005]
  ]
  const {geometry:rotaryShroudGeo}=extrude(rotaryShroudPts,.235,{bevelSize:.008,bevelThickness:.007,bevelSegments:2})

  // 4. Sculpted Rocket Rack beveled armor pod geometry
  const rackPodPts=[
    [-.098,.062],[.098,.062],[.118,.012],[.104,-.064],
    [-.104,-.064],[-.118,.012]
  ]
  const {geometry:rackPodGeo}=extrude(rackPodPts,.27,{bevelSize:.009,bevelThickness:.008,bevelSegments:2})

  // 5. Sculpted Energy Displacer focusing pincer geometry
  const pincerPts=[[0,.028],[.034,.022],[.042,-.12],[.028,-.31],[0,-.38],[-.022,-.26],[-.018,-.06]]
  const {geometry:pincerGeo}=extrude(pincerPts,.026,{bevelSize:.006,bevelThickness:.005,bevelSegments:2})

  // 6. Sculpted Micro-Cannon shoulder housing
  const microCowlPts=[[-.056,.038],[.056,.038],[.072,-.008],[.048,-.044],[-.048,-.044],[-.072,-.008]]
  const {geometry:microCowlGeo}=extrude(microCowlPts,.21,{bevelSize:.006,bevelThickness:.005,bevelSegments:2})

  const barrelGeo=new T.CylinderGeometry(.012,.015,.30,8)
  const clampDiskGeo=new T.CylinderGeometry(.052,.052,.018,12)
  const missileConeGeo=new T.ConeGeometry(.019,.052,8)

  for(const limb of limbs){
    const side=limb.s
    const assembly=new T.Group()
    assembly.name=label+' nanotech forearm'

    // Twin sculpted nanoblades + forearm emitter cuffs + plasma edge conduits
    const bladeParts=[]
    const bladeCuff=new T.Mesh(guardGeo,shell)
    bladeCuff.position.set(0,-.05,-.125)
    bladeCuff.visible=false
    assembly.add(bladeCuff)
    bladeParts.push(bladeCuff)

    const cuffTrim=new T.Mesh(new T.BoxGeometry(.115,.036,.052),accent)
    cuffTrim.position.set(0,-.015,-.135)
    cuffTrim.visible=false
    assembly.add(cuffTrim)
    bladeParts.push(cuffTrim)

    for(const offset of [-.075,.075]){
      const blade=new T.Mesh(bladeGeo,style==='modular42'?shell:accent)
      blade.position.set(offset,-.135,-.148)
      blade.rotation.y=offset>0?-.14:.14
      blade.visible=false
      blade.castShadow=true
      blade.receiveShadow=true
      assembly.add(blade)
      bladeParts.push(blade)

      const spinePlate=new T.Mesh(new T.BoxGeometry(.020,.34,.024),style==='modular42'?accent:shell)
      spinePlate.position.set(offset,-.15,-.145)
      spinePlate.visible=false
      assembly.add(spinePlate)
      bladeParts.push(spinePlate)

      const fuller=new T.Mesh(new T.BoxGeometry(.011,.42,.010),dark)
      fuller.position.set(offset,-.20,-.164)
      fuller.visible=false
      assembly.add(fuller)
      bladeParts.push(fuller)

      const edgeGlow=new T.Mesh(new T.BoxGeometry(.009,.48,.009),glow)
      edgeGlow.position.set(offset*1.08,-.23,-.172)
      edgeGlow.visible=false
      assembly.add(edgeGlow)
      bladeParts.push(edgeGlow)
    }

    // Left forearm: Suit-matched multi-layered beveled Nanoshield
    let shieldRig=null
    if(side<0){
      shieldRig=createNanoshieldMesh(label,pal)
      assembly.add(shieldRig.shield)
    }

    // Right forearm: Sculpted Kinetic Nanohammer / Battering Ram with twin thrusters
    let hammer=null,hammerJets=null
    if(side>0){
      hammer=new T.Group()
      hammer.name=label+' nanohammer'

      // Forearm locking collar & hydraulic piston shaft
      const collar=new T.Mesh(new T.CylinderGeometry(.068,.078,.095,12),shell)
      collar.position.set(0,-.08,-.01)
      hammer.add(collar)

      const shaft=new T.Mesh(new T.CylinderGeometry(.038,.048,.28,10),dark)
      shaft.position.set(0,-.22,-.01)
      hammer.add(shaft)

      for(const px of [-1,1]){
        const piston=new T.Mesh(new T.CylinderGeometry(.012,.012,.25,8),edge)
        piston.position.set(px*.048,-.21,-.015)
        hammer.add(piston)
      }

      // Sculpted beveled kinetic ram head
      const headCore=new T.Mesh(ramHeadGeo,shell)
      headCore.position.set(0,-.39,-.015)
      headCore.castShadow=true
      hammer.add(headCore)

      const crown=new T.Mesh(ramCrownGeo,accent)
      crown.position.set(0,-.39,-.015)
      hammer.add(crown)

      // Impact faceplate energy conduits & hot core strip
      const facePlate=new T.Mesh(new T.BoxGeometry(.31,.075,.028),dark)
      facePlate.position.set(0,-.39,-.112)
      hammer.add(facePlate)

      const energyBar=new T.Mesh(new T.BoxGeometry(.27,.036,.024),glow)
      energyBar.position.set(0,-.39,-.122)
      hammer.add(energyBar)

      const coreStrip=new T.Mesh(new T.BoxGeometry(.18,.018,.026),hot)
      coreStrip.position.set(0,-.39,-.125)
      hammer.add(coreStrip)

      // Twin aft recoil boosters on back of hammer head
      hammerJets=new T.Group()
      for(const bx of [-1,1]){
        const nozzle=new T.Mesh(new T.CylinderGeometry(.032,.044,.075,10),dark)
        nozzle.rotation.x=PI/2
        nozzle.position.set(bx*.105,-.39,.092)
        hammerJets.add(nozzle)
        const jetRing=new T.Mesh(new T.TorusGeometry(.030,.008,6,14),glow)
        jetRing.position.set(bx*.105,-.39,.132)
        hammerJets.add(jetRing)
      }
      hammer.add(hammerJets)

      hammer.position.set(.015,-.045,-.16)
      hammer.visible=false
      assembly.add(hammer)
    }

    // Upper-arm Sculpted Micro-Cannon Salvo Pod
    const cannon=new T.Group()
    cannon.name=label+' micro-cannon'
    const cowl=new T.Mesh(microCowlGeo,shell)
    cowl.position.set(0,.02,-.115)
    cowl.castShadow=true
    cannon.add(cowl)
    const cowlTrim=new T.Mesh(new T.BoxGeometry(.095,.018,.18),accent)
    cowlTrim.position.set(0,.052,-.115)
    cannon.add(cowlTrim)
    for(const bx of [-.024,.024]){
      const barrel=new T.Mesh(new T.CylinderGeometry(.016,.020,.23,8),dark)
      barrel.rotation.x=PI/2
      barrel.position.set(bx,.018,-.15)
      cannon.add(barrel)
      const muzzle=new T.Mesh(new T.TorusGeometry(.018,.005,6,12),glow)
      muzzle.position.set(bx,.018,-.268)
      cannon.add(muzzle)
    }
    cannon.position.set(side*.016,.055,-.055)
    cannon.visible=false
    modules.push({mesh:cannon,parent:limb.arm,s:side,driver(){}})

    modules.push({
      mesh:assembly,
      parent:limb.wrist,
      s:side,
      driver(_mesh,_side,k,state){
        const action=state.action,phase=state.phase??0
        const bladeOn=action==='nanoblade'||action==='sweep'||action==='fracture'
        const bladeGain=bladeOn?ease(Math.min(1,phase/.14))*(1-.25*ease((phase-.8)/.2)):ease(state.nanoBlades||0)
        const bladeVis=bladeGain>.015
        for(const p of bladeParts){
          p.visible=bladeVis
          if(bladeVis)p.scale.set(1,bladeGain,1)
        }
        if(shieldRig){
          const raw=state.showcase||state.statue?0:(state.shieldLife??0)
          const gain=ease(raw/.3)
          shieldRig.shield.visible=gain>.015
          if(shieldRig.shield.visible){
            shieldRig.shield.scale.setScalar(gain)
            shieldRig.shield.rotation.y=.12*(1-gain)
            shieldRig.innerRing.rotation.z=k.t*3.2*gain
          }
        }
        if(hammer){
          const gain=(action==='shock'||action==='slam')?ease(Math.min(1,phase/.22)):0
          hammer.visible=gain>.015
          if(hammer.visible){
            hammer.scale.set(1,gain,1)
            if(hammerJets)hammerJets.scale.setScalar(.85+.25*Math.sin(k.t*28))
          }
        }
        const cannonGain=action==='salvo'?ease(Math.min(1,phase/.18)):0
        cannon.visible=cannonGain>.015
        if(cannon.visible)cannon.scale.set(1,cannonGain,1)
      }
    })

    // Right wrist: Sculpted Retractable 6-Barrel Rotary Gun
    if(side>0){
      const rotary=new T.Group()
      rotary.name=label+' retractable rotary gun'

      const housing=new T.Mesh(rotaryShroudGeo,shell)
      housing.position.set(0,0,-.09)
      housing.castShadow=true
      rotary.add(housing)

      const topRail=new T.Mesh(new T.BoxGeometry(.062,.022,.235),accent)
      topRail.position.set(0,.058,-.09)
      rotary.add(topRail)

      // Side energy capacitor / ammo drum with glowing power rail
      const drum=new T.Mesh(new T.CylinderGeometry(.044,.044,.12,12),dark)
      drum.rotation.z=PI/2
      drum.position.set(.092,-.018,-.075)
      rotary.add(drum)
      const drumCap=new T.Mesh(new T.TorusGeometry(.036,.007,6,14),accent)
      drumCap.rotation.y=PI/2
      drumCap.position.set(.152,-.018,-.075)
      rotary.add(drumCap)
      const feedGlow=new T.Mesh(new T.BoxGeometry(.016,.016,.18),glow)
      feedGlow.position.set(-.088,.012,-.095)
      rotary.add(feedGlow)

      // Outer armored muzzle ring + glowing induction collar
      const muzzle=new T.Mesh(new T.TorusGeometry(.060,.012,8,18),accent)
      muzzle.position.set(0,0,-.215)
      rotary.add(muzzle)
      const coilRing=new T.Mesh(new T.TorusGeometry(.054,.007,6,18),glow)
      coilRing.position.set(0,0,-.255)
      rotary.add(coilRing)

      // Rotating six-barrel cluster + ventilated barrel clamp disks
      const rotor=new T.Group()
      rotor.name='Rotating six barrel assembly'
      rotary.add(rotor)
      for(let b=0;b<6;b++){
        const angle=b*PI/3
        const barrel=new T.Mesh(barrelGeo,dark)
        barrel.rotation.x=-PI/2
        barrel.position.set(Math.cos(angle)*.034,Math.sin(angle)*.034,-.25)
        rotor.add(barrel)
      }
      for(const cz of [-.27,-.36]){
        const disk=new T.Mesh(clampDiskGeo,cz<-.3?accent:edge)
        disk.rotation.x=PI/2
        disk.position.set(0,0,cz)
        rotor.add(disk)
      }

      rotary.visible=false
      modules.push({
        mesh:rotary,
        parent:limb.wrist,
        s:side,
        driver(_mesh,_side,k,state){
          const gain=ease(state.nanoGun||0)
          rotary.visible=gain>.015
          if(!rotary.visible)return
          rotary.position.set(.045*gain,-.025,-.075-.095*gain)
          rotary.rotation.set(.08*gain,.11*gain,side*.08*gain)
          rotor.rotation.z=k.t*62*gain
          rotary.scale.setScalar(.08+.92*gain)
        }
      })
    }

    // Left arm: Sculpted 6-Cell Retractable Micro-Rocket Rack
    if(side<0){
      const rack=new T.Group()
      rack.name=label+' retractable rocket rack'

      const pod=new T.Mesh(rackPodGeo,shell)
      pod.position.set(0,0,-.055)
      pod.castShadow=true
      rack.add(pod)

      const crest=new T.Mesh(new T.BoxGeometry(.165,.022,.23),accent)
      crest.position.set(0,.068,-.05)
      rack.add(crest)

      const visorBar=new T.Mesh(new T.BoxGeometry(.175,.012,.018),glow)
      visorBar.position.set(0,.055,-.195)
      rack.add(visorBar)

      // 2x3 honeycombed launch tubes with visible metallic warhead tips
      for(let row=0;row<2;row++){
        for(let col=0;col<3;col++){
          const tx=(col-1)*.062
          const ty=(row===0?.022:-.026)
          const tube=new T.Mesh(new T.CylinderGeometry(.024,.027,.22,10),dark)
          tube.rotation.x=-PI/2
          tube.position.set(tx,ty,-.17)
          rack.add(tube)

          const rim=new T.Mesh(new T.TorusGeometry(.024,.0045,6,12),accent)
          rim.position.set(tx,ty,-.282)
          rack.add(rim)

          const tip=new T.Mesh(missileConeGeo,row===0?edge:hot)
          tip.rotation.x=-PI/2
          tip.position.set(tx,ty,-.275)
          rack.add(tip)
        }
      }

      rack.visible=false
      modules.push({
        mesh:rack,
        parent:limb.arm,
        s:side,
        driver(_mesh,_side,_k,state){
          const gain=ease(state.nanoRockets||0)
          rack.visible=gain>.015
          if(!rack.visible)return
          rack.position.set(-.055*gain,.035,-.035-.105*gain)
          rack.rotation.set(-.08*gain,side*.12*gain,-side*.2*gain)
          rack.scale.setScalar(.08+.92*gain)
        }
      })
    }

    // Right wrist: Sculpted Twin-Rail Energy Displacer Cannon
    if(side>0){
      const displacer=new T.Group()
      displacer.name=label+' energy displacer'

      // Sculpted forearm shroud & cooling ribs
      const body=new T.Mesh(new T.CylinderGeometry(.076,.098,.34,12),shell)
      body.rotation.x=PI/2
      body.position.set(0,0,-.19)
      body.castShadow=true
      displacer.add(body)

      for(let i=0;i<3;i++){
        const rib=new T.Mesh(new T.TorusGeometry(.088-.005*i,.011,7,16),dark)
        rib.position.set(0,0,-.11-i*.075)
        displacer.add(rib)
      }

      // Split beveled focusing pincers (left/right & top/bottom)
      for(const s of [-1,1]){
        const pincer=new T.Mesh(pincerGeo,accent)
        pincer.rotation.x=-PI/2
        pincer.rotation.y=s*PI/2
        pincer.position.set(s*.086,0,-.23)
        displacer.add(pincer)

        const railGlow=new T.Mesh(new T.BoxGeometry(.012,.016,.28),glow)
        railGlow.position.set(s*.068,0,-.34)
        displacer.add(railGlow)
      }

      // Rotating magnetic accelerator rings & suspended incandescent plasma core
      const ringA=new T.Mesh(new T.TorusGeometry(.092,.014,8,18),glow)
      ringA.position.set(0,0,-.37)
      displacer.add(ringA)

      const ringB=new T.Mesh(new T.TorusGeometry(.068,.010,7,16),hot)
      ringB.position.set(0,0,-.45)
      displacer.add(ringB)

      const plasmaCore=new T.Mesh(new T.OctahedronGeometry(.044,1),hot)
      plasmaCore.position.set(0,0,-.41)
      displacer.add(plasmaCore)

      displacer.visible=false
      modules.push({
        mesh:displacer,
        parent:limb.wrist,
        s:side,
        driver(_mesh,_side,k,state){
          const gain=ease(state.displacer||0)
          displacer.visible=gain>.015
          if(!displacer.visible)return
          displacer.position.set(0,-.02,-.05-.09*gain)
          displacer.scale.setScalar(.15+.85*gain)
          ringA.rotation.z=k.t*12*gain
          ringB.rotation.z=-k.t*18*gain
          plasmaCore.rotation.y=k.t*14
          plasmaCore.scale.setScalar(.8+.35*Math.sin(k.t*24))
        }
      })
    }
  }

  // Sculpted 4-Arm Articulated Dorsal Crab Cannon Array
  const crab=new T.Group()
  crab.name=label+' crab cannon'
  const spineHub=new T.Mesh(new T.BoxGeometry(.16,.24,.07),under)
  spineHub.position.set(0,.34,.115)
  crab.add(spineHub)

  const hoodPts=[[-.052,.042],[.052,.042],[.066,0],[.052,-.042],[-.052,-.042],[-.066,0]]
  const {geometry:hoodGeo}=extrude(hoodPts,.22,{bevelSize:.007,bevelThickness:.006,bevelSegments:2})

  const pods=[]
  for(const sx of [-1,1]){
    for(const sy of [1,-1]){
      const arm=new T.Group()
      // Base servo joint
      const baseJoint=new T.Mesh(new T.CylinderGeometry(.032,.032,.06,10),accent)
      baseJoint.rotation.z=PI/2
      arm.add(baseJoint)

      // Articulated lower & upper hydraulic arm segments
      const lowerStrut=new T.Mesh(new T.BoxGeometry(.038,.17,.044),dark)
      lowerStrut.position.set(0,.085,.01)
      arm.add(lowerStrut)

      const elbowJoint=new T.Mesh(new T.CylinderGeometry(.026,.026,.056,10),accent)
      elbowJoint.rotation.z=PI/2
      elbowJoint.position.set(0,.17,.01)
      arm.add(elbowJoint)

      const upperStrut=new T.Mesh(new T.BoxGeometry(.042,.15,.046),shell)
      upperStrut.position.set(0,.24,-.015)
      upperStrut.rotation.x=-.24
      arm.add(upperStrut)

      // Sculpted hexagonal repulsor emitter head
      const head=new T.Mesh(hoodGeo,shell)
      head.position.set(0,.30,-.11)
      head.castShadow=true
      arm.add(head)

      const headTrim=new T.Mesh(new T.BoxGeometry(.068,.018,.18),accent)
      headTrim.position.set(0,.345,-.11)
      arm.add(headTrim)

      const bore=new T.Mesh(new T.TorusGeometry(.044,.011,7,16),glow)
      bore.position.set(0,.30,-.228)
      arm.add(bore)

      const lens=new T.Mesh(new T.CylinderGeometry(.028,.032,.018,12),hot)
      lens.rotation.x=PI/2
      lens.position.set(0,.30,-.22)
      arm.add(lens)

      arm.position.set(sx*.11,sy>0?.42:.25,.12)
      crab.add(arm)
      pods.push({arm,sx,sy})
    }
  }
  crab.visible=false
  modules.push({
    mesh:crab,
    parent:spine,
    s:1,
    driver(_mesh,_side,_k,state){
      const gain=ease(state.crabCannon||0)
      crab.visible=gain>.015
      if(!crab.visible)return
      for(const p of pods){
        p.arm.rotation.set(-.18*gain,p.sx*.24*gain,-p.sx*(p.sy>0?.52:.98)*gain)
        p.arm.scale.setScalar(.12+.88*gain)
      }
    }
  })

  // Mark 50's swept horizontal nanotech boost stabilizers
  if(label==='Mark 50'){
    for(const side of [-1,1]){
      const wing=new T.Group()
      wing.name='Mark 50 boost wing '+side
      const root=new T.Group()
      root.position.set(side*.105,.39,.105)
      wing.add(root)
      const shape=new T.Shape()
      shape.moveTo(0,0);shape.lineTo(side*.12,.045);shape.lineTo(side*.31,.34)
      shape.lineTo(side*.39,.72);shape.lineTo(side*.27,.66);shape.lineTo(side*.075,.29)
      shape.lineTo(-side*.035,.12);shape.closePath()
      const panel=new T.Mesh(
        new T.ExtrudeGeometry(shape,{depth:.032,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.011,bevelThickness:.008}),
        shell
      )
      panel.rotation.x=PI/2;panel.castShadow=true;root.add(panel)
      const spar=new T.Mesh(new T.BoxGeometry(.020,.57,.024),accent)
      spar.position.set(side*.19,.016,.35);spar.rotation.x=PI/2;spar.rotation.z=side*.12;root.add(spar)
      const light=new T.Mesh(new T.BoxGeometry(.012,.45,.012),glow)
      light.position.set(side*.245,.034,.43);light.rotation.x=PI/2;light.rotation.z=side*.14;root.add(light)
      wing.visible=false
      modules.push({
        mesh:wing,
        parent:spine,
        s:side,
        driver(_mesh,_side,k,state){
          const flying=state.fly&&!state.showcase&&!state.statue?1:0
          const thrust=clamp01(k.boost||0)*flying
          const open=ease(thrust/.22)
          wing.visible=open>.015
          if(!wing.visible)return
          root.rotation.set(side*.025*thrust,side*(.12+.1*thrust)*open,side*.035*open,'YXZ')
          root.scale.setScalar(.08+.92*open)
        }
      })
    }
  }

  return pal
}
