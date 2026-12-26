import * as T from 'three'

// Pure Formula 1 Coastal Grand Prix track geometry math, checkpoint & race state machine.
// Situated at the northern coastal border of the city just west/north of Northstar Pier
// (z < -1255, completely outside the downtown city block grid z >= -1236).

export const F1_STORAGE_KEY='aegis.f1BestLap.v1'
export const F1_TOTAL_LAPS=3
export const F1_TRACK_WIDTH=24
export const F1_DECK_Y=0

// Control points (x, z) forming a fast, flowing ~2.2 km coastal Formula 1 Grand Prix loop:
//  - Main Start/Finish Straight along z = -1325 heading west (overlooking Northstar Pier across the bay!)
//  - Turn 1–2 Heavy Braking Chicane at the northwest cape
//  - Sweeping Outer Harbor Esses & Hairpin at z = -1755
//  - Long Coastal Back Straight (DRS Zone 2) heading east
//  - Technical Marina S-Curves & Final Sweeper back onto the Start/Finish straight
export const F1_WAYPOINTS=[
  [-300,-1325], // Start/Finish Straight (Grid)
  [-490,-1325], // End of Main Straight -> T1 braking zone
  [-675,-1335], // T1 Fast Left-Right entry
  [-815,-1380], // T2 West Cape Apex
  [-885,-1495], // T3 Coastal Sweeper
  [-845,-1630], // T4 Outer Bay Curve
  [-735,-1735], // T5 Harbor Hairpin entry
  [-560,-1748], // T6 Back Straight entry
  [-365,-1715], // T7 Back Straight DRS
  [-235,-1635], // T8 East Marina Sweeper
  [-265,-1515], // T9–T10 Technical Chicane Infield
  [-395,-1480], // T11 Inner Apex
  [-225,-1415], // T12 Final Parabolica Entry
  [-210,-1342]  // Final Corner Exit onto Main Straight
]

export function createF1Spline(){
  const pts=F1_WAYPOINTS.map(([x,z])=>new T.Vector3(x,F1_DECK_Y,z))
  return new T.CatmullRomCurve3(pts,true,'centripetal',.5)
}

export function sampleF1Track(spline,samples=240){
  const points=[],tangents=[],rights=[]
  const up=new T.Vector3(0,1,0)
  for(let i=0;i<samples;i++){
    const u=i/samples
    const p=spline.getPointAt(u)
    const t=spline.getTangentAt(u).setY(0).normalize()
    const r=new T.Vector3().crossVectors(t,up).normalize()
    points.push(p);tangents.push(t);rights.push(r)
  }
  return {points,tangents,rights,length:spline.getLength()}
}

export function computeF1DeckBounds(points,margin=46){
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  for(const p of points){
    if(p.x<minX)minX=p.x
    if(p.x>maxX)maxX=p.x
    if(p.z<minZ)minZ=p.z
    if(p.z>maxZ)maxZ=p.z
  }
  return {
    minX:minX-margin,
    maxX:maxX+margin,
    minZ:minZ-margin,
    maxZ:Math.min(-1248,maxZ+margin)
  }
}

export function isOnF1Ground(x,z,bounds,points,trackHalf=38){
  // Connecting coastal entry causeway from Northstar Pier shoreline (-345..-255, z=-1236..-1310)
  if(x>=-345&&x<=-255&&z<=-1230&&z>=-1325)return true
  if(x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ)return false
  // Broad coastal peninsula deck hugging the entire F1 circuit + paddock area
  if(x>=-915&&x<=-175&&z>=-1780&&z<=-1275)return true
  const r2=trackHalf*trackHalf
  for(let i=0;i<points.length;i+=2){
    const dx=x-points[i].x,dz=z-points[i].z
    if(dx*dx+dz*dz<=r2)return true
  }
  return false
}

export function formatF1Time(sec){
  if(!Number.isFinite(sec)||sec<0)return '--:--.--'
  const mins=Math.floor(sec/60)
  const rem=sec-mins*60
  const whole=Math.floor(rem)
  const hundredths=Math.floor((rem-whole)*100)
  return `${mins}:${String(whole).padStart(2,'0')}.${String(hundredths).padStart(2,'0')}`
}

export function loadBestF1Lap(storage=globalThis.localStorage){
  try{
    const raw=storage?.getItem?.(F1_STORAGE_KEY)
    const val=raw?Number(raw):NaN
    return Number.isFinite(val)&&val>3?val:null
  }catch{return null}
}

export function saveBestF1Lap(seconds,storage=globalThis.localStorage){
  if(!Number.isFinite(seconds)||seconds<=3)return false
  try{
    storage?.setItem?.(F1_STORAGE_KEY,seconds.toFixed(3))
    return true
  }catch{return false}
}

/**
 * Pure F1 race state machine (countdown -> racing 3 laps -> finished).
 * Tracks checkpoints, sector splits, best lap, and position vs AI F1 cars.
 */
