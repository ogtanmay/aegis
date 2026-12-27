import * as T from 'three'

const clamp=T.MathUtils.clamp

// Pure arcade-sim Formula 1 vehicle dynamics & track-corridor physics.
// Decoupled from Three.js scene/DOM so acceleration, steering, DRS/ERS,
// gear shifting, and TecPro barrier deflection are 100% unit-testable.

export const F1_CAR_SPECS={
  maxSpeedBase:79.0,      // ~284 km/h without DRS/ERS
  maxSpeedDrs:96.5,       // ~347 km/h with DRS + ERS boost
  maxReverse:18.0,        // ~65 km/h reverse
  accelBase:32.0,         // snappy F1 launch & mid-range punch (m/s^2)
  accelDrs:42.0,          // ERS deployment boost
  brakeDecel:54.0,        // carbon-ceramic braking power
  coastDrag:6.8,          // aero drag when off-throttle
  offTrackDrag:15.5,      // gravel/run-off rolling drag
  steerMaxAngle:0.46,     // front wheel visual + turn authority (rad)
  steerRate:5.4,          // steering rack speed
  wheelRadius:0.36,       // Pirelli 18" F1 wheel radius (m)
  trackHalfAsphalt:12.2,  // asphalt half-width
  trackHalfKerb:14.4,     // outer edge of kerbs
  trackHalfBarrier:18.8   // TecPro safety barrier corridor half-width
}

/**
 * Project a world (x, z) coordinate onto the closed F1 circuit polyline.
 * Returns closest centerline point, forward tangent, right normal, signed lateral offset,
 * surface classification ('asphalt' | 'kerb' | 'runoff' | 'offtrack'), and spline index.
 */
export function projectPointToTrack(x,z,points,tangents,rights){
  let bestIdx=0
  let bestD2=Infinity
  const n=points.length
  for(let i=0;i<n;i++){
    const dx=x-points[i].x
    const dz=z-points[i].z
    const d2=dx*dx+dz*dz
    if(d2<bestD2){bestD2=d2;bestIdx=i}
  }
  const p=points[bestIdx]
  const t=tangents[bestIdx]
  const r=rights[bestIdx]
  const rx=x-p.x
  const rz=z-p.z
  const along=rx*t.x+rz*t.z
  const lateral=rx*r.x+rz*r.z
  const absLat=Math.abs(lateral)
  let surface='offtrack'
  if(absLat<=F1_CAR_SPECS.trackHalfAsphalt)surface='asphalt'
  else if(absLat<=F1_CAR_SPECS.trackHalfKerb)surface='kerb'
  else if(absLat<=F1_CAR_SPECS.trackHalfBarrier+2)surface='runoff'

  return {
    index:bestIdx,
    u:bestIdx/n,
    centerX:p.x+t.x*along,
    centerZ:p.z+t.z*along,
    tanX:t.x,
    tanZ:t.z,
    rightX:r.x,
    rightZ:r.z,
    lateral,
    distance:Math.sqrt(bestD2),
    surface
  }
}

/**
 * Compute realistic 8-speed F1 gear & normalized RPM (0.25..1.0) from forward speed (m/s).
 */
export function computeF1GearAndRpm(forwardSpeed){
  if(forwardSpeed<-0.5){
    return {gear:0,label:'R',rpm:clamp(0.32+Math.abs(forwardSpeed)/22,0.3,0.95)}
  }
  const speed=Math.max(0,forwardSpeed)
  // Gear ceiling speeds in m/s (roughly 0..347 km/h across 8 close-ratio F1 gears)
  const tops=[18,30,42,54,66,77,87,100]
  let gear=1
  for(let i=0;i<tops.length;i++){
    if(speed<=tops[i]){gear=i+1;break}
    gear=8
  }
  const prevTop=gear===1?0:tops[gear-2]*.76
  const span=Math.max(8,tops[gear-1]-prevTop)
  const rpm=clamp(0.28+((speed-prevTop)/span)*0.72,0.26,1.0)
  return {gear,label:String(gear),rpm}
}

/**
 * Item 73: Pure aerodynamic slipstream drafting calculator.
 * Returns speed bonus (+3.9 m/s ≈ +14 km/h) when within 18m directly behind an AI car.
 */
export function computeSlipstreamDrafting(x,z,fwdX,fwdZ,aiPositions=[]){
  for(const ai of aiPositions){
    if(!ai)continue
    const dx=ai.x-x,dz=ai.z-z
    const dist=Math.hypot(dx,dz)
    if(dist>2.5&&dist<=18){
      const dot=(dx*fwdX+dz*fwdZ)/dist
      if(dot>=.90){
        return {drafting:true,speedBonusMs:3.9,distance:dist}
      }
    }
  }
  return {drafting:false,speedBonusMs:0,distance:Infinity}
}

