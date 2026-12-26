import * as T from 'three'

// Zero-404 Procedural PBR Texture Suite.
// Generates seamless, tileable albedo (sRGB), tangent-space normal (linear),
// and roughness (linear) CanvasTextures for hero architectural & terrain surfaces.
// Safely returns null maps in non-DOM (Node test) environments.

export const PBR_SURFACE_SPECS = Object.freeze({
  darkMarble:   {size:256, repeat:[2,2], metalness:.22, roughness:.18, clearcoat:.65, clearcoatRoughness:.09},
  lightMarble:  {size:256, repeat:[3,3], metalness:.10, roughness:.24, clearcoat:.45, clearcoatRoughness:.14},
  brushedSteel: {size:256, repeat:[2,4], metalness:.88, roughness:.26, anisotropy:.65},
  walnutWood:   {size:256, repeat:[2,1], metalness:.06, roughness:.48, clearcoat:.28, clearcoatRoughness:.26},
  concrete:     {size:256, repeat:[4,4], metalness:.06, roughness:.86},
  wovenFabric:  {size:128, repeat:[4,4], metalness:.02, roughness:.90},
  snow:         {size:256, repeat:[18,18], metalness:.03, roughness:.76},
  glacierIce:   {size:256, repeat:[4,4], metalness:.18, roughness:.14, clearcoat:.85, clearcoatRoughness:.06}
})

function makeSeededRand(seed){
  let s=(seed>>>0)||1
  return ()=>{
    s=(Math.imul(s,1664525)+1013904223)>>>0
    return s/4294967296
  }
}

// Tileable 2D value noise over periodic grid [0, period)
function makeTileableNoise(period,seed){
  const rand=makeSeededRand(seed)
  const g=new Float32Array(period*period)
  for(let i=0;i<g.length;i++)g[i]=rand()
  const at=(ix,iy)=>g[((iy%period+period)%period)*period+((ix%period+period)%period)]
  return (u,v)=>{
    const x=u*period,y=v*period
    const ix=Math.floor(x),iy=Math.floor(y)
    const fx=x-ix,fy=y-iy
    const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy)
    const n00=at(ix,iy),n10=at(ix+1,iy),n01=at(ix,iy+1),n11=at(ix+1,iy+1)
    return (n00*(1-sx)+n10*sx)*(1-sy)+(n01*(1-sx)+n11*sx)*sy
  }
}

function makeFbm(basePeriod,octaves,seed){
  const layers=[]
  let amp=1,total=0
  for(let i=0;i<octaves;i++){
    layers.push({fn:makeTileableNoise(basePeriod<<i,seed+i*7919),amp})
    total+=amp
    amp*=.5
  }
  return (u,v)=>{
    let sum=0
    for(const l of layers)sum+=l.fn(u,v)*l.amp
    return sum/total
  }
}

// Exported pure height/channel evaluator for unit tests
export function sampleProceduralHeight(kind,u,v){
  const uu=((u%1)+1)%1,vv=((v%1)+1)%1
  if(kind==='darkMarble'||kind==='lightMarble'){
    const f1=makeFbm(4,3,kind==='darkMarble'?101:202)
    const vein=Math.abs(Math.sin((uu*2+vv*1.3+f1(uu,vv)*1.6)*Math.PI))
    return Math.pow(Math.min(1,vein),0.32)
  }
  if(kind==='brushedSteel'){
    const n=makeTileableNoise(16,303)(uu*1,vv*6)
    const seam=(uu<0.02||uu>0.98||vv<0.015||vv>0.985)?0.18:1
    return (.55+.35*n)*seam
  }
  if(kind==='walnutWood'){
    const warp=makeFbm(4,3,404)(uu,vv)
    const ring=.5+.5*Math.sin((vv*9+warp*2.4)*Math.PI*2)
    return .25+.7*ring
  }
  return .5
}

// Build tangent-space normal map from a tileable scalar height array [0..1]
function buildNormalData(height,size,strength=2.2){
  const data=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++){
    const ym=(y-1+size)%size,yp=(y+1)%size
    for(let x=0;x<size;x++){
      const xm=(x-1+size)%size,xp=(x+1)%size
      const dx=(height[y*size+xp]-height[y*size+xm])*strength
      const dy=(height[yp*size+x]-height[ym*size+x])*strength
      let nx=-dx,ny=-dy,nz=1
      const inv=1/Math.hypot(nx,ny,nz)
      nx*=inv;ny*=inv;nz*=inv
      const k=(y*size+x)*4
      data[k]=Math.round((nx*.5+.5)*255)
      data[k+1]=Math.round((ny*.5+.5)*255)
      data[k+2]=Math.round((nz*.5+.5)*255)
      data[k+3]=255
    }
  }
  return data
}

