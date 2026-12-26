import * as T from 'three'
import {createPbrTextureSuite} from './pbr-textures.js'
import {createPlanarReflector} from './planar-reflector.js'
import {buildProceduralInstancing} from './procedural-instancing.js'

const V=T.Vector3,{sin,cos,PI,hypot,max,min}=Math

// Open-World Expansion:
// 1. Monumental Full-Height Stark Tower Skyscraper + Live-In Penthouse & Balcony Launch (x: 52, z: 0, y: 0 -> 156 -> 204)
//    Anchored on its own waterfront plaza podium inside the open East River bay between Avenue 0 and Avenue +1.
// 2. Roxxon Energy Complex & Coastal Refinery (x: 340, z: 295) with 4 destructible defense turrets + Power Core
// 3. Dedicated Standalone Arctic Snow Outpost Map (Ctrl + A) — completely excluded from the Manhattan city!
// 4. High-Altitude Stratosphere (y > 260 m) with Veronica Orbital Satellite (y = 420 m) & fading starfield dome
// 5. Heroic Set-Piece: Meridian Turbine Rescue Beacon (Ctrl + M)

export const WORLD_LANDMARKS={
  penthouse:{x:52,y:156,z:0,deckRadius:19,balconyZ:19,runwayEndZ:23},
  roxxon:{x:780,y:2,z:580,radius:85},
  arctic:{x:0,y:8,z:0,radius:520},
  stratosphere:{altMin:260,satelliteY:420},
  turbine:{x:-120,y:178,z:-240,radius:28}
}

export function biomeAt(pos,activeMap='city'){
  if(!pos)return {id:'city',label:'MANHATTAN SKYLINE'}
  if(activeMap==='arctic'){
    if(pos.y>=WORLD_LANDMARKS.stratosphere.altMin){
      return {id:'stratosphere',label:'ARCTIC STRATOSPHERE'}
    }
    return {id:'arctic',label:'ARCTIC SNOW OUTPOST'}
  }
  if(pos.y>=WORLD_LANDMARKS.stratosphere.altMin){
    return {id:'stratosphere',label:'STRATOSPHERE · ORBITAL EDGE'}
  }
  const rd=hypot(pos.x-WORLD_LANDMARKS.roxxon.x,pos.z-WORLD_LANDMARKS.roxxon.z)
  if(rd<WORLD_LANDMARKS.roxxon.radius+30){
    return {id:'roxxon',label:'ROXXON ENERGY REFINERY'}
  }
  const pd=hypot(pos.x-WORLD_LANDMARKS.penthouse.x,pos.z-WORLD_LANDMARKS.penthouse.z)
  if(pd<WORLD_LANDMARKS.penthouse.deckRadius+10&&pos.y>WORLD_LANDMARKS.penthouse.y-10){
    return {id:'penthouse',label:'STARK TOWER PENTHOUSE'}
  }
  return {id:'city',label:'MANHATTAN SKYLINE'}
}

// Sculpted heightfield for the standalone Arctic map (centered at 0,0)
export function arcticTerrainHeight(x,z){
  const r=hypot(x,z)
  // Frozen lake basin slightly east-southeast of base
  const lakeDist=hypot(x-82,z-72)
  if(lakeDist<74){
    return 1.2+max(0,(lakeDist-64)/10)*1.6
  }
  // Gentle rolling snowfields
  let h=2.8+sin(x*.012)*1.6+cos(z*.014)*1.5+sin((x+z)*.008)*1.2
  // Smooth flat research base pad near (0, -28)
  const baseDist=hypot(x,z+28)
  if(baseDist<88){
    const blend=T.MathUtils.smoothstep(baseDist,52,88)
    h=T.MathUtils.lerp(3.2,h,blend)
  }
  // Rising alpine mountain ring around perimeter
  if(r>265){
    const t=min(1,(r-265)/225)
    const ridge=0.65+0.35*sin(Math.atan2(z,x)*7.0+1.1)*cos(Math.atan2(z,x)*3.0)
    h+=t*t*(95+ridge*65)
  }
  return h
}

export function worldExpansionGroundAt(x,z,y=0,activeMap='city'){
  if(activeMap==='arctic'){
    // Hangar / helipad flat apron at base
    if(hypot(x,z+28)<54)return 3.25
    // Frozen lake flat surface
    if(hypot(x-82,z-72)<66)return 1.65
    return arcticTerrainHeight(x,z)
  }
  // City map — NO standalone biome terrain here!
  const ph=WORLD_LANDMARKS.penthouse
  // Stark Tower Penthouse interior floor
  if(y>ph.y-6&&Math.abs(x-ph.x)<16.2&&z>ph.z-15.2&&z<ph.z+11.5){
    return ph.y
  }
  // Cantilevered south Launch Balcony Runway
  if(y>ph.y-6&&Math.abs(x-ph.x)<6.2&&z>=ph.z+11.5&&z<ph.z+22.2){
    return ph.y
  }
  // Waterfront Stark Tower plaza island podium
  if(Math.abs(x-ph.x)<32&&Math.abs(z-ph.z)<32){
    return 1.2
  }
  // Roxxon Coastal Refinery concrete apron (relocated far offshore!)
  const rx=WORLD_LANDMARKS.roxxon
  if(hypot(x-rx.x,z-rx.z)<52)return 2
  return null
}

