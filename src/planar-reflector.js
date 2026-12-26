import * as T from 'three'

// Pure color-grading & volumetric-light preset math (shared by optic.js, settings32.js & unit tests).
export const COLOR_GRADE_PRESETS = Object.freeze({
  cinematic: {
    id:'cinematic', label:'Cinematic',
    lift:[0.96,0.99,1.05], gamma:[1.00,1.00,1.01], gain:[1.06,1.01,0.95],
    contrast:1.09, saturation:1.10, vibrance:0.18, vignette:0.22, aberration:0.0007
  },
  teal_orange: {
    id:'teal_orange', label:'Teal & Gold',
    lift:[0.89,1.01,1.12], gamma:[1.01,0.99,0.98], gain:[1.13,1.02,0.88],
    contrast:1.14, saturation:1.12, vibrance:0.24, vignette:0.28, aberration:0.0011
  },
  vivid: {
    id:'vivid', label:'Heroic Vivid',
    lift:[0.97,0.99,1.04], gamma:[1.03,1.02,1.02], gain:[1.09,1.05,1.00],
    contrast:1.13, saturation:1.22, vibrance:0.26, vignette:0.18, aberration:0.0006
  },
  neutral: {
    id:'neutral', label:'Balanced',
    lift:[1.00,1.00,1.00], gamma:[1.00,1.00,1.00], gain:[1.00,1.00,1.00],
    contrast:1.02, saturation:1.02, vibrance:0.04, vignette:0.08, aberration:0.0
  }
})

export function computeColorGradeParams(presetId='cinematic',{dusk=0,arctic=false,storm=0,rain=0}={}){
  const base=COLOR_GRADE_PRESETS[presetId]||COLOR_GRADE_PRESETS.cinematic
  const d=Math.max(0,Math.min(1,dusk))
  const s=Math.max(0,Math.min(1,storm))
  const r=Math.max(0,Math.min(1,rain))
  const lift=[...base.lift]
  const gamma=[...base.gamma]
  const gain=[...base.gain]
  if(d>0){
    lift[0]+=0.02*d; lift[1]-=0.04*d; lift[2]+=0.06*d
    gain[0]+=0.10*d; gain[1]-=0.03*d; gain[2]-=0.10*d
  }
  if(arctic){
    lift[0]-=0.06; lift[1]+=0.01; lift[2]+=0.10
    gain[0]-=0.03; gain[1]+=0.02; gain[2]+=0.08
  }
  // Overcast storm gently cools & softens contrast
  const contrast=base.contrast*(1-0.08*s)
  const saturation=Math.max(0.75,base.saturation-0.14*s-0.08*r)
  return {
    id:base.id,
    lift,gamma,gain,
    contrast,saturation,
    vibrance:base.vibrance,
    vignette:base.vignette,
    aberration:base.aberration
  }
}

