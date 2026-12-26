import {stratus} from './stratus.js'
import {computeColorGradeParams} from './planar-reflector.js'
import * as T from 'three'

function detectSoftwareGl(renderer){
  try{
    const gl=renderer?.getContext?.()
    if(!gl)return false
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    const str=String((ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))||'')
    return /swiftshader|llvmpipe|software rasterizer|softpipe/i.test(str)
  }catch{return false}
}

// Linear-light lens pass with:
// - Dual-tier HDR emissive bloom (tight inner halo + wide atmospheric glow + anamorphic flare)
// - Depth-aware screen-space volumetric crepuscular sun shafts (god rays)
// - 3-way Lift / Gamma / Gain filmic color grading, vibrance, vignette & speed micro-aberration
export function optics(renderer){
 const isSoftwareGl=detectSoftwareGl(renderer)
 const main=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:isSoftwareGl?0:4})
 main.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
 const glow=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 const ping=glow.clone()
 const glowWide=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 const pingWide=glowWide.clone()
 const streak=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 const full=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2))
 quad.frustumCulled=false;full.add(quad)
 const texel=new T.Vector2(),copy=new T.Vector2()
 const _sunWorld=new T.Vector3(),_sunProj=new T.Vector3(),_camFwd=new T.Vector3()
 const vert='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'

 // Soft-knee HDR extraction targeting true emissives without washing out snow or sunlit concrete
 const bright=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{src:{value:main.texture},pixel:{value:texel}},
   vertexShader:vert,fragmentShader:`varying vec2 v; uniform sampler2D src;uniform vec2 pixel;
    void main(){vec3 c=vec3(0.);
      for(int i=0;i<4;i++){vec2 s=vec2(float(i/2),float(i%2))-.5;
        vec3 l=texture2D(src,v+s*pixel*2.).rgb;
        float hot=max(l.b,max(l.r,l.g));
        float knee=smoothstep(.88,2.15,hot);
        c+=min(l,vec3(10.))*knee;}
      gl_FragColor=vec4(c*.25,1.);}`})

 // Separable Gaussian blur pass (shared across tight & wide bloom tiers)
 const blur=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{src:{value:glow.texture},stepSize:{value:copy}},vertexShader:vert,
 fragmentShader:`varying vec2 v; uniform sampler2D src;uniform vec2 stepSize;
 void main(){vec3 col=texture2D(src,v).rgb*.22;
   col+=(texture2D(src,v+stepSize*1.35).rgb+texture2D(src,v-stepSize*1.35).rgb)*.251;
   col+=(texture2D(src,v+stepSize*3.1).rgb+texture2D(src,v-stepSize*3.1).rgb)*.10;
   col+=(texture2D(src,v+stepSize*5.25).rgb+texture2D(src,v-stepSize*5.25).rgb)*.039;
   gl_FragColor=vec4(col,1.);}`})

 // Subtle horizontal anamorphic streak flare strictly on ultra-hot HDR peaks (arc reactor, sun, repulsors)
 const streakMat=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{src:{value:glowWide.texture},stepSize:{value:copy}},vertexShader:vert,
 fragmentShader:`varying vec2 v; uniform sampler2D src;uniform vec2 stepSize;
 void main(){
   vec3 col=vec3(0.);
   float wsum=0.;
   for(int i=-6;i<=6;i++){
     float fi=float(i);
     float w=exp(-fi*fi*0.09);
     vec3 s=texture2D(src,v+vec2(fi*stepSize.x*2.4,0.)).rgb;
     float peak=smoothstep(1.35,3.2,max(s.r,max(s.g,s.b)));
     col+=s*peak*w;
     wsum+=w;
   }
   gl_FragColor=vec4(col/max(0.001,wsum)*vec3(0.85,1.05,1.28),1.);}`})

 const air=stratus(main.depthTexture)
 const lens=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{
   contactOn:{value:true},
   bloomOn:{value:true},
   cloudsOn:{value:true},
   volumetricOn:{value:!isSoftwareGl},
   cloudTime:{value:0},
   sunDir:{value:new T.Vector3()},
   sunUv:{value:new T.Vector2(0.5,0.65)},
   sunVis:{value:0},
   rays:{value:new T.Matrix4()},
   origin:{value:new T.Vector3()},
   hazeColor:{value:new T.Color()},
   atmos:{value:new T.Vector3()},
   adapt:{value:0},
   mist:{value:air.target.texture},
   weather:{value:0},
   arctic:{value:0},
   src:{value:main.texture},
   lights:{value:glow.texture},
   lightsWide:{value:glowWide.texture},
   flareTex:{value:streak.texture},
   depth:{value:main.depthTexture},
   pixel:{value:texel},
   speedLines:{value:0},
   // Color Grading uniforms (3-way Lift/Gamma/Gain + S-curve + vibrance + vignette + aberration)
   gradeLift:{value:new T.Vector3(0.96,0.99,1.05)},
   gradeGamma:{value:new T.Vector3(1.0,1.0,1.01)},
   gradeGain:{value:new T.Vector3(1.06,1.01,0.95)},
   gradeContrast:{value:1.09},
   gradeSat:{value:1.10},
   gradeVib:{value:0.18},
   gradeVignette:{value:0.22},
   gradeAber:{value:0.0007}
 },vertexShader:vert,
 fragmentShader:`varying vec2 v;uniform sampler2D src,depth,lights,lightsWide,flareTex,mist;
 uniform float weather,adapt,speedLines,cloudTime,sunVis,arctic;
 uniform bool contactOn,bloomOn,cloudsOn,volumetricOn;
 uniform vec2 pixel,sunUv;
 uniform mat4 rays;uniform vec3 origin,atmos,hazeColor,sunDir;
 uniform vec3 gradeLift,gradeGamma,gradeGain;
 uniform float gradeContrast,gradeSat,gradeVib,gradeVignette,gradeAber;
 float zAt(vec2 uv){float z=texture2D(depth,clamp(uv,0.001,0.999)).r;return .07/(1.-.99998333*z);}
 float occ(float z,float s,float range){float h=(z-s)/range;return smoothstep(.015,.14,h)*(1.-smoothstep(.32,1.,h));}
 void main(){
   // Speed-linked micro chromatic aberration around screen edges
   vec2 q=v-.5;
   float r2=dot(q,q);
   float aber=(gradeAber+speedLines*0.0042)*smoothstep(0.06,0.45,r2);
   vec3 c;
   if(aber>0.00005){
     vec2 off=q*aber;
     c=vec3(texture2D(src,v+off).r,texture2D(src,v).g,texture2D(src,v-off).b);
   }else{
     c=texture2D(src,v).rgb;
   }
   float z=zAt(v),angle=6.28*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   if(contactOn&&z<160.){
     float occlusion=0.;
     float rng=min(2.4,.15+z*.055);
     float reach=clamp(.65*rng/max(z,.65),.002,.058);
     for(int i=0;i<6;i++){
       angle+=2.39996;
       vec2 dis=vec2(sin(angle)*pixel.x/pixel.y,cos(angle))*reach*(.104+.148*float(i));
       float p=zAt(v+dis),q2=zAt(v-dis);
       float diff=abs((p+q2)-2.*z);
       occlusion+=(occ(z,p,rng)+occ(z,q2,rng))*smoothstep(.013,.18,diff/rng);
     }
     c*=max(.52,1.-occlusion*.135);
   }
   if(weather>=0.&&z>16.){
     vec4 fog=cloudsOn?texture2D(mist,v)*smoothstep(16.,65.,z):vec4(0.);
     c=c*(1.-fog.a)+fog.rgb;
     float f=weather*smoothstep(42.,590.,z)*(1.-smoothstep(850.,1320.,z));
     c=mix(c,c*vec3(1.13,.91,.94)+vec3(.041,.017,.024),f*.69);
     if(cloudsOn&&atmos.x>.018&&atmos.x<.992&&z<740.){
       vec3 surface=origin+z*(rays*vec4(v*2.-1.,1.,1.)).xyz;
       vec2 p=surface.xz+sunDir.xz*max(0.,260.-surface.y)/max(.15,sunDir.y);
       p+=cloudTime*vec2(2.7,1.1);
       float field=sin(p.x*.028+p.y*.014)*.38+sin(p.y*.041-p.x*.012)*.31+sin(p.x*.069+p.y*.008)*.18;
       float w=smoothstep(-.26,.32,field)*(.94-abs(atmos.x-.52)*1.78);
       c*=1.-w*.24*(1.-smoothstep(335.,740.,z))*(1.-smoothstep(205.,267.,surface.y));
     }
     if(atmos.z>.004){
       vec3 ray=(rays*vec4(v*2.-1.,1.,1.)).xyz;
       float span=min(960.,z);
       float from=clamp(1.16-origin.y*.009,0.,1.);
       float to=clamp(1.16-(origin.y+ray.y*span)*.009,0.,1.);
       float opticalDepth=span*.0041*atmos.z*(from+to)*.5;
       c=mix(c,hazeColor*.93,.84*(1.-exp(-opticalDepth)));
     }
   }
   // Depth-aware Screen-Space Volumetric Crepuscular Sun Shafts (God Rays)
   if(volumetricOn&&sunVis>0.01&&weather>=0.){
     vec2 delta=(sunUv-v);
     float distSun=length(delta);
     vec2 stepUv=delta*(0.88/12.0);
     float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
     vec2 sampleUv=v+stepUv*jitter;
     float raysAccum=0.;
     float decay=1.0;
     for(int i=0;i<12;i++){
       float sz=zAt(sampleUv);
       float skyMask=smoothstep(180.,420.,sz);
       raysAccum+=skyMask*decay;
       decay*=0.89;
       sampleUv+=stepUv;
     }
     raysAccum/=12.0;
     // Mie forward-scatter lobe attenuated by overcast storm/rain
     float mie=exp(-distSun*2.35)*(0.45+0.55*smoothstep(0.0,0.4,sunVis));
     float weatherMute=(1.0-0.78*atmos.x)*(1.0-0.55*atmos.y);
     vec3 rayCol=mix(vec3(1.0,0.92,0.78),vec3(1.0,0.58,0.34),weather);
     rayCol=mix(rayCol,vec3(0.76,0.95,1.08),arctic);
     c+=rayCol*raysAccum*mie*sunVis*weatherMute*(0.24+0.12*weather+0.08*arctic);
   }
   // Adaptation daylight bloom on leaving indoor shadow
   float farGate=adapt*smoothstep(8.,34.,z);
   float radiance=dot(c,vec3(.2126,.7152,.0722));
   c*=1.+farGate*(1.9+2.35*smoothstep(.04,.5,radiance));
   c+=vec3(1.,.72,.44)*(.083*farGate+.055*adapt)*smoothstep(.15,.83,v.y);
   // Dual-tier HDR emissive bloom + subtle horizontal anamorphic streak flare
   if(bloomOn){
     vec3 tightBloom=texture2D(lights,v).rgb;
     vec3 wideBloom=texture2D(lightsWide,v).rgb;
     vec3 anamorphic=texture2D(flareTex,v).rgb;
     c+=tightBloom*(.26+.28*adapt)+wideBloom*(.16+.18*adapt)+anamorphic*.12;
   }
   // 3-Way Filmic Color Grading (Lift / Gamma / Gain + S-Curve Contrast + Selective Vibrance)
   float lum=dot(c,vec3(.2126,.7152,.0722));
   vec3 cool=vec3(.88,.96,1.12)*gradeLift;
   vec3 warm=vec3(1.11,1.025,.929)*gradeGain;
   c*=mix(cool,warm,smoothstep(.044,.69,lum));
   c=pow(max(c,vec3(0.0001)),vec3(1.0)/max(gradeGamma,vec3(0.2)));
   // Filmic S-curve contrast in linear space around mid-grey pivot (0.18)
   c=0.18*pow(max(c/0.18,vec3(0.0)),vec3(gradeContrast));
   // Selective vibrance lifts muted midtones without clipping cyan arc cores or crimson armor
   float satMax=max(c.r,max(c.g,c.b));
   float satMin=min(c.r,min(c.g,c.b));
   float satAmt=satMax-satMin;
   float lum2=dot(c,vec3(.2126,.7152,.0722));
   float vibWeight=gradeSat+gradeVib*(1.0-clamp(satAmt*1.6,0.0,1.0));
   c=mix(vec3(lum2),c,vibWeight);
   if(weather>=0.){
     float shade=1.-smoothstep(.056,.443,lum2);
     float grey=dot(c,vec3(.2126,.7152,.0722));
     c=mix(c,vec3(grey),.043+.122*atmos.x+.052*atmos.y);
     c*=mix(vec3(1.,1.005,1.028),vec3(.88,.996,1.073),atmos.y);
     c*=mix(vec3(1.),vec3(1.041,.991,.948),weather*(1.-atmos.x));
     c+=shade*vec3(.002,.003,.004);
   }
   // Soft radial vignette (anchors heroic framing without crushing UI corners)
   float vig=1.0-gradeVignette*smoothstep(0.18,0.78,r2);
   c*=vig;

   gl_FragColor=vec4(max(c,.0),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   // Reuse the full-screen colour pass for boost speed lines.
   if(speedLines>.005){
     float fade=smoothstep(.46,.74,length(q));
     if(fade>0.){
       float a=fract(atan(q.x*pixel.y/pixel.x,q.y)*5.729578);
       float rays=1.-smoothstep(.0,.018,a);
       rays+=.65*(1.-smoothstep(.0,.015,abs(a-.369)));
       gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.84,.96,1.),.018*rays*fade*speedLines);
     }
   }
   gl_FragColor.rgb+=.0105*(fract(412.219*sin(dot(gl_FragCoord.xy,vec2(71.3,124.1))))-.5);
 }`})
 let w=0,h=0
 let clouds=2
 let gradePreset='cinematic'
 let volumetricPref=true
 function configure(v){
  const u=lens.uniforms
  u.bloomOn.value=v.bloom;u.contactOn.value=v.occlusion
  volumetricPref=v.volumetric!==false
  u.volumetricOn.value=volumetricPref&&!isSoftwareGl
  gradePreset=v.grading||'cinematic'
  clouds=v.clouds;u.cloudsOn.value=clouds>0
  const samples=isSoftwareGl?0:Math.min(renderer.capabilities.maxSamples,v.aa)
  if(main.samples!==samples){
   main.dispose()
   main.samples=samples
  }
 }
 function pass(mat,target){
  quad.material=mat;renderer.setRenderTarget(target);renderer.render(full,eye)
 }
 function render(scene,camera,strength=0,sway=0,weather=-1,time=0,arctic=false){
  const next=renderer.domElement
  if(w!==next.width||h!==next.height){
   w=next.width;h=next.height
   main.setSize(w,h)
   glow.setSize(Math.max(1,Math.ceil(w/4)),Math.max(1,Math.ceil(h/4)))
   ping.setSize(glow.width,glow.height)
   glowWide.setSize(Math.max(1,Math.ceil(w/8)),Math.max(1,Math.ceil(h/8)))
   pingWide.setSize(glowWide.width,glowWide.height)
   streak.setSize(glowWide.width,glowWide.height)
   texel.set(1/w,1/h)
  }
  const u=lens.uniforms
  u.speedLines.value=scene.userData.speedLines||0
  renderer.setRenderTarget(main);renderer.render(scene,camera)
  const info={...renderer.info.render}
  u.adapt.value=scene.userData.sunAdapt||0
  u.weather.value=weather
  u.arctic.value=arctic?1:0
  let storm=0,rain=0
  if(weather>=0){
    const climate=scene.userData.climate
    air.setup(camera,time,weather,w,h,climate,clouds)
    u.rays.value.copy(air.mat.uniforms.rays.value)
    u.cloudTime.value=climate.clock.value
    u.sunDir.value.copy(climate.sunDir.value)
    u.origin.value.copy(camera.position)
    u.hazeColor.value.copy(scene.fog.color)
    storm=climate.storm.value;rain=climate.rain.value
    u.atmos.value.set(storm,rain,climate.mist.value)
    if(clouds)pass(air.mat,air.target)
    // Project sun direction to screen UV for volumetric crepuscular rays
    camera.getWorldDirection(_camFwd)
    const forwardDot=_camFwd.dot(climate.sunDir.value)
    if(forwardDot>0.05){
      _sunWorld.copy(camera.position).addScaledVector(climate.sunDir.value,1000)
      _sunProj.copy(_sunWorld).project(camera)
      const su=_sunProj.x*0.5+0.5,sv=_sunProj.y*0.5+0.5
      u.sunUv.value.set(su,sv)
      const inScreen=Math.max(0,1-Math.max(Math.abs(su-0.5)-0.45,Math.abs(sv-0.5)-0.45)*1.4)
      u.sunVis.value=Math.min(1,forwardDot*1.45)*inScreen
    }else{
      u.sunVis.value=0
    }
  }else{
    u.sunVis.value=0
  }
  // Apply adaptive Color Grading preset modulated by Dusk, Arctic, Storm & Rain
  const gp=computeColorGradeParams(gradePreset,{dusk:Math.max(0,weather),arctic,storm,rain})
  u.gradeLift.value.set(gp.lift[0],gp.lift[1],gp.lift[2])
  u.gradeGamma.value.set(gp.gamma[0],gp.gamma[1],gp.gamma[2])
  u.gradeGain.value.set(gp.gain[0],gp.gain[1],gp.gain[2])
  u.gradeContrast.value=gp.contrast
  u.gradeSat.value=gp.saturation
  u.gradeVib.value=gp.vibrance
  u.gradeVignette.value=gp.vignette
  u.gradeAber.value=gp.aberration
  // Dual-tier HDR emissive bloom + horizontal anamorphic streak flare
  if(u.bloomOn.value){
    pass(bright,glow)
    copy.set(1/glow.width,0);blur.uniforms.src.value=glow.texture;pass(blur,ping)
    copy.set(0,1/glow.height);blur.uniforms.src.value=ping.texture;pass(blur,glow)
    // Wide outer atmospheric halo (downsampled blur pass)
    copy.set(1.6/glowWide.width,0);blur.uniforms.src.value=glow.texture;pass(blur,pingWide)
    copy.set(0,1.6/glowWide.height);blur.uniforms.src.value=pingWide.texture;pass(blur,glowWide)
    // Subtle anamorphic streak flare on ultra-hot peaks
    copy.set(1/streak.width,0);streakMat.uniforms.src.value=glowWide.texture;pass(streakMat,streak)
  }
  pass(lens,null)
  return info
 }
 function warmClouds(scene,camera){
  if(!clouds)return
  const prior=renderer.getRenderTarget()
  try{
    air.setup(camera,0,0,w,h,scene.userData.climate,clouds)
    pass(air.mat,air.target)
  }finally{renderer.setRenderTarget(prior)}
 }
 function warmOptics(){
  const priorTarget=renderer.getRenderTarget()
  const priorMat=quad.material
  try{
    renderer.setRenderTarget(glow)
    for(const mat of [bright,blur,streakMat,lens,air.mat]){
      quad.material=mat
      renderer.compile(full,eye)
    }
  }finally{
    quad.material=priorMat
    renderer.setRenderTarget(priorTarget)
  }
 }
 return {render,configure,warmClouds,warmOptics,get isSoftwareGl(){return isSoftwareGl}}
}