function makeStarkSignTexture(){
  const canvas=typeof document!=='undefined'?document.createElement('canvas'):null
  if(!canvas)return null
  canvas.width=512;canvas.height=128
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#0a1320'
  ctx.fillRect(0,0,512,128)
  ctx.strokeStyle='#38dcff'
  ctx.lineWidth=4
  ctx.strokeRect(8,8,496,112)
  ctx.font='bold 84px sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.shadowColor='#38dcff'
  ctx.shadowBlur=18
  ctx.fillStyle='#d8f8ff'
  ctx.fillText('STARK',256,66)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

function makeTowerGlassTexture(){
  const canvas=typeof document!=='undefined'?document.createElement('canvas'):null
  if(!canvas)return null
  canvas.width=256;canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#102438'
  ctx.fillRect(0,0,256,512)
  // Illuminated architectural floor slabs & random warm/cool office suites
  for(let row=0;row<32;row++){
    const y=row*16
    ctx.fillStyle='#1b2c40'
    ctx.fillRect(0,y,256,3)
    for(let col=0;col<8;col++){
      const x=col*32
      const lit=((row*7+col*13)%11)
      if(lit>6){
        ctx.fillStyle=lit===10?'rgba(120,224,255,0.42)':'rgba(255,222,168,0.28)'
        ctx.fillRect(x+3,y+4,26,10)
      }else{
        ctx.fillStyle='rgba(44,96,142,0.45)'
        ctx.fillRect(x+3,y+4,26,10)
      }
      ctx.fillStyle='#0c1826'
      ctx.fillRect(x,y,2,16)
    }
  }
  const tex=new T.CanvasTexture(canvas)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.set(2,3)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

function makeStarkScreenTexture(){
  const canvas=typeof document!=='undefined'?document.createElement('canvas'):null
  if(!canvas)return null
  canvas.width=512;canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#061320'
  ctx.fillRect(0,0,512,256)
  ctx.strokeStyle='#247fa3'
  ctx.lineWidth=2
  ctx.strokeRect(8,8,496,240)
  ctx.strokeStyle='rgba(56,220,255,0.2)'
  for(let x=40;x<512;x+=48){ctx.beginPath();ctx.moveTo(x,12);ctx.lineTo(x,244);ctx.stroke()}
  for(let y=36;y<256;y+=44){ctx.beginPath();ctx.moveTo(12,y);ctx.lineTo(500,y);ctx.stroke()}
  ctx.strokeStyle='#48e8ff'
  ctx.lineWidth=3
  ctx.beginPath();ctx.arc(118,128,58,0,PI*2);ctx.stroke()
  ctx.beginPath();ctx.arc(118,128,36,0,PI*2);ctx.stroke()
  ctx.fillStyle='#8ff4ff'
  ctx.beginPath();ctx.arc(118,128,12,0,PI*2);ctx.fill()
  ctx.font='bold 26px sans-serif'
  ctx.fillStyle='#d6f8ff'
  ctx.fillText('STARK OS  //  MALIBU-NY LINK',202,52)
  ctx.font='16px monospace'
  ctx.fillStyle='#52e3ff'
  ctx.fillText('ARC CORE:  100%  NOMINAL',202,94)
  ctx.fillText('MK-85  :   ARMED / READY',202,126)
  ctx.fillText('VERONICA:  ORBIT 420M',202,158)
  ctx.fillText('SOUTH BAY: CLEAR TO LAUNCH',202,190)
  ctx.fillStyle='#ffb84d'
  ctx.fillRect(202,210,185,10)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

export function createWorldExpansion(scene,{
  fx,sound,notify,voice,hitPlayer,statue,onEnterArctic,onStratosphere,onBalconyJump,onRoxxonClear
}={}){
  const root=new T.Group()
  root.name='AEGIS Global World Expansion'
  scene.add(root)

  const cityGroup=new T.Group()
  cityGroup.name='Stark City Expansion Landmarks'
  root.add(cityGroup)

  const arcticMapGroup=new T.Group()
  arcticMapGroup.name='Standalone Arctic Outpost Map'
  arcticMapGroup.visible=false
  root.add(arcticMapGroup)

  const pbr=createPbrTextureSuite({maxAnisotropy:8})
  const steel=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0x607084,metalness:.84,roughness:.28}),'brushedSteel',{normalScale:.65,roughness:.92,tint:0x8a9eb4})
  const steelLight=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0x9eb0c4,metalness:.88,roughness:.22}),'brushedSteel',{normalScale:.5,roughness:.8,tint:0xc4d4e6})
  const darkMetal=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0x323d4c,metalness:.82,roughness:.34}),'brushedSteel',{normalScale:.6,roughness:1.0,tint:0x4a586c})
  const brassMat=new T.MeshStandardMaterial({color:0xc99c52,metalness:.92,roughness:.24})
  const marble=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,metalness:.36,roughness:.18}),'darkMarble',{normalScale:.42,roughness:.95,tint:0xe4ecf6})
  const marbleLight=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,metalness:.14,roughness:.26}),'lightMarble',{normalScale:.55,roughness:.96,tint:0xf2f6fb})
  const wood=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,metalness:.08,roughness:.58}),'walnutWood',{normalScale:.65,roughness:1.0,tint:0xd2a880})
  const walnut=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,metalness:.10,roughness:.44}),'walnutWood',{normalScale:.7,roughness:.92,tint:0xb88f6c})
  const leather=new T.MeshStandardMaterial({color:0x3c271d,metalness:.14,roughness:.48})
  const sofaFabric=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,metalness:.04,roughness:.90}),'wovenFabric',{normalScale:.55,roughness:1.0,tint:0x7e8a9c})
  const pillowAccent=new T.MeshStandardMaterial({color:0xb84a39,metalness:.08,roughness:.78})
  const rugMat=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,metalness:.02,roughness:.96}),'wovenFabric',{normalScale:.45,roughness:1.0,tint:0x525c6c})
  const foliage=new T.MeshStandardMaterial({color:0x2e6f46,metalness:.05,roughness:.8})
  const glassTex=makeTowerGlassTexture()
  const curtainGlass=new T.MeshStandardMaterial({
    color:0x78b8e0,map:glassTex||undefined,emissive:0x1d4d6e,emissiveMap:glassTex||undefined,
    emissiveIntensity:.55,metalness:.78,roughness:.14
  })
  const glassPane=new T.MeshStandardMaterial({color:0x8ad0f8,metalness:.85,roughness:.08,transparent:true,opacity:.34})
  const cyanGlow=new T.MeshStandardMaterial({color:0x6cf2ff,emissive:0x38d8ff,emissiveIntensity:2.6})
  const redGlow=new T.MeshStandardMaterial({color:0xff3b2f,emissive:0xff2820,emissiveIntensity:2.8})
  const amberGlow=new T.MeshStandardMaterial({color:0xffb84d,emissive:0xff9822,emissiveIntensity:2.4})
  const warmGlow=new T.MeshStandardMaterial({color:0xffe4b8,emissive:0xffc168,emissiveIntensity:2.2})
  const snowMat=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,roughness:.86,metalness:.04}),'snow',{normalScale:.55,roughness:1.0,tint:0xf2f8ff})
  const glacierMat=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,roughness:.30,metalness:.18}),'glacierIce',{normalScale:.75,roughness:.9,tint:0xd2ecff})
  const iceMat=pbr.applyToMaterial(new T.MeshPhysicalMaterial({color:0xffffff,metalness:.20,roughness:.12,clearcoat:.9,clearcoatRoughness:.06}),'glacierIce',{normalScale:.6,roughness:.8,tint:0xb8e6ff})
  const mountainMat=pbr.applyToMaterial(new T.MeshStandardMaterial({color:0xffffff,roughness:.82,metalness:.08}),'snow',{normalScale:.48,roughness:1.0,tint:0xd8e8f6})
  const isSoftGl=!!scene.userData?.isSoftwareGl
  const plazaPoolReflector=createPlanarReflector({
    width:384,height:216,yLevel:1.63,maxDistance:190,updateHz:26,
    distortion:0.009,fresnelPower:2.8,baseColor:0x0a2e46,tintColor:0x9ee8ff,opacity:0.95,isSoftwareGl:isSoftGl
  })
  const penthouseFloorReflector=createPlanarReflector({
    width:384,height:216,yLevel:WORLD_LANDMARKS.penthouse.y+0.025,maxDistance:75,updateHz:24,
    distortion:0.0012,fresnelPower:3.4,baseColor:0x0c131d,tintColor:0xcfe8ff,opacity:0.30,isSoftwareGl:isSoftGl
  })
  const lakeReflector=createPlanarReflector({
    width:512,height:288,yLevel:1.69,maxDistance:320,updateHz:24,
    distortion:0.004,fresnelPower:3.2,baseColor:0x103652,tintColor:0xb8f2ff,opacity:0.86,isSoftwareGl:isSoftGl
  })
  const plazaPoolMeshes=[]
  const reflectorEntries=[]

  // =========================================================================
  // 1. FULL-HEIGHT STARK TOWER SKYSCRAPER (y = -5.5 -> 156 -> 204)
  // =========================================================================
  const ph=WORLD_LANDMARKS.penthouse
  const tower=new T.Group()
  tower.name='Stark Tower Monumental Skyscraper'
  tower.position.set(ph.x,0,ph.z)

  // Waterfront island podium & seawall anchored into the East River seabed
  const seabedBase=new T.Mesh(new T.BoxGeometry(68,7.0,68),darkMetal)
  seabedBase.position.y=-2.3
  const plazaDeck=new T.Mesh(new T.BoxGeometry(64,1.0,64),marbleLight)
  plazaDeck.position.y=0.7
  // Glowing waterfront perimeter edge strips
  for(const s of [-1,1]){
    const edgeZ=new T.Mesh(new T.BoxGeometry(64.4,.35,.4),cyanGlow)
    edgeZ.position.set(0,1.05,s*32.1)
    const edgeX=new T.Mesh(new T.BoxGeometry(.4,.35,64.4),cyanGlow)
    edgeX.position.set(s*32.1,1.05,0)
    tower.add(edgeZ,edgeX)
  }
  // Grand Walk-In Plaza Lobby Atrium Building (y = 1.2 -> 18.2, open entrance on South +Z!)
  const lobbyFloor=new T.Mesh(new T.BoxGeometry(49,.35,45),marbleLight)
  lobbyFloor.position.y=1.025;lobbyFloor.receiveShadow=true
  // Dark marble runner carpet & brass inlays from main south entrance to reception
  const lobbyRunner=new T.Mesh(new T.BoxGeometry(10.5,.04,36),marble)
  lobbyRunner.position.set(0,1.21,3)
  tower.add(lobbyFloor,lobbyRunner)
  for(const sx of [-5.4,5.4]){
    const runnerTrim=new T.Mesh(new T.BoxGeometry(.16,.05,36),cyanGlow)
    runnerTrim.position.set(sx,1.22,3)
    tower.add(runnerTrim)
  }
  for(let lz=-16;lz<=18;lz+=6.5){
    const brassStrip=new T.Mesh(new T.BoxGeometry(44,.03,.1),brassMat)
    brassStrip.position.set(0,1.21,lz)
    tower.add(brassStrip)
  }

  // Transparent perimeter glass curtain walls (North, East, West + South flanking open entry portal!)
  const lGlassN=new T.Mesh(new T.BoxGeometry(47.4,16.4,.28),glassPane)
  lGlassN.position.set(0,9.7,-21.8)
  const lGlassW=new T.Mesh(new T.BoxGeometry(.28,16.4,43.8),glassPane)
  lGlassW.position.set(-23.8,9.7,0)
  const lGlassE=new T.Mesh(new T.BoxGeometry(.28,16.4,43.8),glassPane)
  lGlassE.position.set(23.8,9.7,0)
  // South wall split around a grand 15m wide x 8.4m tall open entrance portal!
  const lGlassSL=new T.Mesh(new T.BoxGeometry(16.2,16.4,.28),glassPane)
  lGlassSL.position.set(-15.7,9.7,21.8)
  const lGlassSR=new T.Mesh(new T.BoxGeometry(16.2,16.4,.28),glassPane)
  lGlassSR.position.set(15.7,9.7,21.8)
  const lGlassSTop=new T.Mesh(new T.BoxGeometry(15.4,7.8,.28),glassPane)
  lGlassSTop.position.set(0,13.9,21.8)
  tower.add(lGlassN,lGlassW,lGlassE,lGlassSL,lGlassSR,lGlassSTop)

  // Architectural steel mullions & horizontal transom rings around the atrium
  for(let mx=-24;mx<=24;mx+=8){
    const mN=new T.Mesh(new T.BoxGeometry(.55,16.8,.7),steelLight)
    mN.position.set(mx,9.8,-21.8)
    tower.add(mN)
    if(Math.abs(mx)>7){
      const mS=new T.Mesh(new T.BoxGeometry(.55,16.8,.7),steelLight)
      mS.position.set(mx,9.8,21.8)
      tower.add(mS)
    }
  }
  for(let mz=-22;mz<=22;mz+=11){
    for(const sx of [-23.8,23.8]){
      const mEW=new T.Mesh(new T.BoxGeometry(.7,16.8,.55),steelLight)
      mEW.position.set(sx,9.8,mz)
      tower.add(mEW)
    }
  }
  for(const ty of [8.4,13.2]){
    for(const sz of [-21.8,21.8]){
      const tr=new T.Mesh(new T.BoxGeometry(48.2,.38,.45),steel)
      tr.position.set(0,ty,sz)
      tower.add(tr)
    }
    for(const sx of [-23.8,23.8]){
      const tr=new T.Mesh(new T.BoxGeometry(.45,.38,44.2),steel)
      tr.position.set(sx,ty,0)
      tower.add(tr)
    }
  }
  // 4 monumental exterior steel corner columns & diagonal V-buttresses
  for(const sx of [-1,1]){
    for(const sz of [-1,1]){
      const col=new T.Mesh(new T.BoxGeometry(2.6,17.2,2.6),steel)
      col.position.set(sx*23.8,9.8,sz*21.8)
      const colGlow=new T.Mesh(new T.BoxGeometry(.32,16.2,.32),cyanGlow)
      colGlow.position.set(sx*24.9,9.6,sz*22.9)
      tower.add(col,colGlow)
    }
  }

  // Grand entrance portal frame, sliding glass vestibule doors, canopy & exterior steps
  const doorJambL=new T.Mesh(new T.BoxGeometry(.85,8.6,1.1),brassMat);doorJambL.position.set(-7.6,5.6,21.8)
  const doorJambR=doorJambL.clone();doorJambR.position.x=7.6
  const doorHeader=new T.Mesh(new T.BoxGeometry(16.2,.85,1.2),steelLight);doorHeader.position.set(0,9.8,21.8)
  const lobbyCanopy=new T.Mesh(new T.BoxGeometry(24,1.0,10.5),steel)
  lobbyCanopy.position.set(0,8.9,26.8)
  const canopyRim=new T.Mesh(new T.BoxGeometry(24.2,.18,10.7),cyanGlow)
  canopyRim.position.set(0,8.42,26.8)
  const canopyDownA=new T.Mesh(new T.BoxGeometry(18,.08,1.2),warmGlow);canopyDownA.position.set(0,8.38,25.2)
  const canopyDownB=canopyDownA.clone();canopyDownB.position.z=28.8
  // Canopy diagonal tie-rods anchoring up into the facade
  for(const sx of [-9,9]){
    const rod=new T.Mesh(new T.CylinderGeometry(.12,.12,7.6,8),steelLight)
    rod.position.set(sx,11.9,25.4);rod.rotation.x=-.72
    tower.add(rod)
    const canopyCol=new T.Mesh(new T.CylinderGeometry(.42,.52,7.6,12),steelLight)
    canopyCol.position.set(sx,4.9,30.2)
    tower.add(canopyCol)
  }
  const lobbySignTex=makeStarkSignTexture()
  if(lobbySignTex){
    const lSign=new T.Mesh(new T.PlaneGeometry(14,2.8),new T.MeshBasicMaterial({map:lobbySignTex}))
    lSign.position.set(0,11.4,22.5)
    tower.add(lSign)
  }
  // Exterior granite approach steps & chrome bollards
  for(let si=0;si<3;si++){
    const stp=new T.Mesh(new T.BoxGeometry(22+si*2.2,.18,2.4),marbleLight)
    stp.position.set(0,1.28-si*.14,24.2+si*1.6)
    tower.add(stp)
  }
  for(let bx=-14;bx<=14;bx+=4){
    if(Math.abs(bx)<3)continue
    const bollard=new T.Mesh(new T.CylinderGeometry(.18,.22,1.1,10),steelLight)
    bollard.position.set(bx,1.75,30.8)
    const bCap=new T.Mesh(new T.CylinderGeometry(.16,.16,.12,10),cyanGlow)
    bCap.position.set(bx,2.32,30.8)
    tower.add(bollard,bCap)
  }
  tower.add(doorJambL,doorJambR,doorHeader,lobbyCanopy,canopyRim,canopyDownA,canopyDownB)

  // Podium crown slab + coffered ceiling + 3-tier sculptural Arc Halo chandelier
  const podiumCrown=new T.Mesh(new T.BoxGeometry(50.5,1.8,46.5),steelLight)
  podiumCrown.position.y=18.2
  const lobbyCeiling=new T.Mesh(new T.BoxGeometry(47.2,.3,43.2),darkMetal)
  lobbyCeiling.position.y=17.4
  tower.add(podiumCrown,lobbyCeiling)
  for(let rx=-18;rx<=18;rx+=9){
    const cRib=new T.Mesh(new T.BoxGeometry(.48,.55,42),steel)
    cRib.position.set(rx,17.0,0)
    tower.add(cRib)
  }
  for(const [rad,cy,mat] of [[6.2,13.6,cyanGlow],[4.4,12.1,warmGlow],[2.6,10.8,cyanGlow]]){
    const halo=new T.Mesh(new T.TorusGeometry(rad,.14,8,32),mat)
    halo.rotation.x=PI*.5;halo.position.set(0,cy,0)
    tower.add(halo)
  }

  // Curved Marble & Walnut Reception Desk (center atrium)
  const recDesk=new T.Group()
  recDesk.position.set(0,1.2,-2.5)
  const recBody=new T.Mesh(new T.BoxGeometry(9.6,1.18,2.2),walnut)
  recBody.position.y=.59
  const recTop=new T.Mesh(new T.BoxGeometry(10.0,.14,2.6),marbleLight)
  recTop.position.y=1.24
  const recCove=new T.Mesh(new T.BoxGeometry(9.2,.14,.08),cyanGlow)
  recCove.position.set(0,.98,1.14)
  const recGlobe=new T.Mesh(new T.OctahedronGeometry(.58,1),cyanGlow)
  recGlobe.position.set(0,2.25,0)
  const recRing=new T.Mesh(new T.TorusGeometry(.95,.045,8,24),brassMat)
  recRing.rotation.x=.7;recRing.position.set(0,2.25,0)
  for(const mx of [-3.0,3.0]){
    const mon=new T.Mesh(new T.BoxGeometry(1.4,.78,.06),cyanGlow)
    mon.position.set(mx,1.74,-.2);mon.rotation.y=mx<0?.22:-.22
    recDesk.add(mon)
  }
  recDesk.add(recBody,recTop,recCove,recGlobe,recRing)
  tower.add(recDesk)

  // Ground-Level Twin Glass Elevator Shaft & Boarding Pad (aligned directly beneath Penthouse elevator!)
  const gElev=new T.Group()
  gElev.position.set(-12.2,1.2,-9.5)
  const shaftFrame=new T.Mesh(new T.BoxGeometry(4.2,15.8,4.2),new T.MeshPhysicalMaterial({color:0x7ee4ff,transparent:true,opacity:.2,roughness:.08,metalness:.2,depthWrite:false}))
  shaftFrame.position.y=7.9
  for(const sx of [-2.05,2.05]){
    for(const sz of [-2.05,2.05]){
      const rail=new T.Mesh(new T.BoxGeometry(.22,15.8,.22),brassMat)
      rail.position.set(sx,7.9,sz)
      gElev.add(rail)
    }
  }
  const gElevRing=new T.Mesh(new T.TorusGeometry(1.85,.1,8,28),cyanGlow)
  gElevRing.rotation.x=PI*.5;gElevRing.position.y=.08
  const gElevHeader=new T.Mesh(new T.BoxGeometry(4.2,.55,.22),darkMetal)
  gElevHeader.position.set(0,3.6,2.15)
  const gElevLight=new T.Mesh(new T.BoxGeometry(3.4,.18,.08),cyanGlow)
  gElevLight.position.set(0,3.6,2.28)
  gElev.add(shaftFrame,gElevRing,gElevHeader,gElevLight)
  tower.add(gElev)
  // Secondary glass passenger shaft mirroring on East-North side
  const eElev=gElev.clone();eElev.position.set(12.2,1.2,-9.5)
  tower.add(eElev)

  // Executive Waiting Lounges (East & West wings) + Indoor Planter Trees + Feature Wall
  for(const side of [-1,1]){
    const lx=side*14.5
    const loungeRug=new T.Mesh(new T.BoxGeometry(7.2,.04,10.5),rugMat)
    loungeRug.position.set(lx,1.22,5.5)
    const sofaA=new T.Mesh(new T.BoxGeometry(4.6,.72,1.35),sofaFabric)
    sofaA.position.set(lx,1.6,1.8)
    const sofaBack=new T.Mesh(new T.BoxGeometry(4.6,.65,.28),leather)
    sofaBack.position.set(lx,2.1,1.25)
    const coffeeTbl=new T.Mesh(new T.BoxGeometry(2.8,.48,1.5),marble)
    coffeeTbl.position.set(lx,1.45,5.2)
    const coffeeTop=new T.Mesh(new T.BoxGeometry(2.95,.07,1.65),glassPane)
    coffeeTop.position.set(lx,1.73,5.2)
    const sofaB=new T.Mesh(new T.BoxGeometry(4.6,.72,1.35),sofaFabric)
    sofaB.position.set(lx,1.6,8.6)
    tower.add(loungeRug,sofaA,sofaBack,coffeeTbl,coffeeTop,sofaB)

    // Indoor architectural planter beds with sculpted multi-tier atrium trees
    for(const pz of [-15.5,14.5]){
      const planter=new T.Mesh(new T.CylinderGeometry(1.85,1.65,.78,12),marbleLight)
      planter.position.set(side*18.5,1.59,pz)
      const trunk=new T.Mesh(new T.CylinderGeometry(.22,.34,4.2,8),wood)
      trunk.position.set(side*18.5,3.75,pz)
      const canopy1=new T.Mesh(new T.DodecahedronGeometry(1.9,1),foliage)
      canopy1.position.set(side*18.5,6.05,pz)
      const canopy2=new T.Mesh(new T.DodecahedronGeometry(1.25,1),foliage)
      canopy2.position.set(side*18.5+.6,7.05,pz-.4)
      tower.add(planter,trunk,canopy1,canopy2)
    }

    // Outdoor plaza reflection pools flanking the front entrance (planar Fresnel reflector!)
    const poolFrame=new T.Mesh(new T.BoxGeometry(8.5,.38,5.4),marbleLight)
    poolFrame.position.set(side*17.5,1.38,27.0)
    const poolWater=new T.Mesh(new T.PlaneGeometry(7.7,4.6),plazaPoolReflector.material)
    poolWater.rotation.x=-PI/2
    poolWater.position.set(side*17.5,1.63,27.0)
    plazaPoolMeshes.push(poolWater)
    reflectorEntries.push({name:`plaza_pool_${side}`,reflector:plazaPoolReflector,mesh:poolWater,map:'city'})
    tower.add(poolFrame,poolWater)
  }
  // Soft additive volumetric skylight & arc-reactor god-ray cones inside Stark Plaza Lobby
  const lobbyShaftMat=new T.MeshBasicMaterial({color:0x7eeeff,transparent:true,opacity:.075,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  for(const [sx,sz,rxOff,rzOff] of [[0,0,0.16,0.08],[-10,4,0.18,-0.1],[10,4,-0.18,-0.08]]){
    const shaft=new T.Mesh(new T.ConeGeometry(5.6,17.2,18,1,true),lobbyShaftMat)
    shaft.position.set(sx,9.4,sz)
    shaft.rotation.set(rxOff,0,rzOff)
    tower.add(shaft)
  }
  // North atrium glowing Stark OS wall mural behind reception
  const lobbyScreenTex=makeStarkScreenTexture()
  if(lobbyScreenTex){
    const mural=new T.Mesh(new T.PlaneGeometry(18,7.6),new T.MeshBasicMaterial({map:lobbyScreenTex}))
    mural.position.set(0,7.2,-21.4)
    tower.add(mural)
  }
  tower.add(seabedBase,plazaDeck)

  // Tapered Main Skyscraper Shaft — 3 monumental stepped curtain-wall tiers (y = 18 -> 154)
  const tiers=[
    {y0:18,h:54,w:40,d:36},
    {y0:72,h:46,w:34,d:32},
    {y0:118,h:36,w:29,d:28}
  ]
  for(const t of tiers){
    const core=new T.Mesh(new T.BoxGeometry(t.w,t.h,t.d),curtainGlass)
    core.position.y=t.y0+t.h*.5
    core.castShadow=true;core.receiveShadow=true
    tower.add(core)

    // Illuminated horizontal floor/mechanical setback bands
    for(let y=t.y0;y<=t.y0+t.h;y+=12){
      const band=new T.Mesh(new T.BoxGeometry(t.w+1.1,1.0,t.d+1.1),steel)
      band.position.y=y
      tower.add(band)
    }
    const setbackTrim=new T.Mesh(new T.BoxGeometry(t.w+1.5,.5,t.d+1.5),cyanGlow)
    setbackTrim.position.y=t.y0+t.h-.4
    tower.add(setbackTrim)

    // Vertical corner steel piers & cyan vertical energy fins
    for(const sx of [-1,1]){
      for(const sz of [-1,1]){
        const pier=new T.Mesh(new T.BoxGeometry(2.2,t.h+.6,2.2),steelLight)
        pier.position.set(sx*t.w*.5,t.y0+t.h*.5,sz*t.d*.5)
        tower.add(pier)
      }
      const fin=new T.Mesh(new T.BoxGeometry(.7,t.h,1.2),cyanGlow)
      fin.position.set(sx*(t.w*.5+.65),t.y0+t.h*.5,-2)
      tower.add(fin)
    }

    // Diagonal exoskeleton X-bracing on north & south curtain walls
    const braceCount=Math.max(1,Math.floor(t.h/24))
    const bh=t.h/braceCount
    const bLen=Math.hypot(t.w,bh)
    const bAng=Math.atan2(t.w,bh)
    for(let bi=0;bi<braceCount;bi++){
      const by=t.y0+(bi+.5)*bh
      for(const sz of [-1,1]){
        for(const dir of [-1,1]){
          const brace=new T.Mesh(new T.BoxGeometry(.75,bLen,.75),steelLight)
          brace.position.set(0,by,sz*(t.d*.5+.45))
          brace.rotation.z=dir*bAng
          tower.add(brace)
        }
      }
    }
  }

  // Sculpted Structural Under-Cantilever supporting the Penthouse Deck
  const cantilever=new T.Mesh(new T.CylinderGeometry(20,14,4.2,8),darkMetal)
  cantilever.rotation.y=PI/8
  cantilever.position.y=ph.y-2.5
  tower.add(cantilever)

  // Illuminated "STARK" Emblem mounted on the upper skyscraper facade (south & north)
  const signTex=makeStarkSignTexture()
  if(signTex){
    const signMat=new T.MeshBasicMaterial({map:signTex})
    for(const sz of [-1,1]){
      const sign=new T.Mesh(new T.PlaneGeometry(18,4.4),signMat)
      sign.position.set(0,143.5,sz*14.6)
      if(sz<0)sign.rotation.y=PI
      tower.add(sign)
    }
  }

  // =========================================================================
  // 1b. LIVE-IN STARK TOWER PENTHOUSE INTERIOR (y = 156) & BALCONY RUNWAY
  // =========================================================================
  const penthouse=new T.Group()
  penthouse.position.set(0,ph.y,0)

  // Polished dark marble main deck (32m x 26m) + inlaid brass/marble grid + recessed cyan floor LED strips
  const deck=new T.Mesh(new T.BoxGeometry(32.5,1.2,26.5),marble)
  deck.position.set(0,-.6,-1.7)
  deck.receiveShadow=true
  penthouse.add(deck)
  // Planar Fresnel glossy marble reflection overlay across the Penthouse floor
  const phReflectMesh=new T.Mesh(new T.PlaneGeometry(31.4,24.8),penthouseFloorReflector.material)
  phReflectMesh.rotation.x=-PI/2
  phReflectMesh.position.set(0,0.025,-1.7)
  penthouse.add(phReflectMesh)
  reflectorEntries.push({name:'penthouse_floor',reflector:penthouseFloorReflector,mesh:phReflectMesh,map:'city'})
  for(const sx of [-10,0,10]){
    const led=new T.Mesh(new T.BoxGeometry(.16,.04,22.4),cyanGlow)
    led.position.set(sx,.02,-2)
    penthouse.add(led)
  }
  for(let iz=-12;iz<=8;iz+=5){
    const inlay=new T.Mesh(new T.BoxGeometry(28,.02,.08),brassMat)
    inlay.position.set(0,.015,iz)
    penthouse.add(inlay)
  }
  // Woven lounge rug framing the living area
  const rug=new T.Mesh(new T.BoxGeometry(8.8,.04,7.4),rugMat)
  rug.position.set(-9.4,.02,-4.0)
  const rugBorder=new T.Mesh(new T.BoxGeometry(9.05,.03,7.65),brassMat)
  rugBorder.position.set(-9.4,.014,-4.0)
  penthouse.add(rugBorder,rug)

  // Panoramic wraparound slanted glass curtain walls (North, East, West — South opens to Launch Balcony!)
  const wallN=new T.Mesh(new T.BoxGeometry(31.8,7.8,.28),glassPane)
  wallN.position.set(0,3.9,-14.6)
  const wallW=new T.Mesh(new T.BoxGeometry(.28,7.8,24),glassPane)
  wallW.position.set(-15.9,3.9,-2.6)
  const wallE=new T.Mesh(new T.BoxGeometry(.28,7.8,24),glassPane)
  wallE.position.set(15.9,3.9,-2.6)
  penthouse.add(wallN,wallW,wallE)

  // Architectural steel mullions around the glass pavilion
  for(let mx=-15;mx<=15;mx+=5){
    const m=new T.Mesh(new T.BoxGeometry(.35,8.2,.45),steel)
    m.position.set(mx,4.1,-14.6)
    penthouse.add(m)
  }
  for(let mz=-14;mz<=9;mz+=5.75){
    for(const sx of [-15.9,15.9]){
      const m=new T.Mesh(new T.BoxGeometry(.45,8.2,.35),steel)
      m.position.set(sx,4.1,mz)
      penthouse.add(m)
    }
  }

  // Cantilevered Steel Roof + Cove-lit Coffered Ceiling Ribs + Overhead Arc Halo
  const roof=new T.Mesh(new T.BoxGeometry(35,1.1,26),steel)
  roof.position.set(0,8.2,-2.2)
  penthouse.add(roof)
  for(let rxOff=-12;rxOff<=12;rxOff+=6){
    const rib=new T.Mesh(new T.BoxGeometry(.6,.65,24),darkMetal)
    rib.position.set(rxOff,7.4,-2.2)
    penthouse.add(rib)
  }
  for(const cz of [-13.5,9.0]){
    const cove=new T.Mesh(new T.BoxGeometry(31,.12,.22),warmGlow)
    cove.position.set(0,7.52,cz)
    penthouse.add(cove)
  }
  const ceilingHalo=new T.Mesh(new T.TorusGeometry(6.8,.22,8,32),cyanGlow)
  ceilingHalo.rotation.x=PI/2
  ceilingHalo.position.set(0,7.55,-3.5)
  penthouse.add(ceilingHalo)

  // Slanted Iconic Crown & Communications Spire rising above the Penthouse (y = 164 -> 204)
  const upperCore=new T.Mesh(new T.BoxGeometry(20,9,14),steelLight)
  upperCore.position.set(0,12.8,-9.5)
  const crownSlope=new T.Mesh(new T.BoxGeometry(22,2.2,24),steel)
  crownSlope.position.set(0,17.2,-5.5)
  crownSlope.rotation.x=.32
  const spireRing=new T.Mesh(new T.TorusGeometry(5.6,.32,10,28),cyanGlow)
  spireRing.rotation.x=PI/2
  spireRing.position.set(0,19.2,-4)
  const spireMast=new T.Mesh(new T.CylinderGeometry(.22,1.1,26,10),steelLight)
  spireMast.position.set(0,31,-11)
  const spireBeacon=new T.Mesh(new T.SphereGeometry(.65,12,10),cyanGlow)
  spireBeacon.position.set(0,44.2,-11)
  // Soft additive volumetric halo shaft beaming up from Stark Tower's Arc Spire
  const spireShaftMat=new T.MeshBasicMaterial({color:0x5cecff,transparent:true,opacity:.09,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  const spireShaft=new T.Mesh(new T.ConeGeometry(8.5,52,20,1,true),spireShaftMat)
  spireShaft.rotation.x=PI
  spireShaft.position.set(0,46,-4)
  penthouse.add(upperCore,crownSlope,spireRing,spireMast,spireBeacon,spireShaft)

  // Centerpiece Interactive Rotating Holographic Arc Reactor Table [E]
  const holoGroup=new T.Group()
  holoGroup.position.set(0,0,-3.5)
  const holoPlinth=new T.Mesh(new T.CylinderGeometry(2.4,2.75,.18,24),marbleLight)
  holoPlinth.position.y=.09
  const holoBase=new T.Mesh(new T.CylinderGeometry(2.0,2.3,.85,18),darkMetal)
  holoBase.position.y=.52
  const holoTableTop=new T.Mesh(new T.CylinderGeometry(2.45,2.4,.12,24),glassPane)
  holoTableTop.position.y=.96
  const holoRim=new T.Mesh(new T.TorusGeometry(2.42,.07,8,28),cyanGlow)
  holoRim.rotation.x=PI/2;holoRim.position.y=.96
  const holoBrassCollar=new T.Mesh(new T.TorusGeometry(2.12,.06,6,24),brassMat)
  holoBrassCollar.rotation.x=PI/2;holoBrassCollar.position.y=.62
  for(let f=0;f<6;f++){
    const a=f*PI/3
    const fin=new T.Mesh(new T.BoxGeometry(.18,.7,.52),steelLight)
    fin.position.set(cos(a)*2.05,.46,sin(a)*2.05)
    fin.rotation.y=-a
    holoGroup.add(fin)
  }
  const holoOrb=new T.Mesh(new T.OctahedronGeometry(.88,1),cyanGlow)
  holoOrb.position.set(0,2.25,-3.5)
  const holoOrbitRing=new T.Mesh(new T.TorusGeometry(1.55,.055,8,28),cyanGlow)
  holoOrbitRing.position.set(0,2.25,-3.5)
  const holoOrbitRing2=new T.Mesh(new T.TorusGeometry(1.92,.04,8,28),amberGlow)
  holoOrbitRing2.position.set(0,2.25,-3.5)
  holoGroup.add(holoPlinth,holoBase,holoTableTop,holoRim,holoBrassCollar)
  penthouse.add(holoGroup,holoOrb,holoOrbitRing,holoOrbitRing2)

  // Curved Backlit Lounge Bar, Bottles, Espresso Station & Articulated Stools (East Wing) [E]
  const barGroup=new T.Group()
  barGroup.position.set(10.5,0,-4.5)
  const bar=new T.Mesh(new T.BoxGeometry(2.1,1.12,9.2),walnut)
  bar.position.y=.56
  const barTop=new T.Mesh(new T.BoxGeometry(2.45,.14,9.5),marbleLight)
  barTop.position.y=1.18
  const barGlow=new T.Mesh(new T.BoxGeometry(.08,.18,8.9),amberGlow)
  barGlow.position.set(-1.08,.96,0)
  const footrail=new T.Mesh(new T.CylinderGeometry(.045,.045,8.8,8),brassMat)
  footrail.rotation.x=PI/2;footrail.position.set(-1.26,.22,0)
  barGroup.add(bar,barTop,barGlow,footrail)
  // Floating backlit bottle shelves behind the bar
  for(const sy of [2.15,3.05]){
    const shelf=new T.Mesh(new T.BoxGeometry(.55,.08,7.4),glassPane)
    shelf.position.set(2.35,sy,0)
    const shelfStrip=new T.Mesh(new T.BoxGeometry(.08,.06,7.2),warmGlow)
    shelfStrip.position.set(2.58,sy-.04,0)
    barGroup.add(shelf,shelfStrip)
    for(let bi=0;bi<8;bi++){
      const bz=-3.1+bi*.88
      const bMat=bi%3===0?amberGlow:bi%2===0?brassMat:glassPane
      const bottle=new T.Mesh(new T.CylinderGeometry(.09,.12,.42+(bi%2)*.14,8),bMat)
      bottle.position.set(2.32,sy+.28,bz)
      barGroup.add(bottle)
    }
  }
  // Espresso machine & crystal decanter on the bar counter
  const espresso=new T.Mesh(new T.BoxGeometry(.58,.52,.72),steelLight)
  espresso.position.set(.2,1.51,-3.1)
  const espressoAccent=new T.Mesh(new T.BoxGeometry(.6,.08,.12),amberGlow)
  espressoAccent.position.set(.2,1.62,-2.72)
  const decanter=new T.Mesh(new T.CylinderGeometry(.11,.17,.36,10),amberGlow)
  decanter.position.set(-.3,1.42,.8)
  barGroup.add(espresso,espressoAccent,decanter)
  for(const [px,pz] of [[8.5,-1.5],[12.5,-1.5],[10.5,2.0]]){
    const cord=new T.Mesh(new T.CylinderGeometry(.018,.018,3.2,6),brassMat)
    cord.position.set(px-10.5,6.1,pz+4.5)
    const shade=new T.Mesh(new T.ConeGeometry(.42,.36,12,1,true),brassMat)
    shade.position.set(px-10.5,4.45,pz+4.5)
    const bulb=new T.Mesh(new T.SphereGeometry(.14,8,8),warmGlow)
    bulb.position.set(px-10.5,4.35,pz+4.5)
    barGroup.add(cord,shade,bulb)
  }
  // 4 articulated leather/chrome stools with backrests
  for(let sz=-3.1;sz<=3.1;sz+=2.06){
    const stoolPed=new T.Mesh(new T.CylinderGeometry(.07,.28,.78,10),steelLight)
    stoolPed.position.set(-1.9,.39,sz)
    const stoolSeat=new T.Mesh(new T.CylinderGeometry(.32,.30,.12,12),leather)
    stoolSeat.position.set(-1.9,.82,sz)
    const stoolBack=new T.Mesh(new T.BoxGeometry(.09,.36,.52),leather)
    stoolBack.position.set(-2.22,1.08,sz)
    const stoolRing=new T.Mesh(new T.TorusGeometry(.18,.025,6,14),brassMat)
    stoolRing.rotation.x=PI/2;stoolRing.position.set(-1.9,.28,sz)
    barGroup.add(stoolPed,stoolSeat,stoolBack,stoolRing)
  }
  penthouse.add(barGroup)

  // Luxury Living Lounge: Multi-Cushion L-Sectional, Fireplace Hearth, Coffee Table & StarkOS Display
  const sofaBaseA=new T.Mesh(new T.BoxGeometry(6.8,.42,1.5),walnut)
  sofaBaseA.position.set(-9.5,.21,-6.5)
  const sofaABack=new T.Mesh(new T.BoxGeometry(6.8,1.08,.36),sofaFabric)
  sofaABack.position.set(-9.5,.72,-7.15)
  const sofaBaseB=new T.Mesh(new T.BoxGeometry(1.5,.42,5.6),walnut)
  sofaBaseB.position.set(-12.2,.21,-3.6)
  const sofaBBack=new T.Mesh(new T.BoxGeometry(.36,1.08,5.6),sofaFabric)
  sofaBBack.position.set(-12.82,.72,-3.6)
  const armEnd=new T.Mesh(new T.BoxGeometry(.34,.78,1.5),sofaFabric)
  armEnd.position.set(-6.05,.52,-6.5)
  penthouse.add(sofaBaseA,sofaABack,sofaBaseB,sofaBBack,armEnd)
  for(let cx=-11.2;cx<=-7.2;cx+=2.0){
    const cush=new T.Mesh(new T.BoxGeometry(1.88,.24,1.26),sofaFabric)
    cush.position.set(cx,.52,-6.42)
    const pil=new T.Mesh(new T.BoxGeometry(.52,.42,.18),cx===-9.2?pillowAccent:marbleLight)
    pil.position.set(cx+.45,.82,-6.82)
    pil.rotation.x=-.22
    penthouse.add(cush,pil)
  }
  for(let cz=-4.8;cz<=-1.6;cz+=1.6){
    const cushB=new T.Mesh(new T.BoxGeometry(1.26,.24,1.48),sofaFabric)
    cushB.position.set(-12.12,.52,cz)
    penthouse.add(cushB)
  }
  // Walnut & glass coffee table with art books and metallic tray
  const tableBase=new T.Mesh(new T.BoxGeometry(3.2,.22,1.65),walnut)
  tableBase.position.set(-9.1,.11,-3.6)
  const coffeeTable=new T.Mesh(new T.BoxGeometry(3.6,.08,1.95),glassPane)
  coffeeTable.position.set(-9.1,.46,-3.6)
  const artBook=new T.Mesh(new T.BoxGeometry(.58,.08,.44),pillowAccent)
  artBook.position.set(-9.8,.54,-3.5)
  const tray=new T.Mesh(new T.CylinderGeometry(.32,.30,.04,12),brassMat)
  tray.position.set(-8.4,.52,-3.65)
  penthouse.add(tableBase,coffeeTable,artBook,tray)

  // Cantilevered Stone Fireplace Hearth with Animated Ember Glow (West Wall)
  const hearth=new T.Mesh(new T.BoxGeometry(1.1,.8,4.6),darkMetal)
  hearth.position.set(-14.7,.4,-3.6)
  const hearthHood=new T.Mesh(new T.BoxGeometry(.95,4.2,3.4),steel)
  hearthHood.position.set(-14.8,3.6,-3.6)
  const fireEmber=new T.Mesh(new T.BoxGeometry(.35,.22,2.8),amberGlow)
  fireEmber.position.set(-14.3,.92,-3.6)
  penthouse.add(hearth,hearthHood,fireEmber)

  // Curved StarkOS Wall Display above North Center
  const screenTex=makeStarkScreenTexture()
  const screenFrame=new T.Mesh(new T.BoxGeometry(7.2,3.2,.22),darkMetal)
  screenFrame.position.set(0,4.8,-14.2)
  const screenMat=screenTex
    ?new T.MeshBasicMaterial({map:screenTex})
    :cyanGlow
  const screenFace=new T.Mesh(new T.PlaneGeometry(6.7,2.75),screenMat)
  screenFace.position.set(0,4.8,-14.07)
  penthouse.add(screenFrame,screenFace)

  // Executive Command Desk (South-West overlooking Manhattan) [E]
  const deskGroup=new T.Group()
  deskGroup.position.set(-8.5,0,4.2)
  const deskTop=new T.Mesh(new T.BoxGeometry(4.2,.14,1.65),walnut)
  deskTop.position.y=.92
  for(const sx of [-1.8,1.8]){
    const leg=new T.Mesh(new T.BoxGeometry(.18,.9,1.35),darkMetal)
    leg.position.set(sx,.45,0)
    deskGroup.add(leg)
  }
  const monL=new T.Mesh(new T.BoxGeometry(1.15,.68,.06),screenMat)
  monL.position.set(-.65,1.42,-.42);monL.rotation.y=.18
  const monR=new T.Mesh(new T.BoxGeometry(1.15,.68,.06),screenMat)
  monR.position.set(.65,1.42,-.42);monR.rotation.y=-.18
  const chairBase=new T.Mesh(new T.CylinderGeometry(.08,.34,.52,10),steelLight)
  chairBase.position.set(0,.26,1.05)
  const chairSeat=new T.Mesh(new T.BoxGeometry(.72,.14,.68),leather)
  chairSeat.position.set(0,.58,1.05)
  const chairBack=new T.Mesh(new T.BoxGeometry(.68,.92,.14),leather)
  chairBack.position.set(0,1.08,1.35)
  const deskLamp=new T.Mesh(new T.CylinderGeometry(.08,.12,.45,8),brassMat)
  deskLamp.position.set(1.65,1.18,.28)
  const lampShade=new T.Mesh(new T.SphereGeometry(.14,8,8),warmGlow)
  lampShade.position.set(1.65,1.46,.28)
  deskGroup.add(deskTop,monL,monR,chairBase,chairSeat,chairBack,deskLamp,lampShade)
  penthouse.add(deskGroup)

  // Hall of Armor Display Bays along the North Panoramic Wall with REAL Suit Statues!
  const hallSuitIds=[2,27,30,37]
  const bayXs=[-9.5,-5.5,5.5,9.5]
  for(let bi=0;bi<bayXs.length;bi++){
    const bx=bayXs[bi]
    const bayPad=new T.Mesh(new T.CylinderGeometry(1.18,1.3,.28,16),darkMetal)
    bayPad.position.set(bx,.14,-12.5)
    const bayGlow=new T.Mesh(new T.TorusGeometry(1.06,.05,6,20),cyanGlow)
    bayGlow.rotation.x=PI/2;bayGlow.position.set(bx,.29,-12.5)
    const bayArch=new T.Mesh(new T.BoxGeometry(.25,3.4,.4),steel)
    bayArch.position.set(bx-1.12,1.8,-13.15)
    const bayArch2=bayArch.clone();bayArch2.position.x=bx+1.12
    const bayCap=new T.Mesh(new T.BoxGeometry(2.5,.24,.52),darkMetal)
    bayCap.position.set(bx,3.55,-13.15)
    penthouse.add(bayPad,bayGlow,bayArch,bayArch2,bayCap)
    const suitModel=statue?.(hallSuitIds[bi])
    if(suitModel){
      suitModel.position.set(bx,.28,-12.5)
      suitModel.scale.setScalar(.96)
      penthouse.add(suitModel)
    }else{
      const holoBust=new T.Mesh(new T.CylinderGeometry(.32,.46,1.65,10),glassPane)
      holoBust.position.set(bx,1.15,-12.5)
      const holoHead=new T.Mesh(new T.SphereGeometry(.24,10,10),cyanGlow)
      holoHead.position.set(bx,2.2,-12.5)
      penthouse.add(holoBust,holoHead)
    }
  }

  // Indoor architectural planters with lush trees
  for(const [px,pz] of [[-14,-12],[14,-12],[-14,7],[14,7]]){
    const pot=new T.Mesh(new T.CylinderGeometry(.85,.7,.95,12),darkMetal)
    pot.position.set(px,.48,pz)
    const trunk=new T.Mesh(new T.CylinderGeometry(.14,.18,2.2,8),wood)
    trunk.position.set(px,1.8,pz)
    const canopy=new T.Mesh(new T.DodecahedronGeometry(1.15,1),foliage)
    canopy.position.set(px,3.2,pz)
    penthouse.add(pot,trunk,canopy)
  }

  // Cantilevered South Launch Balcony Runway (extends z = 11 -> 22.5)
  const balcony=new T.Mesh(new T.BoxGeometry(12.2,.95,12.2),darkMetal)
  balcony.position.set(0,-.48,16.6)
  balcony.receiveShadow=true
  const balconyTrim=new T.Mesh(new T.BoxGeometry(12.6,.22,12.4),steelLight)
  balconyTrim.position.set(0,-.08,16.6)
  penthouse.add(balcony,balconyTrim)
  // Glass safety rails on sides of the launch runway (front south end stays open for diving off!)
  for(const s of [-1,1]){
    const rail=new T.Mesh(new T.BoxGeometry(.16,1.15,11.6),glassPane)
    rail.position.set(s*5.95,.62,16.5)
    const cap=new T.Mesh(new T.BoxGeometry(.22,.1,11.8),steelLight)
    cap.position.set(s*5.95,1.22,16.5)
    penthouse.add(rail,cap)
  }
  // Animated Chasing Launch Chevron Guide Strips leading straight to the south edge
  const runwayChevrons=[]
  for(let i=0;i<5;i++){
    const z=12.0+i*2.2
    const cMat=new T.MeshStandardMaterial({
      color:i>=3?0xffb84d:0x6cf2ff,
      emissive:i>=3?0xff9822:0x38d8ff,
      emissiveIntensity:2.2
    })
    runwayChevrons.push(cMat)
    for(const s of [-1,1]){
      const strip=new T.Mesh(new T.BoxGeometry(.28,.07,1.4),cMat)
      strip.position.set(s*3.8,.05,z)
      penthouse.add(strip)
      const chev=new T.Mesh(new T.BoxGeometry(1.6,.06,.24),cMat)
      chev.position.set(s*.65,.04,z)
      chev.rotation.y=s*.52
      penthouse.add(chev)
    }
  }
  // Launch Portal Gantry framing the balcony exit
  for(const s of [-1,1]){
    const pylon=new T.Mesh(new T.BoxGeometry(.85,5.8,1.1),steelLight)
    pylon.position.set(s*5.6,2.9,11.4)
    const pLight=new T.Mesh(new T.BoxGeometry(.22,4.8,.22),cyanGlow)
    pLight.position.set(s*5.12,2.9,11.4)
    penthouse.add(pylon,pLight)
  }
  const gantryHeader=new T.Mesh(new T.BoxGeometry(12.2,.8,1.2),steel)
  gantryHeader.position.set(0,5.8,11.4)
  penthouse.add(gantryHeader)

  tower.add(penthouse)
  cityGroup.add(tower)

  // =========================================================================
  // 2. ROXXON ENERGY COMPLEX & COASTAL REFINERY (4 turrets + Power Core)
  // =========================================================================
  const rx=WORLD_LANDMARKS.roxxon
  const roxxon=new T.Group()
  roxxon.position.set(rx.x,rx.y,rx.z)

  const pad=new T.Mesh(new T.CylinderGeometry(52,54,2.4,24),darkMetal)
  pad.position.y=-1.2
  const hq=new T.Mesh(new T.BoxGeometry(26,38,22),steel)
  hq.position.set(0,19,-14)
  const roxxonBand=new T.Mesh(new T.BoxGeometry(26.6,2.2,22.6),redGlow)
  roxxonBand.position.set(0,34,-14)
  for(const sx of [-24,-15,18,27]){
    const silo=new T.Mesh(new T.CylinderGeometry(4.2,4.4,16,14),steel)
    silo.position.set(sx,8,10)
    const ring=new T.Mesh(new T.TorusGeometry(4.35,.22,6,16),amberGlow)
    ring.rotation.x=PI/2;ring.position.set(sx,13.5,10)
    roxxon.add(silo,ring)
  }
  const radarMast=new T.Group()
  radarMast.position.set(0,41,-14)
  const dish=new T.Mesh(new T.ConeGeometry(4.8,2.2,14,1,true),steel)
  dish.rotation.x=PI/3
  radarMast.add(dish)

  const corePos=new V(rx.x,rx.y+6.5,rx.z+12)
  const coreCage=new T.Mesh(new T.OctahedronGeometry(4.2,1),redGlow)
  coreCage.position.set(0,6.5,12)
  const coreRing=new T.Mesh(new T.TorusGeometry(5.6,.3,8,24),amberGlow)
  coreRing.position.set(0,6.5,12)
  roxxon.add(pad,hq,roxxonBand,radarMast,coreCage,coreRing)

  const turrets=[]
  const turretOffsets=[[-30,10,-26],[30,10,-26],[-32,8,24],[32,8,24]]
  for(let i=0;i<turretOffsets.length;i++){
    const [tx,ty,tz]=turretOffsets[i]
    const tg=new T.Group()
    tg.position.set(tx,ty,tz)
    const base=new T.Mesh(new T.CylinderGeometry(2.1,2.6,3.4,10),darkMetal)
    const head=new T.Mesh(new T.BoxGeometry(2.4,1.6,3.2),steel)
    head.position.y=2.2
    const barrel=new T.Mesh(new T.CylinderGeometry(.22,.22,3.4,8),redGlow)
    barrel.rotation.x=PI/2;barrel.position.set(0,2.2,2.1)
    tg.add(base,head,barrel)
    roxxon.add(tg)
    turrets.push({
      id:`roxxon_turret_${i}`,
      mesh:tg,
      pos:new V(rx.x+tx,rx.y+ty+2.2,rx.z+tz),
      hp:140,maxHp:140,alive:true,cd:1.2+i*.35,radius:3.2
    })
  }
  const powerCore={
    pos:corePos,mesh:coreCage,ring:coreRing,hp:360,maxHp:360,alive:true,radius:5.4
  }
  cityGroup.add(roxxon)

  // =========================================================================
  // 3. STANDALONE ARCTIC SNOW OUTPOST MAP (centered at 0,0 — excluded from city!)
  // =========================================================================
  // Sculpted snow terrain mesh
  const terrSize=1080,terrSeg=72
  const terrGeo=new T.PlaneGeometry(terrSize,terrSize,terrSeg,terrSeg)
  terrGeo.rotateX(-PI/2)
  const tPos=terrGeo.attributes.position
  for(let i=0;i<tPos.count;i++){
    const x=tPos.getX(i),z=tPos.getZ(i)
    tPos.setY(i,arcticTerrainHeight(x,z))
  }
  terrGeo.computeVertexNormals()
  const arcticTerrain=new T.Mesh(terrGeo,snowMat)
  arcticTerrain.receiveShadow=true
  arcticMapGroup.add(arcticTerrain)

  // Reflective frozen lake surface (base glacier bed + Fresnel planar reflection sheet)
  const frozenLake=new T.Mesh(new T.CylinderGeometry(68,70,.35,36),iceMat)
  frozenLake.position.set(82,1.5,72)
  frozenLake.receiveShadow=true
  const frozenLakeRef=new T.Mesh(new T.CircleGeometry(67.2,36),lakeReflector.material)
  frozenLakeRef.rotation.x=-PI/2
  frozenLakeRef.position.set(82,1.70,72)
  arcticMapGroup.add(frozenLake,frozenLakeRef)
  reflectorEntries.push({name:'arctic_frozen_lake',reflector:lakeReflector,mesh:frozenLakeRef,map:'arctic'})

  // Continuous jagged alpine peak ring around perimeter (deeply seated into terrain)
  for(let i=0;i<22;i++){
    const a=(i/22)*PI*2+(i%3)*.06
    const dist=355+(i%2)*48
    const pH=135+(i%4)*34
    const pR=72+(i%3)*22
    const px=cos(a)*dist,pz=sin(a)*dist
    const peak=new T.Mesh(new T.ConeGeometry(pR,pH,7),mountainMat)
    peak.position.set(px,arcticTerrainHeight(px,pz)+pH*.34-12,pz)
    peak.rotation.y=a*1.7
    arcticMapGroup.add(peak)
  }

  // Glacier cliffs & glowing cryo spires (firmly rooted into snow slopes)
  for(let i=0;i<16;i++){
    const a=(i/16)*PI*2+.18
    const dist=130+(i%3)*46
    const spireH=20+(i%4)*10
    const sx=cos(a)*dist,sz=sin(a)*dist
    const spire=new T.Mesh(new T.ConeGeometry(3.8+(i%2)*1.6,spireH,5),glacierMat)
    spire.position.set(sx,arcticTerrainHeight(sx,sz)+spireH*.32-2.0,sz)
    spire.rotation.z=(i%2?1:-1)*.18
    arcticMapGroup.add(spire)
  }

  // Roxxon Arctic Radar Research Base (at x:0, z:-28, y:3.25)
  const baseGroup=new T.Group()
  baseGroup.position.set(0,3.25,-28)

  const baseApron=new T.Mesh(new T.CylinderGeometry(52,58,6.0,28),darkMetal)
  baseApron.position.y=-2.9
  baseGroup.add(baseApron)

  // Main insulated hangar
  const hangar=new T.Mesh(new T.BoxGeometry(34,13,20),steel)
  hangar.position.set(-6,6.5,-16)
  const hangarDoor=new T.Mesh(new T.BoxGeometry(16,9.5,.4),darkMetal)
  hangarDoor.position.set(-6,4.8,-5.9)
  const hangarBand=new T.Mesh(new T.BoxGeometry(34.4,1.2,20.4),amberGlow)
  hangarBand.position.set(-6,12.2,-16)
  baseGroup.add(hangar,hangarDoor,hangarBand)

  // Helipad with glowing beacons
  const helipad=new T.Mesh(new T.CylinderGeometry(12,12.6,.4,24),darkMetal)
  helipad.position.set(22,.2,8)
  const heliRing=new T.Mesh(new T.TorusGeometry(9.6,.22,6,28),amberGlow)
  heliRing.rotation.x=PI/2;heliRing.position.set(22,.45,8)
  baseGroup.add(helipad,heliRing)
  for(let b=0;b<8;b++){
    const ba=(b/8)*PI*2
    const bl=new T.Mesh(new T.CylinderGeometry(.35,.35,.6,8),cyanGlow)
    bl.position.set(22+cos(ba)*11.5,.45,8+sin(ba)*11.5)
    baseGroup.add(bl)
  }

  // Twin Radar Domes & Comms Mast
  for(const [dx,dz,rad] of [[-26,-6,11],[18,-22,7.5]]){
    const plinth=new T.Mesh(new T.CylinderGeometry(rad*.92,rad,4,16),darkMetal)
    plinth.position.set(dx,2,dz)
    const dome=new T.Mesh(new T.SphereGeometry(rad,18,12,0,PI*2,0,PI*.52),marbleLight)
    dome.position.set(dx,4,dz)
    baseGroup.add(plinth,dome)
  }
  const commsMast=new T.Mesh(new T.CylinderGeometry(.45,1.2,34,8),steelLight)
  commsMast.position.set(-26,22,-6)
  const outpostBeacon=new T.Mesh(new T.SphereGeometry(.85,12,10),cyanGlow)
  outpostBeacon.position.set(-26,39.5,-6)
  baseGroup.add(commsMast,outpostBeacon)

  // Fuel tanks & exterior floodlight towers
  for(const fxOff of [-32,-23,-14]){
    const tank=new T.Mesh(new T.CylinderGeometry(2.6,2.8,9,14),steelLight)
    tank.position.set(fxOff,4.5,14)
    const band=new T.Mesh(new T.TorusGeometry(2.7,.14,6,14),redGlow)
    band.rotation.x=PI/2;band.position.set(fxOff,6.5,14)
    baseGroup.add(tank,band)
  }
  for(const [lx,lz] of [[-40,26],[40,26],[0,-44]]){
    const pole=new T.Mesh(new T.CylinderGeometry(.3,.45,18,8),darkMetal)
    pole.position.set(lx,9,lz)
    const lamp=new T.Mesh(new T.BoxGeometry(2.2,.8,1.1),cyanGlow)
    lamp.position.set(lx,18,lz)
    baseGroup.add(pole,lamp)
  }
  arcticMapGroup.add(baseGroup)

  // Aurora Borealis waving sky ribbons
  const auroraRibbons=[]
  const auroraMatG=new T.MeshBasicMaterial({color:0x4cffbe,transparent:true,opacity:.32,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false})
  const auroraMatB=new T.MeshBasicMaterial({color:0x5cecff,transparent:true,opacity:.26,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false})
  for(let r=0;r<3;r++){
    const ribGeo=new T.PlaneGeometry(580,82,14,1)
    const rib=new T.Mesh(ribGeo,r%2?auroraMatB:auroraMatG)
    rib.position.set((r-1)*140,210+r*22,-240-r*45)
    rib.rotation.y=(r-1)*.32
    rib.userData.baseX=rib.position.x
    arcticMapGroup.add(rib)
    auroraRibbons.push(rib)
  }

  // Falling blizzard snow particle field
  const snowCount=620
  const snowPositions=new Float32Array(snowCount*3)
  for(let i=0;i<snowCount;i++){
    snowPositions[i*3]=(Math.random()-.5)*460
    snowPositions[i*3+1]=4+Math.random()*135
    snowPositions[i*3+2]=(Math.random()-.5)*460
  }
  const snowGeo=new T.BufferGeometry()
  snowGeo.setAttribute('position',new T.BufferAttribute(snowPositions,3))
  const snowField=new T.Points(snowGeo,new T.PointsMaterial({color:0xffffff,size:1.4,transparent:true,opacity:.84}))
  arcticMapGroup.add(snowField)

  // =========================================================================
  // 4. HIGH-ALTITUDE STRATOSPHERE (Veronica Orbital Satellite + Starfield)
  // =========================================================================
  const veronicaSat=new T.Group()
  veronicaSat.name='Veronica Orbital Satellite'
  veronicaSat.position.set(160,WORLD_LANDMARKS.stratosphere.satelliteY,-140)
  const satCore=new T.Mesh(new T.CylinderGeometry(4.5,5.2,14,12),steel)
  const satGlow=new T.Mesh(new T.TorusGeometry(6.2,.45,8,20),cyanGlow)
  satGlow.rotation.x=PI/2
  const panelGeo=new T.BoxGeometry(28,.4,7.5)
  const wingL=new T.Mesh(panelGeo,glassPane);wingL.position.x=-19
  const wingR=new T.Mesh(panelGeo,glassPane);wingR.position.x=19
  veronicaSat.add(satCore,satGlow,wingL,wingR)
  root.add(veronicaSat)

  // Starfield dome visible above 240 m
  const starCount=360
  const starPos=new Float32Array(starCount*3)
  for(let i=0;i<starCount;i++){
    const th=Math.random()*PI*2,phi=Math.random()*PI*.45
    const r=1400
    starPos[i*3]=r*Math.sin(phi)*cos(th)
    starPos[i*3+1]=340+r*Math.cos(phi)*.6
    starPos[i*3+2]=r*Math.sin(phi)*sin(th)
  }
  const starGeo=new T.BufferGeometry()
  starGeo.setAttribute('position',new T.BufferAttribute(starPos,3))
  const starMat=new T.PointsMaterial({color:0xeaf6ff,size:3.6,transparent:true,opacity:0,depthWrite:false})
  const stars=new T.Points(starGeo,starMat)
  root.add(stars)

  // =========================================================================
  // 5. HEROIC SET-PIECE: MERIDIAN TURBINE RESCUE BEACON
  // =========================================================================
  const turb=WORLD_LANDMARKS.turbine
  const turbineGroup=new T.Group()
  turbineGroup.position.set(turb.x,turb.y,turb.z)
  const turbRing=new T.Mesh(new T.TorusGeometry(14,1.2,10,24),steel)
  turbRing.rotation.x=PI/2
  const turbRotor=new T.Group()
  for(let b=0;b<4;b++){
    const blade=new T.Mesh(new T.BoxGeometry(24,.5,2.4),amberGlow)
    blade.rotation.y=b*PI/4
    turbRotor.add(blade)
  }
  const turbBeacon=new T.Mesh(new T.CylinderGeometry(1.1,1.1,110,10),amberGlow)
  turbBeacon.position.y=55
  turbineGroup.add(turbRing,turbRotor,turbBeacon)
  turbineGroup.visible=false
  cityGroup.add(turbineGroup)

  // Living Penthouse upgrades: Animated Dum-E & Dum-U robots, Glass Elevator, and Live Crime Blips!
  const dumGroup=new T.Group()
  dumGroup.position.set(ph.x,ph.y,ph.z)
  const dumMat=new T.MeshStandardMaterial({color:0xd8dde5,metalness:.78,roughness:.3})
  const dumOrange=new T.MeshStandardMaterial({color:0xe88a28,metalness:.45,roughness:.38})
  const dumArms=[]
  for(const [dx,dz,accent] of [[-5.6,-6.2,dumOrange],[5.6,-6.2,dumMat]]){
    const base=new T.Mesh(new T.CylinderGeometry(.55,.68,.4,12),dumMat)
    base.position.set(dx,.2,dz)
    const armPivot=new T.Group();armPivot.position.set(dx,.4,dz)
    const arm1=new T.Mesh(new T.BoxGeometry(.22,1.5,.22),accent);arm1.position.y=.75
    const wrist=new T.Group();wrist.position.y=1.5
    const arm2=new T.Mesh(new T.BoxGeometry(.18,1.1,.18),dumMat);arm2.position.set(0,.45,.32);arm2.rotation.x=.65
    const claw=new T.Mesh(new T.TorusGeometry(.16,.04,6,12),accent);claw.position.set(0,.9,.65)
    const eye=new T.Mesh(new T.SphereGeometry(.09,8,8),new T.MeshBasicMaterial({color:0x38e8ff}))
    eye.position.set(0,.98,.72)
    wrist.add(arm2,claw,eye);armPivot.add(arm1,wrist)
    dumGroup.add(base,armPivot)
    dumArms.push({pivot:armPivot,wrist,phase:dx<0?0:PI*.7})
  }
  // Glass Elevator Shaft & glowing beacon inside North-West corner of Penthouse
  const elevMat=new T.MeshPhysicalMaterial({color:0x88e8ff,transparent:true,opacity:.28,roughness:.08,metalness:.1})
  const elevCage=new T.Mesh(new T.BoxGeometry(3.2,3.4,3.2),elevMat)
  elevCage.position.set(-12.2,1.7,-9.5)
  const elevTrim=new T.Mesh(new T.TorusGeometry(1.55,.08,8,20),new T.MeshBasicMaterial({color:0x38dcff}))
  elevTrim.rotation.x=PI*.5;elevTrim.position.set(-12.2,.08,-9.5)
  dumGroup.add(elevCage,elevTrim)
  // Live Crime Map Blips hovering above the Holo-Table
  const crimeBlips=[]
  const blipGeo=new T.SphereGeometry(.18,8,8)
  for(let i=0;i<5;i++){
    const bm=new T.Mesh(blipGeo,new T.MeshBasicMaterial({color:0xffaa28}))
    bm.visible=false
    bm.position.set(0,2.2,-3.5)
    dumGroup.add(bm)
    crimeBlips.push(bm)
  }
  cityGroup.add(dumGroup)

  // Ambient High-Altitude Stark Patrol VTOLs (bank away when player zooms supersonic nearby)
  const vtols=[]
  const vtolBodyMat=new T.MeshStandardMaterial({color:0x1b2434,metalness:.72,roughness:.3})
  const vtolGlow=new T.MeshBasicMaterial({color:0x4ceeff})
  for(let i=0;i<3;i++){
    const vg=new T.Group()
    const fuselage=new T.Mesh(new T.BoxGeometry(2.6,1.1,6.4),vtolBodyMat)
    const wing=new T.Mesh(new T.BoxGeometry(8.5,.28,1.8),vtolBodyMat)
    const thrusterL=new T.Mesh(new T.CylinderGeometry(.55,.65,.9,8),vtolGlow);thrusterL.position.set(-3.4,-.2,0)
    const thrusterR=thrusterL.clone();thrusterR.position.x=3.4
    vg.add(fuselage,wing,thrusterL,thrusterR)
    cityGroup.add(vg)
    vtols.push({group:vg,angle:i*PI*2/3,radius:180+i*65,y:125+i*28,speed:.14+i*.03,bankExtra:0})
  }

  let activeMap='city'
  let arcticTriggered=false,stratoTriggered=false,roxxonNotified=false
  let balconyArmed=false,turbineActive=false,turbineProgress=0

  function setActiveMap(mapId){
    const next=mapId==='arctic'?'arctic':'city'
    activeMap=next
    cityGroup.visible=next==='city'
    arcticMapGroup.visible=next==='arctic'
    if(next==='arctic'){
      if(!arcticTriggered){
        arcticTriggered=true
        onEnterArctic?.()
      }
    }else{
      arcticTriggered=false
    }
    return activeMap
  }

  function triggerTurbineRescue(){
    turbineActive=true
    turbineProgress=0
    turbineGroup.visible=true
    notify?.('HEROIC ALERT   /   Meridian Turbine Failing! Fly through the amber rotor ring to restart it!',2.6)
    voice?.('Sir, Meridian skyport turbine three is stalling! Fly into the rotor housing to jump-start it!',true)
    return new V(turb.x,turb.y+4,turb.z)
  }

  function ray(origin,dir,maxDist,r=0){
    if(activeMap!=='city')return null
    let best=null
    const checkSphere=(center,rad,kind,targetObj)=>{
      const to=center.clone().sub(origin)
      const t=to.dot(dir)
      if(t<0||t>maxDist+rad)return
      const closest=origin.clone().addScaledVector(dir,max(0,min(maxDist,t)))
      if(closest.distanceTo(center)>rad+r)return
      const dist=max(0,t-rad*.5)
      if(!best||dist<best.distance){
        best={distance:dist,point:origin.clone().addScaledVector(dir,dist),normal:dir.clone().negate(),worldTarget:targetObj,kind}
      }
    }
    for(const t of turrets){if(t.alive)checkSphere(t.pos,t.radius,'turret',t)}
    if(powerCore.alive)checkSphere(powerCore.pos,powerCore.radius,'core',powerCore)
    return best
  }

  function damage(center,radius,amount){
    if(activeMap!=='city')return 0
    let hits=0
    for(const t of turrets){
      if(!t.alive)continue
      if(center.distanceTo(t.pos)<=radius+t.radius){
        t.hp-=amount;hits++
        if(t.hp<=0){
          t.alive=false;t.mesh.visible=false
          fx?.wave?.(t.pos.clone(),9)
          fx?.hit?.(t.pos.clone(),new V(0,1,0),1.8)
          sound?.impact?.(true)
          notify?.('ROXXON DEFENSE TURRET DESTROYED!',1.2)
        }
      }
    }
    if(powerCore.alive&&center.distanceTo(powerCore.pos)<=radius+powerCore.radius){
      powerCore.hp-=amount;hits++
      if(powerCore.hp<=0){
        powerCore.alive=false
        powerCore.mesh.visible=false
        powerCore.ring.visible=false
        fx?.wave?.(powerCore.pos.clone(),24)
        fx?.hit?.(powerCore.pos.clone(),new V(0,1,0),2.8)
        sound?.impact?.(true)
        notify?.('ROXXON POWER CORE NEUTRALIZED! Coastal refinery secured!',2.4)
        onRoxxonClear?.()
      }
    }
    return hits
  }

  function target(origin,dir,range=150,cone=.55){
    if(activeMap!=='city')return null
    let best=null,bestScore=0
    const consider=(pos)=>{
      const d=pos.distanceTo(origin)
      if(d>range||d<1)return
      const dot=pos.clone().sub(origin).divideScalar(d).dot(dir)
      if(dot<cone)return
      const score=dot*(1-d/(range*1.5))
      if(score>bestScore){bestScore=score;best=pos.clone()}
    }
    for(const t of turrets){if(t.alive)consider(t.pos)}
    if(powerCore.alive)consider(powerCore.pos)
    return best
  }

  function hostiles(){
    if(activeMap!=='city')return []
    const out=[]
    for(const t of turrets){
      if(t.alive)out.push({pos:[t.pos.x,t.pos.y,t.pos.z],type:'Roxxon Rail Turret',kind:'turret'})
    }
    if(powerCore.alive){
      out.push({pos:[powerCore.pos.x,powerCore.pos.y,powerCore.pos.z],type:'Roxxon Power Core',kind:'capital'})
    }
    return out
  }

  let auroraTick=0
  function update(dt,time,playerPos,flying,inPatrol=false){
    holoOrb.rotation.y+=dt*1.4
    holoOrb.position.y=2.25+sin(time*2.6)*.14
    holoOrbitRing.rotation.x=time*.9
    holoOrbitRing.rotation.y=time*.65
    holoOrbitRing2.rotation.z=-time*.55
    holoOrbitRing2.rotation.x=.55+sin(time*.8)*.12
    fireEmber.scale.y=.85+.25*sin(time*7.2)
    for(let ci=0;ci<runwayChevrons.length;ci++){
      const wave=.5+.5*sin(time*5.2-ci*.85)
      runwayChevrons[ci].emissiveIntensity=1.0+wave*2.4
    }
    if(activeMap!=='arctic'){
      radarMast.rotation.y+=dt*.9
      coreCage.rotation.y-=dt*1.2
      coreRing.rotation.x=time*1.3
    }
    veronicaSat.rotation.y+=dt*.22
    instancing.update(time,activeMap==='arctic')

    // Starfield fade-in above 220 m
    const starAlpha=activeMap==='arctic'?max(.35,min(1,(playerPos.y-100)/120)):max(0,min(1,(playerPos.y-220)/120))
    starMat.opacity=starAlpha
    stars.visible=starAlpha>.01
    if(playerPos.y>=WORLD_LANDMARKS.stratosphere.altMin&&!stratoTriggered){
      stratoTriggered=true
      onStratosphere?.()
    }else if(playerPos.y<200){
      stratoTriggered=false
    }

    if(activeMap==='arctic'){
      // Animate falling blizzard snow & drifting aurora borealis ribbons (aurora throttled every 2nd frame)
      const arr=snowGeo.attributes.position.array
      for(let i=0;i<snowCount;i++){
        arr[i*3]-=dt*3.5
        arr[i*3+1]-=dt*15
        if(arr[i*3]<-230)arr[i*3]=230
        if(arr[i*3+1]<4)arr[i*3+1]=136
      }
      snowGeo.attributes.position.needsUpdate=true
      auroraTick=(auroraTick+1)&1
      if(auroraTick===0){
        for(let r=0;r<auroraRibbons.length;r++){
          const rib=auroraRibbons[r]
          const verts=rib.geometry.attributes.position
          for(let i=0;i<verts.count;i++){
            const x=verts.getX(i)
            verts.setZ(i,sin(x*.018+time*.65+r*1.7)*22)
          }
          verts.needsUpdate=true
        }
      }
      return
    }

    // Balcony Jump detection from Stark Tower Penthouse south launch runway
    // Reliable whether Tony walks OR jumps off (with or without flying flag!)
    const onDeck=Math.abs(playerPos.x-ph.x)<16.5&&playerPos.z>ph.z-15&&playerPos.z<ph.z+21.2&&playerPos.y>ph.y-3
    if(onDeck){
      balconyArmed=true
    }else if(balconyArmed){
      const crossedSouthEdge=playerPos.z>=ph.z+21.2&&Math.abs(playerPos.x-ph.x)<13&&playerPos.y>ph.y-28&&playerPos.y<ph.y+9
      const droppedOff=playerPos.y<ph.y-1.6&&playerPos.y>ph.y-32&&hypot(playerPos.x-ph.x,playerPos.z-ph.z)<40
      if(crossedSouthEdge||droppedOff){
        balconyArmed=false
        onBalconyJump?.()
      }
    }

    if(!inPatrol){
      if(turbineActive){turbineActive=false;turbineGroup.visible=false}
      return
    }
    // Roxxon Refinery Turret AI (City Patrol mode only)
    const rDist=hypot(playerPos.x-rx.x,playerPos.z-rx.z)
    if(rDist<140&&powerCore.alive){
      if(!roxxonNotified){
        roxxonNotified=true
        notify?.('ROXXON ENERGY COMPLEX   /   Destroy 4 Rail Turrets & Power Core!',2.2)
      }
      for(const t of turrets){
        if(!t.alive)continue
        t.cd-=dt
        if(t.cd<=0&&playerPos.distanceTo(t.pos)<125){
          t.cd=1.75
          const aimTo=playerPos.clone().setY(playerPos.y+1.0)
          fx?.shot?.(t.pos,aimTo,true)
          fx?.flash?.(t.pos,0xff3b2f,1.2,.08)
          sound?.combat?.('hostile')
          if(Math.random()<.42){
            const dir=aimTo.clone().sub(t.pos).normalize()
            hitPlayer?.(9,dir)
          }
        }
      }
    }

    // Meridian Turbine Heroic Rescue Set-Piece (City Patrol mode only)
    if(turbineActive){
      turbRotor.rotation.y+=dt*(1.5+turbineProgress*14)
      const d=hypot(playerPos.x-turb.x,playerPos.y-turb.y,playerPos.z-turb.z)
      if(d<turb.radius){
        turbineProgress=min(1,turbineProgress+dt*.55)
        fx?.flash?.(new V(turb.x,turb.y,turb.z),0x5cecff,1.4,.08)
        if(turbineProgress>=1){
          turbineActive=false
          turbineGroup.visible=false
          fx?.wave?.(new V(turb.x,turb.y,turb.z),20)
          sound?.impact?.(true)
          notify?.('HEROIC RESCUE COMPLETE   /   Meridian Turbine stabilized!',2.4)
        }
      }
    }
  }

  function reset(){
    for(const t of turrets){t.alive=true;t.hp=t.maxHp;t.mesh.visible=true}
    powerCore.alive=true;powerCore.hp=powerCore.maxHp
    powerCore.mesh.visible=true;powerCore.ring.visible=true
    roxxonNotified=false;arcticTriggered=false;stratoTriggered=false
    turbineActive=false;turbineGroup.visible=false;balconyArmed=false
  }

  function syncCrimeBlips(blips=[]){
    for(let i=0;i<crimeBlips.length;i++){
      const bm=crimeBlips[i],b=blips[i]
      if(!b){bm.visible=false;continue}
      bm.visible=true
      bm.material.color.setHex(b.color||0xffaa28)
      bm.position.set(T.MathUtils.clamp(b.x/220,-1.4,1.4),2.15,T.MathUtils.clamp(b.z/220,-1.4,1.4)-3.5)
    }
  }

  function updateBiomeProps(dt,time,playerPos){
    if(activeMap==='city'){
      for(const d of dumArms){
        d.pivot.rotation.y=sin(time*.8+d.phase)*.45
        d.wrist.rotation.x=sin(time*1.4+d.phase)*.3
      }
      for(const v of vtols){
        v.angle+=dt*v.speed
        const vx=cos(v.angle)*v.radius,vz=sin(v.angle)*v.radius
        v.group.position.set(vx,v.y+sin(time*.7+v.angle)*4,vz)
        v.group.rotation.y=-v.angle
        const near=playerPos?hypot(playerPos.x-vx,playerPos.z-vz):999
        v.bankExtra+=(near<45?.55:0-v.bankExtra)*(1-Math.exp(-dt*4))
        v.group.rotation.z=v.bankExtra
      }
    }
  }

  function interact(playerPos,handlers={}){
    if(activeMap!=='city'||!playerPos)return false
    // Ground-level elevator return to Penthouse!
    if(playerPos.y<12&&hypot(playerPos.x-ph.x,playerPos.z-ph.z)<24){
      playerPos.set(ph.x-10,ph.y+.05,ph.z-6.5)
      notify?.('GLASS ELEVATOR   /   Arrived at Stark Tower Penthouse',1.8)
      return true
    }
    if(playerPos.y<ph.y-3||playerPos.y>ph.y+8)return false
    const lx=playerPos.x-ph.x,lz=playerPos.z-ph.z
    // Glass Elevator down to Waterfront Plaza lobby!
    if(hypot(lx+12.2,lz+9.5)<4.2){
      playerPos.set(ph.x,1.4,ph.z+18)
      notify?.('GLASS ELEVATOR   /   Arrived at Stark Tower Plaza Lobby',1.8)
      return true
    }
    // Arc Reactor Holo-Table: full power, heal & Suit Forge
    if(hypot(lx,lz+3.5)<4.0){
      handlers.setPower?.(1);handlers.heal?.(100)
      fx?.wave?.(new V(ph.x,ph.y+2.2,ph.z-3.5),5)
      notify?.('ARC HOLO-TABLE   /   Armor 100% · Opening Suit Forge',2.0)
      handlers.openForge?.()
      return true
    }
    // Lounge Bar / Espresso Station: quick vitality recharge
    if(hypot(lx-9.8,lz+4.5)<4.2){
      handlers.heal?.(45);handlers.setPower?.(1)
      notify?.('STARK BAR   /   Espresso recharge · +45 HP & Arc Power restored',2.0)
      return true
    }
    // Executive Command Desk: launch briefing + balcony auto-launch
    if(hypot(lx+8.5,lz-4.2)<4.0){
      notify?.('COMMAND DESK   /   Flight checklist green · South Balcony cleared for launch!',2.2)
      voice?.('All systems green, sir. South balcony runway is hot whenever you are.',true)
      handlers.launchBalcony?.()
      return true
    }
    return false
  }

  function prompt(playerPos){
    if(activeMap!=='city'||!playerPos)return null
    if(playerPos.y<12&&hypot(playerPos.x-ph.x,playerPos.z-ph.z)<24){
      return '[E] Glass Elevator · Up to Stark Penthouse'
    }
    if(playerPos.y<ph.y-3||playerPos.y>ph.y+8)return null
    const lx=playerPos.x-ph.x,lz=playerPos.z-ph.z
    if(hypot(lx+12.2,lz+9.5)<4.2)return '[E] Glass Elevator · Down to Plaza Lobby'
    if(hypot(lx,lz+3.5)<4.0)return '[E] Holo-Table · Recharge & Open Suit Forge'
    if(hypot(lx-9.8,lz+4.5)<4.2)return '[E] Stark Bar · Espresso Recharge (+45 HP)'
    if(hypot(lx+8.5,lz-4.2)<4.0)return '[E] Command Desk · Launch Briefing'
    return null
  }

  // Build GPU-instanced Arctic forest/boulders/crystals/pylons & city harbor buoys/solar/stanchions/motes
  const instancing=buildProceduralInstancing({
    arcticMapGroup,cityGroup,arcticTerrainHeight,
    phX:ph.x,phZ:ph.z,rxX:rx.x,rxZ:rx.z,
    materials:{ice:iceMat}
  })

  // Throttled Planar Reflector scheduler: updates at most the single closest visible reflector per frame
  const _refPos=new V()
  function updatePlanarReflectors(renderer,targetScene,camera,time,refLevel=2){
    if(!refLevel||!camera||!renderer)return
    const scale=refLevel===2?1:0.5
    plazaPoolReflector.setResolution(Math.round(384*scale),Math.round(216*scale))
    penthouseFloorReflector.setResolution(Math.round(384*scale),Math.round(216*scale))
    lakeReflector.setResolution(Math.round(512*scale),Math.round(288*scale))
    let best=null,bestDistSq=Infinity
    for(const entry of reflectorEntries){
      if(entry.map!==activeMap||!entry.mesh.visible)continue
      entry.mesh.getWorldPosition(_refPos)
      const dSq=camera.position.distanceToSquared(_refPos)
      if(dSq<bestDistSq){bestDistSq=dSq;best=entry}
    }
    if(best){
      best.reflector.update(renderer,targetScene,camera,best.mesh,time,{active:true})
    }
  }
  scene.userData.updatePlanarReflectors=updatePlanarReflectors

  return {
    update,updateBiomeProps,syncCrimeBlips,ray,damage,target,hostiles,reset,triggerTurbineRescue,setActiveMap,interact,prompt,
    updatePlanarReflectors,pbr,instancing,
    reflectors:()=>({
      count:reflectorEntries.length,
      plazaRenders:plazaPoolReflector.renderCount,
      penthouseRenders:penthouseFloorReflector.renderCount,
      lakeRenders:lakeReflector.renderCount
    }),
    get activeMap(){return activeMap},
    get cityGroup(){return cityGroup},
    get arcticMapGroup(){return arcticMapGroup},
    get tower(){return tower},
    get penthousePos(){return new V(ph.x,ph.y+.05,ph.z+3.5)},
    get arcticPos(){return new V(0,12,72)},
    get roxxonPos(){return new V(rx.x,22,rx.z+75)},
    get turbineActive(){return turbineActive}
  }
}
