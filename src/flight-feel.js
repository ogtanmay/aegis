import * as T from 'three'

const clamp=T.MathUtils.clamp
const smoothstep=T.MathUtils.smoothstep

// Pure aerodynamic flight-feel, 3-state repulsor flight model (F1-F6),
// wall-graze deflection, dorsal aero-flaps, and cinematic chase-camera math.
// Decoupled from Three.js scene/DOM for deterministic unit testing.

/**
 * F1/F2/F4: Classify the current repulsor flight state into crisp, readable states:
 * - 'ground': on foot
 * - 'dive': high-speed aerodynamic power-dive
 * - 'airbrake': movie-style hard deceleration with flared dorsal flaps
 * - 'mach': Mach afterburner surge (Shift held at high speed)
 * - 'cruise': unlimited high-speed repulsor cruise (horizontal travel without boost lockout)
 * - 'hover': precision combat hover
 */
export function classifyFlightState({
  flying=false,speed=0,burning=false,airbraking=false,diving=false,moveLen=0
}={}){
  if(!flying)return 'ground'
  if(diving)return 'dive'
  if(airbraking&&speed>14)return 'airbrake'
  if(burning&&speed>42)return 'mach'
  if(speed>18||moveLen>.25)return 'cruise'
  return 'hover'
}

/**
 * F3: Sustained G-Force Banking coordinated turn yaw-assist.
 * Replaces involuntary auto-360° rolls with fighter-jet bank-to-turn yaw carving.
 */
export function computeFlightTurnAssist({
  flying=false,burning=false,diving=false,speed=0,side=0,look=false,aim=0,dt=0,airbraking=false
}={}){
  if(!flying||diving||aim>.35||!side||look)return 0
  const speedWeight=smoothstep(speed,14,64)
  if(!speedWeight)return 0
  // Extra yaw authority when airbraking into a tight skyscraper hairpin turn
  const rate=(burning?1.08:airbraking?1.24:.62)*speedWeight
  return -side*rate*dt
}

/**
 * F1/F2/F4: Next-Gen Repulsor Flight Velocity Step
 * - High-authority centripetal carving so turns feel razor-sharp while accelerating
 * - Momentum Glide: releasing controls coasts smoothly with aerodynamic drag instead of abrupt snap-stop
 * - Movie-Style Airbrake: holding Alt or S at speed flares dorsal flaps for crisp stopping power
 * - Aerodynamic Power-Dive & Slingshot energy buildup
 */
// Grounded top airspeed ceiling: ~400 km/h (111.12 m/s) so city flight feels weighty and immersive.
export const MAX_FLIGHT_SPEED=111.12

export function stepFlightVelocity(vel,dest,{
  dt=1/60,burning=false,throttle=4.1,boostCap=108,pitch=0,boostLift=0,climb=0,heading,
  airbraking=false,gliding=false,powerMult=1,diveEnergy=0,maxSpeed=MAX_FLIGHT_SPEED
}={}){
  const cap=Math.min(maxSpeed,MAX_FLIGHT_SPEED)
  const clampedBoost=Math.min(boostCap,cap)
  const target=dest.clone()
  if(boostLift>0&&climb>=0)target.y=Math.max(target.y,8.5*boostLift/.22)

  // Diving while boosting converts gravity into grounded peak airspeed up to the 400 km/h cap
  if(burning&&pitch<-.14&&heading){
    const diveFactor=clamp((-pitch-.14)/.72,0,1)
    const bonus=clampedBoost*.14*diveFactor*powerMult
    target.addScaledVector(heading,bonus)
  }

  // Slingshot climb boost when pulling out of a power-dive
  if(diveEnergy>.05&&pitch>.12&&heading){
    const pullOut=clamp((pitch-.12)/.65,0,1)*clamp(diveEnergy,0,1)
    target.addScaledVector(heading,clampedBoost*.18*pullOut)
    target.y+=14*pullOut
  }

  if(target.length()>cap)target.setLength(cap)

  const curSpeed=vel.length()
  const tgtSpeed=target.length()

  // F2: Movie-Style Airbrake Stop (crisp retro-thruster deceleration)
  if(airbraking&&curSpeed>2){
    const brakeRate=curSpeed>55?6.8:9.2
    const bleed=Math.exp(-dt*brakeRate)
    vel.multiplyScalar(bleed)
    if(tgtSpeed>1)vel.lerp(target,1-Math.exp(-dt*3.4))
    if(vel.length()>cap)vel.setLength(cap)
    return vel
  }

  // F2: Momentum Glide when releasing movement keys at speed (smooth inertial coast)
  if(tgtSpeed<.05){
    const decelRate=gliding&&curSpeed>12?1.55:curSpeed>28?2.6:6.4
    vel.lerp(target,1-Math.exp(-dt*decelRate))
    return vel
  }

  // Decompose into directional carve (high authority) + punchy throttle ramp
  if(curSpeed>6&&tgtSpeed>6){
    const curDir=vel.clone().divideScalar(curSpeed)
    const tgtDir=target.clone().divideScalar(tgtSpeed)
    const align=clamp(curDir.dot(tgtDir),-1,1)

    const carveRate=(burning?(9.4+throttle*.78):7.8)*clamp(powerMult,.8,1.35)
    const dirBlend=1-Math.exp(-dt*carveRate)
    curDir.lerp(tgtDir,dirBlend)
    if(curDir.lengthSq()>1e-6)curDir.normalize()

    const turningLoad=clamp((1-align)*.5,0,1)
    const cornerSpeed=tgtSpeed*(1-.09*turningLoad)
    const accelRate=(burning?(tgtSpeed>curSpeed?throttle*1.36:throttle*.88):6.4)*clamp(powerMult,.8,1.35)
    const nextSpeed=Math.min(cap,curSpeed+(cornerSpeed-curSpeed)*(1-Math.exp(-dt*accelRate)))

    vel.copy(curDir).multiplyScalar(nextSpeed)
    return vel
  }

  const rate=(burning?throttle*1.28:6.2)*clamp(powerMult,.8,1.35)
  vel.lerp(target,1-Math.exp(-dt*rate))
  if(vel.length()>cap)vel.setLength(cap)
  return vel
}

