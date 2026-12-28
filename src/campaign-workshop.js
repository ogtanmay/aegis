import * as T from 'three'

const TAU=Math.PI*2

export function createCampaignWorkshop(scene){
 const root=new T.Group();root.name='AEGIS campaign cave workshop';root.visible=false;scene.add(root)
 const stone=new T.MeshStandardMaterial({color:0x252c31,roughness:.94,flatShading:true})
 const darkStone=new T.MeshStandardMaterial({color:0x10171c,roughness:.98,flatShading:true})
 const iron=new T.MeshStandardMaterial({color:0x6e6250,metalness:.76,roughness:.44,flatShading:true})
 const brass=new T.MeshStandardMaterial({color:0xa77d3f,metalness:.78,roughness:.31,flatShading:true})
 const ember=new T.MeshStandardMaterial({color:0xf2a84b,emissive:0x9a4113,emissiveIntensity:1.25,metalness:.3,roughness:.3})
 const arc=new T.MeshStandardMaterial({color:0x75d9e8,emissive:0x288ea4,emissiveIntensity:2.1,metalness:.28,roughness:.22})
 const floorMat=new T.MeshStandardMaterial({color:0x20272a,roughness:.94,flatShading:true})
 const floor=new T.Mesh(new T.CircleGeometry(10,18),floorMat);floor.rotation.x=-Math.PI/2;floor.position.y=-.055;root.add(floor)
 const floorRing=new T.Mesh(new T.TorusGeometry(3.8,.045,5,28),brass);floorRing.rotation.x=Math.PI/2;floorRing.position.set(0,.01,-2.5);root.add(floorRing)
 const rockGeo=new T.DodecahedronGeometry(1,0)
 const rocks=new T.InstancedMesh(rockGeo,stone,42)
 const matrix=new T.Matrix4(),rotation=new T.Quaternion(),position=new T.Vector3(),scale=new T.Vector3()
 for(let i=0;i<42;i++){
  const a=i/42*TAU,ring=i%3
  const radius=ring===0?8.6:ring===1?7.3:6.7
  position.set(Math.cos(a)*radius,ring===2?5.2+Math.sin(i*2.1)*.65:1.2+Math.sin(i*1.7)*.7,Math.sin(a)*radius)
  rotation.setFromEuler(new T.Euler(i*.37,i*.79,i*.23))
  scale.set(.8+(i%4)*.3,1.1+(i%5)*.36,.75+(i%3)*.34)
  matrix.compose(position,rotation,scale);rocks.setMatrixAt(i,matrix)
 }
 rocks.instanceMatrix.needsUpdate=true;root.add(rocks)
 const backWall=new T.Mesh(new T.CylinderGeometry(8.8,8.8,7,16,1,true,Math.PI*.12,Math.PI*1.76),darkStone)
 backWall.position.set(0,3.45,-.15);root.add(backWall)
 const workLight=new T.PointLight(0xffb865,70,18,2);workLight.position.set(0,4.2,-5);root.add(workLight)
 const arcLight=new T.PointLight(0x5ddbf3,28,9,2);arcLight.position.set(0,2.4,-2.5);root.add(arcLight)
 const bench=new T.Group();bench.position.set(0,0,-5.7);root.add(bench)
 function box(parent,geo,material,x,y,z,sx=1,sy=1,sz=1){
  const mesh=new T.Mesh(geo,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh
 }
 const benchGeo=new T.BoxGeometry(3.8,.22,1.4),legGeo=new T.BoxGeometry(.22,1.2,.22)
 box(bench,benchGeo,iron,0,1.04,0)
 for(const x of [-1.62,1.62])for(const z of [-.48,.48])box(bench,legGeo,darkStone,x,.48,z)
 const viseGeo=new T.BoxGeometry(.55,.28,.42)
 box(bench,viseGeo,brass,-1.18,1.29,-.08)
 const coilGeo=new T.TorusGeometry(.32,.055,6,14)
 const coil=new T.Mesh(coilGeo,arc);coil.rotation.x=Math.PI/2;coil.position.set(1.13,1.35,-.12);bench.add(coil)
 const blueprint=new T.Group();blueprint.position.set(0,2.3,-6.05);root.add(blueprint)
 const blueprintMat=new T.MeshBasicMaterial({color:0x54cee0,transparent:true,opacity:.58,wireframe:true})
 for(let i=0;i<3;i++){
  const panel=new T.Mesh(new T.BoxGeometry(1.08,1.08,.035,3,3,1),blueprintMat)
  panel.position.x=(i-1)*1.18;panel.rotation.y=(i-1)*-.13;blueprint.add(panel)
 }
 const suit=new T.Group();suit.name='hand-built prototype armor';suit.position.set(0,0,-2.35);root.add(suit)
 const parts=[]
 const torso=new T.Group();suit.add(torso)
 box(torso,new T.BoxGeometry(.78,.92,.43),iron,0,1.28,0)
 box(torso,new T.BoxGeometry(.64,.22,.49),brass,0,1.62,-.03)
 box(torso,new T.BoxGeometry(.16,.18,.06),arc,0,1.34,-.245)
 box(torso,new T.BoxGeometry(.15,.1,.05),brass,0,.82,-.24)
 parts.push(torso)
 const legs=new T.Group();suit.add(legs)
 for(const side of [-1,1]){
  box(legs,new T.CylinderGeometry(.14,.18,.62,7),iron,side*.2,.42,0)
  box(legs,new T.BoxGeometry(.23,.14,.4),brass,side*.2,.12,-.12)
 }
 parts.push(legs)
 const arms=new T.Group();suit.add(arms)
 for(const side of [-1,1]){
  box(arms,new T.DodecahedronGeometry(.25,0),brass,side*.51,1.62,0,.95,1,.95)
  box(arms,new T.CylinderGeometry(.13,.17,.61,7),iron,side*.59,1.17,0)
  box(arms,new T.CylinderGeometry(.18,.15,.25,7),brass,side*.59,.83,0)
 }
 parts.push(arms)
 const helmet=new T.Group();suit.add(helmet)
 box(helmet,new T.DodecahedronGeometry(.3,1),iron,0,2.03,0,1,.99,.91)
 box(helmet,new T.BoxGeometry(.33,.075,.045),ember,0,2.04,-.27)
 box(helmet,new T.BoxGeometry(.34,.18,.34),brass,0,1.8,0,.9,.4,.9)
 parts.push(helmet)
 for(const part of parts){part.visible=false;part.scale.setScalar(.001)}
 const platform=new T.Mesh(new T.CylinderGeometry(1.55,1.8,.26,10),darkStone);platform.position.set(0,.08,-2.35);root.add(platform)
 const platformTrim=new T.Mesh(new T.TorusGeometry(1.46,.035,5,24),ember);platformTrim.rotation.x=Math.PI/2;platformTrim.position.set(0,.22,-2.35);root.add(platformTrim)
 const dustGeo=new T.IcosahedronGeometry(.06,0)
 const dust=new T.InstancedMesh(dustGeo,ember,20)
 for(let i=0;i<20;i++){
  position.set(Math.sin(i*7.1)*5,.35+(i%5)*.72,-3+Math.cos(i*3.3)*4)
  scale.setScalar(.18+(i%3)*.07);matrix.compose(position,new T.Quaternion(),scale);dust.setMatrixAt(i,matrix)
 }
 dust.instanceMatrix.needsUpdate=true;root.add(dust)
 let built=0,animating=-1,animTime=0
 function reset(){
  built=0;animating=-1;animTime=0
  for(const part of parts){part.visible=false;part.scale.setScalar(.001)}
 }
 function advance(){
  if(built>=parts.length)return {done:true,index:built}
  animating=built;animTime=0
  const part=parts[built++];part.visible=true;part.scale.setScalar(.001)
  return {done:built===parts.length,index:built}
 }
 function update(dt){
  if(animating<0)return
  animTime=Math.min(.58,animTime+dt)
  const u=animTime/.58,eased=1-(1-u)*(1-u)*(1-u)
  parts[animating].scale.setScalar(.001+.999*eased)
  if(u>=1)animating=-1
 }
 function setVisible(visible){root.visible=!!visible}
 function dispose(){
  scene.remove(root)
  const geometries=new Set(),materials=new Set()
  root.traverse(object=>{
   if(object.geometry)geometries.add(object.geometry)
   if(Array.isArray(object.material))for(const material of object.material)materials.add(material)
   else if(object.material)materials.add(object.material)
  })
  for(const geometry of geometries)geometry.dispose()
  for(const material of materials)material.dispose()
 }
 return {root,reset,advance,update,setVisible,dispose,get built(){return built}}
}