export function createF1RaceState({checkpointCount=14,totalLaps=F1_TOTAL_LAPS,storage}={}){
  const aiSpecs=[
    {name:'STARK GP #42',color:0xd82828,accent:0xf4c44e,speedU:.0215,lane:-3.8,u:.006},
    {name:'APEX CARBON #07',color:0x1b74e8,accent:0x66e8ff,speedU:.0204,lane:3.8,u:.003},
    {name:'SOLARIS RACING #19',color:0xf28c18,accent:0x161920,speedU:.0194,lane:-1.4,u:.0005}
  ]

  let phase='idle' // 'idle' | 'countdown' | 'racing' | 'finished'
  let countdown=0
  let totalTime=0
  let lapTime=0
  let lap=1
  let nextGate=0
  let sectorStart=0
  let lastSector=0
  let bestLap=loadBestF1Lap(storage)
  let finishRank=1
  let prevLights=0
  const aiCars=aiSpecs.map(s=>({...s,lap:1,progress:s.u}))

  function start(){
    phase='countdown'
    countdown=3.2
    totalTime=0
    lapTime=0
    lap=1
    nextGate=0
    sectorStart=0
    lastSector=0
    finishRank=1
    prevLights=0
    aiCars.forEach((c,i)=>{
      c.u=aiSpecs[i].u
      c.lap=1
      c.progress=c.u
    })
  }

  function stop(){
    phase='idle'
    countdown=0
  }

  function playerProgress(){
    return (lap-1)+(nextGate/checkpointCount)
  }

  function computePosition(){
    const p=playerProgress()
    let rank=1
    for(const c of aiCars){
      if(c.progress>p)rank++
    }
    return rank
  }

  function getStartLights(){
    if(phase!=='countdown')return 0
    // 5 red FIA start gantry lights light up sequentially during countdown
    const elapsed=3.2-countdown
    if(elapsed<0)return 0
    return Math.min(5,Math.floor(elapsed/.56)+1)
  }

  function step(dt,{hitGate=false}={}){
    const events=[]
    if(phase==='idle'){
      // Cruise AI F1 cars around the circuit in free roam so the track feels alive!
      for(const c of aiCars){
        c.u=(c.u+c.speedU*.72*dt)%1
        c.progress=c.u
      }
      return {phase,events,lights:0,position:1}
    }

    if(phase==='countdown'){
      countdown-=dt
      const lights=getStartLights()
      if(lights>prevLights){
        prevLights=lights
        events.push({type:'light',lights})
      }
      if(countdown<=0){
        phase='racing'
        countdown=0
        events.push({type:'go'})
      }
      return {phase,events,lights:phase==='countdown'?lights:0,position:computePosition()}
    }

    if(phase==='racing'){
      totalTime+=dt
      lapTime+=dt
      for(const c of aiCars){
        const prevU=c.u
        c.u=(c.u+c.speedU*dt)%1
        if(c.u<prevU)c.lap++
        c.progress=(c.lap-1)+c.u
      }
      if(hitGate){
        nextGate++
        const s1=Math.floor(checkpointCount/3)
        const s2=Math.floor((checkpointCount*2)/3)
        if(nextGate===s1||nextGate===s2){
          const split=lapTime-sectorStart
          sectorStart=lapTime
          lastSector=nextGate===s1?1:2
          events.push({type:'sector',sector:lastSector,split})
        }
        if(nextGate>=checkpointCount){
          const finishedLapTime=lapTime
          let isRecord=false
          if(bestLap===null||finishedLapTime<bestLap){
            bestLap=finishedLapTime
            saveBestF1Lap(bestLap,storage)
            isRecord=true
          }
          if(lap>=totalLaps){
            phase='finished'
            finishRank=computePosition()
            events.push({type:'finish',totalTime,lapTime:finishedLapTime,bestLap,isRecord,position:finishRank})
          }else{
            lap++
            nextGate=0
            lapTime=0
            sectorStart=0
            events.push({type:'lap',lap,lapTime:finishedLapTime,bestLap,isRecord})
          }
        }else{
          events.push({type:'gate',gate:nextGate,total:checkpointCount})
        }
      }
      return {phase,events,lights:0,position:computePosition()}
    }

    // Finished: keep AI cars on cooldown lap
    for(const c of aiCars){
      c.u=(c.u+c.speedU*.65*dt)%1
    }
    return {phase,events,lights:0,position:finishRank}
  }

  return {
    start,stop,step,computePosition,getStartLights,
    aiCars,
    get phase(){return phase},
    get active(){return phase==='countdown'||phase==='racing'},
    get countdown(){return countdown},
    get lap(){return lap},
    get totalLaps(){return totalLaps},
    get nextGate(){return nextGate},
    get checkpointCount(){return checkpointCount},
    get totalTime(){return totalTime},
    get lapTime(){return lapTime},
    get bestLap(){return bestLap},
    get position(){return phase==='finished'?finishRank:computePosition()}
  }
}