export function createF1CarState({x=-300,y=0.04,z=-1325,yaw=Math.PI*0.5}={}){
  return {
    x,y,z,
    yaw,          // heading where forward = (-sin(yaw), 0, -cos(yaw)) matching AEGIS yaw convention
    vx:0,vz:0,
    speed:0,      // signed forward speed (m/s)
    steer:0,      // smoothed front wheel steer angle (-1..1)
    wheelSpin:0,  // cumulative wheel rotation (rad)
    ers:1.0,      // rechargeable ERS/DRS battery (0..1)
    drsOpen:false,
    braking:false,
    gear:1,
    gearLabel:'1',
    rpm:0.28,
    surface:'asphalt',
    slip:0,       // lateral slide magnitude for tire audio / camera roll
    roll:0,       // chassis body roll
    pitch:0,      // dive under braking / squat under throttle
    barrierHit:0, // impulse magnitude when brushing TecPro barrier
    tireCompound:'soft', // 'soft' | 'medium'
    tireWear:0,          // 0 (fresh) .. 1 (worn)
    pitTimer:0,          // >0 while executing 2.5s pit stop
    inPitLane:false,
    slipstreaming:false,
    wetTrack:false
  }
}

export function triggerPitStop(state,nextCompound=null){
  state.pitTimer=2.5
  state.tireCompound=nextCompound||(state.tireCompound==='soft'?'medium':'soft')
  return state
}