function makeCanvasTex(data,size,isSRGB,repeat,anisotropy){
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.set(repeat[0],repeat[1])
  tex.colorSpace=isSRGB?T.SRGBColorSpace:T.NoColorSpace
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  if(anisotropy>1)tex.anisotropy=anisotropy
  tex.needsUpdate=true
  return tex
}

function generateSet(kind,anisotropy){
  const spec=PBR_SURFACE_SPECS[kind]
  const N=spec.size
  const albedo=new Uint8Array(N*N*4)
  const rough=new Uint8Array(N*N*4)
  const height=new Float32Array(N*N)
  const fbmA=makeFbm(4,4,(kind.length*131+kind.charCodeAt(0)*37)>>>0)
  const fbmB=makeFbm(8,3,(kind.length*977+kind.charCodeAt(1)*71)>>>0)
  const rand=makeSeededRand(kind.length*4099+kind.charCodeAt(0)*19)
  const brushNoise=kind==='brushedSteel'?makeTileableNoise(64,77):null

  for(let y=0;y<N;y++){
    const v=y/N
    for(let x=0;x<N;x++){
      const u=x/N
      const i=y*N+x,k=i*4
      const n1=fbmA(u,v),n2=fbmB(u,v)
      let r=128,g=128,b=128,h=.5,rg=128

      if(kind==='darkMarble'){
        const warp=n1*1.75+n2*.42
        const v1=Math.pow(Math.abs(Math.sin((u*2+v+warp)*Math.PI)),0.22)
        const v2=Math.pow(Math.abs(Math.sin((u*3-v*2+warp*.85)*Math.PI)),0.14)
        const vein=1-Math.min(v1,v2)
        const gold=vein*vein*(.55+.45*n2)
        r=Math.round(24+16*n1+175*gold)
        g=Math.round(28+18*n1+160*gold)
        b=Math.round(35+20*n1+142*gold)
        h=.65-.22*vein+.08*n2
        rg=Math.round((.14+.16*vein+.05*n2)*255)
      }else if(kind==='lightMarble'){
        const warp=n1*1.65+n2*.35
        const v1=Math.pow(Math.abs(Math.sin((u*2+v*1.4+warp)*Math.PI)),0.24)
        const v2=Math.pow(Math.abs(Math.sin((u-v*2+warp*.7)*Math.PI)),0.18)
        const vein=1-Math.min(v1,v2)
        // Subtle architectural tile seams every half UV
        const tile=(u<.014||v<.014||Math.abs(u-.5)<.01||Math.abs(v-.5)<.01)?1:0
        const base=210+26*n1-58*vein-38*tile
        r=Math.round(base)
        g=Math.round(base+2-4*vein)
        b=Math.round(base+8-6*vein)
        h=.72-.15*vein-.28*tile+.06*n2
        rg=Math.round((.20+.22*vein+.25*tile)*255)
      }else if(kind==='brushedSteel'){
        const brush=brushNoise(u*.08,v*1)
        const fine=(rand()-.5)*.06
        const seamX=(u<.018||u>.982||Math.abs(u-.5)<.011)?1:0
        const seamY=(v<.014||v>.986)?1:0
        const seam=Math.max(seamX,seamY)
        const tone=(102+48*brush+18*n1-46*seam+fine*80)
        r=Math.round(tone*.92)
        g=Math.round(tone*.98)
        b=Math.round(tone*1.08)
        h=.55+.16*brush-.38*seam
        rg=Math.round((.22+.18*(1-brush)+.26*seam)*255)
      }else if(kind==='walnutWood'){
        const grain=.5+.5*Math.sin((v*10+n1*2.6+n2*.45)*Math.PI*2)
        const pore=.5+.5*Math.sin(u*Math.PI*32+n2*6)
        const t=.25+.55*grain+.2*pore
        r=Math.round(52+46*t)
        g=Math.round(33+29*t)
        b=Math.round(20+17*t)
        h=.35+.45*grain+.15*pore
        rg=Math.round((.38+.26*(1-grain))*255)
      }else if(kind==='concrete'){
        const pit=n2<.28?(.28-n2)*2.2:0
        const seam=(u<.01||v<.01)?1:0
        const base=138+42*n1-34*pit-36*seam+(rand()-.5)*14
        r=Math.round(base*.97)
        g=Math.round(base*.99)
        b=Math.round(base*1.03)
        h=.55+.22*n1-.30*pit-.35*seam
        rg=Math.round((.74+.2*n2+.1*seam)*255)
      }else if(kind==='wovenFabric'){
        const wx=Math.sin(u*Math.PI*32)
        const wy=Math.sin(v*Math.PI*32)
        const weave=(wx*wy)*.5+.5
        const base=44+22*weave+12*n1
        r=Math.round(base*.94)
        g=Math.round(base*1.0)
        b=Math.round(base*1.12)
        h=.3+.6*weave
        rg=Math.round((.84+.14*(1-weave))*255)
      }else if(kind==='snow'){
        const drift=.5+.5*Math.sin((u*2+n1*1.4)*Math.PI*2)
        const sparkle=rand()>.992?1:0
        const base=220+24*n1+10*drift
        r=Math.round(Math.min(255,base*.95+sparkle*35))
        g=Math.round(Math.min(255,base*.98+sparkle*30))
        b=Math.round(Math.min(255,base*1.04+sparkle*25))
        h=.4+.4*drift+.2*n2
        rg=Math.round((sparkle?.12:(.72+.18*n2))*255)
      }else if(kind==='glacierIce'){
        const crack1=Math.pow(Math.abs(Math.sin((u*3+v*2+n1*2.1)*Math.PI)),0.16)
        const crack2=Math.pow(Math.abs(Math.sin((u*2-v*4+n2*1.4)*Math.PI)),0.12)
        const crack=1-Math.min(crack1,crack2)
        r=Math.round(112+55*n1+80*crack)
        g=Math.round(192+34*n1+48*crack)
        b=Math.round(234+18*n1+18*crack)
        h=.68-.32*crack+.1*n2
        rg=Math.round((.08+.42*crack+.08*n2)*255)
      }

      albedo[k]=Math.max(0,Math.min(255,r))
      albedo[k+1]=Math.max(0,Math.min(255,g))
      albedo[k+2]=Math.max(0,Math.min(255,b))
      albedo[k+3]=255
      height[i]=h
      const rc=Math.max(0,Math.min(255,rg))
      rough[k]=rc;rough[k+1]=rc;rough[k+2]=rc;rough[k+3]=255
    }
  }

  const normalStrength=kind==='snow'?1.35:kind==='brushedSteel'?1.6:kind==='darkMarble'?1.15:2.2
  const normalData=buildNormalData(height,N,normalStrength)
  return {
    map:makeCanvasTex(albedo,N,true,spec.repeat,anisotropy),
    normalMap:makeCanvasTex(normalData,N,false,spec.repeat,anisotropy),
    roughnessMap:makeCanvasTex(rough,N,false,spec.repeat,anisotropy),
    spec
  }
}