/**
 * F5: Smart Wall-Graze Deflection
 * At glancing impact angles against skyscrapers, slide smoothly along the facade
 * preserving ~88% speed and triggering facade sparks instead of stopping dead.
 */
export function computeWallGraze(vel,normal){
  const speed=vel.length()
  if(speed<14||!normal)return {grazed:false,severity:0}
  const n=normal.clone()
  if(n.lengthSq()<1e-6)return {grazed:false,severity:0}
  n.normalize()
  const into=vel.dot(n)
  if(into>=0)return {grazed:false,severity:0}
  const cosAngle=-into/speed
  // Glancing impact: angle off tangent < ~44 deg (cosAngle < 0.70)
  if(cosAngle<.70){
    vel.addScaledVector(n,-into*1.04)
    vel.multiplyScalar(.88)
    return {grazed:true,severity:clamp(cosAngle/.70,0,1)}
  }
  return {grazed:false,severity:1}
}

/**
 * F6: Articulated Dorsal Aero-Flap Angles
 * Drives left & right dorsal shutters asymmetrically during turns, diving, and airbraking.
 */
export function computeAeroFlapAngles({
  speed=0,bank=0,airbraking=false,diving=false,pitch=0,burning=false
}={}){
  const speedWeight=smoothstep(speed,12,75)
  const flare=airbraking?1:(diving?.72:burning?.16:.08)*speedWeight
  const pitchTrim=clamp(-pitch*.28,-.15,.35)*speedWeight
  const left=clamp(flare+pitchTrim+Math.max(0,-bank)*.68*speedWeight,0,1.25)
  const right=clamp(flare+pitchTrim+Math.max(0,bank)*.68*speedWeight,0,1.25)
  return {left,right,flare}
}

/**
 * F5/F6: Cinematic Chase-Camera Dynamic Modifiers
 * - Dynamic FOV progression (wide kinetic punch on Mach surge, dive, ignition kick, skyscraper proximity)
 * - Acceleration spring lag + Hover-to-Jet Ignition Kick
 * - Turn-apex camera lead & smooth horizon bank
 * - Low-altitude ground-rush & Skyscraper Proximity Rush tightening
 */
export function computeFlightCameraModifiers({
  flying=false,speed=0,boost=0,aim=0,orbit=0,tracking=0,diving=false,
  accel=0,turn=0,bank=0,altitude=50,airbraking=false,ignitionKick=0,proximity=0
}={}){
  if(!flying){
    return {fovBoost:0,distLag:0,turnLead:0,rollBoost:0,lowAltRush:0,proximityRush:0}
  }
  const clean=(1-clamp(aim,0,1))*(1-clamp(orbit,0,1))
  const speedNorm=smoothstep(speed,16,110)
  const lowAlt=1-smoothstep(Math.max(0,altitude),4,30)
  const lowAltRush=lowAlt*smoothstep(speed,24,96)*clean
  const proximityRush=clamp(proximity,0,1)*smoothstep(speed,20,92)*clean
  const kick=clamp(ignitionKick,0,1)*clean

  const accelSurge=clamp(accel/70,-.38,1)*clean
  const fovBoost=
    boost*13.8*clean+
    speedNorm*7.2*clean+
    Math.max(0,accelSurge)*3.6+
    kick*6.4+
    lowAltRush*2.6+
    proximityRush*3.8+
    (diving?4.2:0)-
    (airbraking?3.5*clean:0)

  const distLag=
    (Math.min(1.18,speedNorm*1.05)+Math.max(0,accelSurge)*.52+kick*.78+boost*.28-lowAltRush*.26-proximityRush*.22-(airbraking?.45:0))*(1-clamp(tracking,0,1))*clean

  const turnLead=(turn*.56+bank*.32)*speedNorm*clean
  const rollBoost=bank*(.08+.16*speedNorm)*clean

  return {fovBoost,distLag,turnLead,rollBoost,lowAltRush,proximityRush}
}