export function stepF1CarPhysics(state,input,dt,trackData=null){
  const throttle=clamp(input.throttle||0,0,1)
  const brake=clamp(input.brake||0,0,1)
  const steerIn=clamp(input.steer||0,-1,1)
  const boostReq=!!input.boost
  const holdGrid=!!input.holdGrid
  const wet=!!(input.wetTrack||state.wetTrack)
  state.wetTrack=wet

  state.barrierHit=0

  // Item 72: 2.5-second animated pit stop refilling ERS & fresh compound tires
  if(state.pitTimer>0){
    state.pitTimer=Math.max(0,state.pitTimer-dt)
    state.vx*=Math.exp(-dt*8);state.vz*=Math.exp(-dt*8);state.speed=0
    state.ers=Math.min(1,state.ers+dt*.55)
    state.tireWear=Math.max(0,state.tireWear-dt*.55)
    if(state.pitTimer===0){
      state.ers=1
      state.tireWear=0
    }
    return state
  }

  const steerBlend=1-Math.exp(-dt*F1_CAR_SPECS.steerRate*1.9)
  state.steer+=(steerIn-state.steer)*steerBlend

  if(holdGrid){
    state.vx=0;state.vz=0;state.speed=0
    state.drsOpen=false;state.braking=brake>0.1
    state.gear=1;state.gearLabel='1'
    state.rpm=clamp(0.32+throttle*0.56,0.3,0.92)
    state.pitch+=(throttle*-0.015-state.pitch)*(1-Math.exp(-dt*8))
    state.roll*=Math.exp(-dt*10)
    return state
  }

  const fwdX=-Math.sin(state.yaw)
  const fwdZ=-Math.cos(state.yaw)
  const rightX=Math.cos(state.yaw)
  const rightZ=-Math.sin(state.yaw)

  let vFwd=state.vx*fwdX+state.vz*fwdZ
  let vLat=state.vx*rightX+state.vz*rightZ

  let proj=null
  if(trackData?.points?.length){
    proj=projectPointToTrack(state.x,state.z,trackData.points,trackData.tangents,trackData.rights)
    state.surface=proj.surface
  }else{
    state.surface='asphalt'
  }

  // Item 73: Aerodynamic Slipstream Drafting (<18m behind AI -> +14 km/h)
  const draft=computeSlipstreamDrafting(state.x,state.z,fwdX,fwdZ,input.aiPositions||[])
  state.slipstreaming=draft.drafting

  const canDrs=boostReq&&throttle>0.1&&vFwd>14&&state.ers>0.03
  state.drsOpen=canDrs
  if(canDrs){
    state.ers=Math.max(0,state.ers-dt*0.24)
  }else{
    const regen=(brake>0.1&&vFwd>8?0.34:0.11)
    state.ers=Math.min(1,state.ers+dt*regen)
  }

  // Item 72: Tire wear accumulation (soft grips higher, wears faster; medium endures longer)
  const wearRate=state.tireCompound==='soft'?.0042:.0024
  if(Math.abs(vFwd)>8){
    state.tireWear=clamp(state.tireWear+wearRate*(1+Math.abs(state.steer)*.8)*dt,0,1)
  }
  const compoundBonus=state.tireCompound==='soft'?1.03:1.0
  const wearPenalty=1-state.tireWear*.12
  const pitLimiter=state.inPitLane?22:999

  const maxSpeed=Math.min(pitLimiter,(canDrs?F1_CAR_SPECS.maxSpeedDrs:F1_CAR_SPECS.maxSpeedBase)*compoundBonus*wearPenalty+draft.speedBonusMs)
  const offTrack=state.surface==='runoff'||state.surface==='offtrack'
  const effectiveMax=offTrack?maxSpeed*0.72:maxSpeed

  state.braking=false
  if(throttle>0.02){
    const accel=(canDrs?F1_CAR_SPECS.accelDrs:F1_CAR_SPECS.accelBase)*(wet?.90:1)
    const speedRatio=clamp(vFwd/effectiveMax,0,1.2)
    const torque=Math.max(0.14,1-speedRatio*0.78)
    vFwd+=throttle*accel*torque*dt
    if(vFwd>effectiveMax){
      vFwd+=(effectiveMax-vFwd)*(1-Math.exp(-dt*3.5))
    }
  }
  if(brake>0.02){
    if(vFwd>1.2){
      state.braking=true
      vFwd=Math.max(0,vFwd-brake*F1_CAR_SPECS.brakeDecel*(wet?.78:1)*dt)
    }else{
      vFwd=Math.max(-F1_CAR_SPECS.maxReverse,vFwd-brake*22*dt)
    }
  }

  const drag=(offTrack?F1_CAR_SPECS.offTrackDrag:F1_CAR_SPECS.coastDrag)*(throttle<0.05?1.15:0.22)
  if(Math.abs(vFwd)>0.01){
    const sign=Math.sign(vFwd)
    const nextMag=Math.max(0,Math.abs(vFwd)-drag*dt)
    vFwd=sign*nextMag
  }

  const absSpeed=Math.abs(vFwd)
  if(absSpeed>0.25){
    const speedNorm=clamp(absSpeed/82,0,1)
    const yawRateMax=(2.55-speedNorm*1.02)*(wet?.84:1)*wearPenalty
    const turnDir=vFwd>=0?1:-1
    const lowSpeedRamp=clamp(absSpeed/5.5,0,1)
    const deltaYaw=-state.steer*yawRateMax*lowSpeedRamp*turnDir*dt
    state.yaw+=deltaYaw
  }

  const nFwdX=-Math.sin(state.yaw)
  const nFwdZ=-Math.cos(state.yaw)
  const nRightX=Math.cos(state.yaw)
  const nRightZ=-Math.sin(state.yaw)

  if(absSpeed>20&&Math.abs(state.steer)>0.25){
    vFwd*=1-Math.abs(state.steer)*0.075*dt
  }

  const lateralGrip=(offTrack?4.5:11.5)*(wet?.62:1)*wearPenalty
  vLat*=Math.exp(-dt*lateralGrip)

  state.vx=nFwdX*vFwd+nRightX*vLat
  state.vz=nFwdZ*vFwd+nRightZ*vLat
  state.x+=state.vx*dt
  state.z+=state.vz*dt

  if(proj&&proj.distance<42){
    const afterProj=projectPointToTrack(state.x,state.z,trackData.points,trackData.tangents,trackData.rights)
    const maxLat=F1_CAR_SPECS.trackHalfBarrier-1.25
    if(Math.abs(afterProj.lateral)>maxLat){
      const side=Math.sign(afterProj.lateral)
      state.x=afterProj.centerX+afterProj.rightX*side*maxLat
      state.z=afterProj.centerZ+afterProj.rightZ*side*maxLat
      const outVel=state.vx*afterProj.rightX*side+state.vz*afterProj.rightZ*side
      if(outVel>0){
        state.barrierHit=Math.min(1,outVel/24)
        state.vx-=afterProj.rightX*side*outVel*1.22
        state.vz-=afterProj.rightZ*side*outVel*1.22
        state.vx*=0.84
        state.vz*=0.84
      }
      vFwd=state.vx*nFwdX+state.vz*nFwdZ
    }
  }

  state.speed=vFwd
  state.wheelSpin+=(vFwd/F1_CAR_SPECS.wheelRadius)*dt
  state.slip=clamp(Math.abs(vLat)/12+Math.abs(state.steer)*clamp(absSpeed/70,0,1)*0.35,0,1)

  const targetPitch=state.braking?0.036:(throttle>0.1?-0.022*(canDrs?1.35:1):0)
  const targetRoll=-state.steer*clamp(absSpeed/60,0,1)*0.048
  state.pitch+=(targetPitch-state.pitch)*(1-Math.exp(-dt*10))
  state.roll+=(targetRoll-state.roll)*(1-Math.exp(-dt*10))

  const trans=computeF1GearAndRpm(vFwd)
  state.gear=trans.gear
  state.gearLabel=trans.label
  state.rpm=trans.rpm

  return state
}
