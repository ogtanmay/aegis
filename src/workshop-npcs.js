import * as T from 'three'

// Workshop sky-floating props (Pepper Potts, Happy Hogan, grand piano,
// holo blueprint table, blast shutters, and floating test dummies at y=241)
// were removed so nothing stands floating in the middle of the sky.
// Preserves the lightweight module interface expected by main.js.
export function computeDummyDps(samples,now,windowSec=3){
  if(!samples?.length||windowSec<=0)return 0
  let total=0
  for(const s of samples){
    if(now-s.t<=windowSec&&now>=s.t)total+=s.dmg||0
  }
  return Math.round(total/windowSec)
}

export function createWorkshopNpcs(scene){
  const root=new T.Group()
  root.name='Stark Penthouse Workshop NPCs'
  scene?.add?.(root)

  return {
    root,
    interact(){return false},
    getTargets(){return []},
    damageDummy(){return false},
    update(){},
    get shuttersClosed(){return false},
    get holoOpen(){return false}
  }
}