export function createPbrTextureSuite({maxAnisotropy=4}={}){
  const canTex=typeof document!=='undefined'&&typeof Uint8Array!=='undefined'
  const cache=new Map()
  const aniso=Math.max(1,Math.min(16,maxAnisotropy|0))

  function get(kind){
    if(!canTex||!PBR_SURFACE_SPECS[kind])return null
    if(!cache.has(kind))cache.set(kind,generateSet(kind,aniso))
    return cache.get(kind)
  }

  function applyToMaterial(mat,kind,{normalScale=0.85,roughness=1.0,tint=null}={}){
    const set=get(kind)
    if(!set||!mat)return mat
    mat.map=set.map
    mat.normalMap=set.normalMap
    mat.normalScale=new T.Vector2(normalScale,normalScale)
    mat.roughnessMap=set.roughnessMap
    mat.roughness=roughness
    if(tint!==null)mat.color.setHex(tint)
    else mat.color.setHex(0xffffff)
    if(set.spec.metalness!==undefined&&mat.metalness!==undefined)mat.metalness=set.spec.metalness
    if(mat.isMeshPhysicalMaterial){
      if(set.spec.clearcoat!==undefined)mat.clearcoat=set.spec.clearcoat
      if(set.spec.clearcoatRoughness!==undefined)mat.clearcoatRoughness=set.spec.clearcoatRoughness
      if(set.spec.anisotropy!==undefined)mat.anisotropy=set.spec.anisotropy
    }
    mat.needsUpdate=true
    return mat
  }

  function dispose(){
    for(const set of cache.values()){
      set.map.dispose()
      set.normalMap.dispose()
      set.roughnessMap.dispose()
    }
    cache.clear()
  }

  return {get,applyToMaterial,dispose,specs:PBR_SURFACE_SPECS}
}