// Lightweight, throttled Planar Reflection surface with Fresnel blending and software-WebGL guard.
// Shares a single offscreen WebGLRenderTarget per surface and never allocates in the render loop.
export function createPlanarReflector({
  width=512,height=288,
  yLevel=0,
  maxDistance=240,
  updateHz=30,
  clipBias=0.04,
  distortion=0.008,
  fresnelPower=3.0,
  baseColor=0x0b1a28,
  tintColor=0x9edcff,
  opacity=0.88,
  isSoftwareGl=false
}={}){
  const target=new T.WebGLRenderTarget(width,height,{
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,
    type:T.HalfFloatType,depthBuffer:true
  })
  const mirrorCam=new T.PerspectiveCamera()
  const texMatrix=new T.Matrix4()
  const _dir=new T.Vector3()
  const _up=new T.Vector3()
  const _refEye=new T.Vector3(1e9,1e9,1e9)
  const _refQuat=new T.Quaternion()
  const _planeWorld=new T.Vector3()
  let lastStamp=-Infinity
  let enabled=true
  let refCount=0

  const material=new T.ShaderMaterial({
    transparent:opacity<0.999,
    depthWrite:opacity>=0.999,
    uniforms:{
      tReflect:{value:target.texture},
      uMatrix:{value:texMatrix},
      uBase:{value:new T.Color(baseColor)},
      uTint:{value:new T.Color(tintColor)},
      uTime:{value:0},
      uDistort:{value:distortion},
      uFresnel:{value:fresnelPower},
      uOpacity:{value:opacity},
      uReady:{value:0}
    },
    vertexShader:`
      uniform mat4 uMatrix;
      varying vec4 vProj;
      varying vec3 vWorld;
      void main(){
        vec4 wp=modelMatrix*vec4(position,1.0);
        vWorld=wp.xyz;
        vProj=uMatrix*wp;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }
    `,
    fragmentShader:`
      uniform sampler2D tReflect;
      uniform vec3 uBase,uTint;
      uniform float uTime,uDistort,uFresnel,uOpacity,uReady;
      varying vec4 vProj;
      varying vec3 vWorld;
      void main(){
        vec3 V=normalize(cameraPosition-vWorld);
        float ndotv=clamp(abs(V.y),0.0,1.0);
        float fres=mix(0.22,0.96,pow(1.0-ndotv,uFresnel));
        vec2 uv=vProj.xy/max(0.0001,vProj.w);
        vec2 ripple=vec2(
          sin(vWorld.x*1.7+uTime*1.9)*cos(vWorld.z*1.3-uTime*1.4),
          cos(vWorld.z*2.1+uTime*1.6)*sin(vWorld.x*1.1+uTime*1.2)
        )*uDistort;
        vec2 ruv=uv*0.5+0.5+ripple;
        vec2 edge=smoothstep(vec2(0.0),vec2(0.06),min(ruv,1.0-ruv));
        float valid=edge.x*edge.y*uReady;
        vec3 refl=texture2D(tReflect,clamp(ruv,0.001,0.999)).rgb*uTint;
        vec3 skyFallback=mix(uBase*1.4,uTint*0.52,1.0-ndotv);
        vec3 env=mix(skyFallback,refl,valid);
        vec3 col=mix(uBase,env,fres);
        // Subtle crisp glint across horizontal specular plane
        col+=uTint*0.04*pow(1.0-ndotv,5.0);
        gl_FragColor=vec4(col,uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })

  function update(renderer,scene,camera,mesh,time=0,{force=false,active=true}={}){
    material.uniforms.uTime.value=time
    if(!enabled||!active||!mesh||!mesh.visible||isSoftwareGl){
      material.uniforms.uReady.value=0
      return false
    }
    mesh.getWorldPosition(_planeWorld)
    const distSq=camera.position.distanceToSquared(_planeWorld)
    if(distSq>maxDistance*maxDistance)return false
    const planeY=yLevel!==null?_planeWorld.y:yLevel
    if(camera.position.y<planeY-0.15)return false

    const interval=1/Math.max(4,updateHz)
    const moved=camera.position.distanceToSquared(_refEye)>0.35||Math.abs(camera.quaternion.dot(_refQuat))<0.9994
    if(!force&&time>=lastStamp&&time-lastStamp<interval&&!moved)return false

    lastStamp=time
    _refEye.copy(camera.position)
    _refQuat.copy(camera.quaternion)

    camera.getWorldDirection(_dir)
    _up.set(0,1,0).applyQuaternion(camera.quaternion)
    mirrorCam.position.copy(camera.position)
    mirrorCam.position.y=planeY*2-camera.position.y+clipBias
    _dir.y*=-1
    _up.y*=-1
    mirrorCam.up.copy(_up)
    mirrorCam.lookAt(_dir.add(mirrorCam.position))
    mirrorCam.fov=camera.fov
    mirrorCam.aspect=camera.aspect
    mirrorCam.near=camera.near
    mirrorCam.far=Math.min(camera.far,2400)
    mirrorCam.updateProjectionMatrix()
    mirrorCam.updateMatrixWorld()
    texMatrix.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse)

    const prevTarget=renderer.getRenderTarget()
    const prevAutoShadow=renderer.shadowMap.autoUpdate
    const wasVisible=mesh.visible
    try{
      mesh.visible=false
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene,mirrorCam)
      material.uniforms.uReady.value=1
      refCount++
    }finally{
      mesh.visible=wasVisible
      renderer.shadowMap.autoUpdate=prevAutoShadow
      renderer.setRenderTarget(prevTarget)
    }
    return true
  }

  function setEnabled(v){
    enabled=!!v
    if(!enabled)material.uniforms.uReady.value=0
  }

  function setResolution(w,h){
    if(target.width!==w||target.height!==h)target.setSize(w,h)
  }

  function dispose(){
    target.dispose()
    material.dispose()
  }

  return {
    material,target,update,setEnabled,setResolution,dispose,
    get renderCount(){return refCount},
    get isEnabled(){return enabled}
  }
}
