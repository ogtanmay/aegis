// 4-Slot Modular Suit Forge & 3x3 Holographic Circuit Grid
// Swap Wrist, Shoulder, Chest, and Booster hardware + wire circuit conduits for link synergies.

export const STORAGE_KEY='aegis.suitForge.v1'
export const CIRCUIT_BUDGET=5

export const FORGE_SLOTS={
  wrist:{
    label:'Wrist Arrays',
    items:[
      {id:'repulsor_mk3',name:'Mk III Palm Repulsors',desc:'Balanced pulse cadence & crisp tracking',mods:{damageMult:1.0,fireRateMult:1.0}},
      {id:'tri_beam',name:'Tri-Beam Heavy Lasers',desc:'+26% beam & palm punch, heavier draw',mods:{damageMult:1.26,fireRateMult:.94,rechargeMult:.94}},
      {id:'cryo_stabilizer',name:'Thermal-Pulse Gauntlets',desc:'+16% fire rate & high-altitude thermal shield',mods:{damageMult:1.08,fireRateMult:1.16,iceShield:true}},
      {id:'grapple_amp',name:'Magnetic Grapple Amp',desc:'+45% environmental hurl force & melee punch',mods:{damageMult:1.12,meleeMult:1.28,grappleMult:1.45}}
    ]
  },
  shoulder:{
    label:'Shoulder Pods',
    items:[
      {id:'micro_salvo_4',name:'4-Cell Micro-Missiles',desc:'Standard 4-target aerial lock salvo',mods:{multiLockCap:4}},
      {id:'jericho_6',name:'Jericho 6-Lock Pod',desc:'Paints up to 6 targets mid-flight (+22% salvo)',mods:{multiLockCap:6,salvoMult:1.22}},
      {id:'centurion_rail',name:'Centurion Auto-Turret',desc:'+18% weapons power & 5-lock smart salvo',mods:{multiLockCap:5,damageMult:1.18}},
      {id:'flare_chaff',name:'ECM Countermeasure Pod',desc:'+24% shield integrity & wider dodge window',mods:{multiLockCap:4,shieldMult:1.24}}
    ]
  },
  chest:{
    label:'Chest Reactor',
    items:[
      {id:'palladium_arc',name:'Mark VI Vibranium Arc',desc:'Clean all-around energy curve',mods:{rechargeMult:1.08}},
      {id:'overdrive_uni',name:'RT Unibeam Overcharger',desc:'+30% Unibeam & chest blast output',mods:{damageMult:1.18,unibeamMult:1.30}},
      {id:'aegis_capacitor',name:'Aegis Regen Capacitor',desc:'+28% armor shield & passive repair',mods:{shieldMult:1.28,hpRegen:3.2}},
      {id:'subzero_core',name:'Starboost Cryo-Core',desc:'Full icing immunity + 18% faster recharge',mods:{rechargeMult:1.18,iceShield:true}}
    ]
  },
  boosters:{
    label:'Flight Boosters',
    items:[
      {id:'vector_flaps',name:'Articulated Vector Flaps',desc:'Sharpest corner carving & airbrake control',mods:{flightMult:1.08,carveMult:1.18}},
      {id:'mach_scram',name:'Mach-3 Scramjet Nozzles',desc:'+22% top speed & explosive ignition kick',mods:{flightMult:1.22,rechargeMult:1.06}},
      {id:'orbital_veronica',name:'Sub-Orbital Thruster Pack',desc:'+15% speed, full ice immunity & stratosphere climb',mods:{flightMult:1.15,iceShield:true,rechargeMult:1.12}},
      {id:'hulkbuster_ram',name:'Kinetic Ram Thrusters',desc:'+30% dive slam & melee impact, +18% armor',mods:{flightMult:1.06,meleeMult:1.30,shieldMult:1.18}}
    ]
  }
}

// 3x3 Holographic Circuit Grid (indices 0..8, row-major)
// Orthogonal neighbors get a +4% synergy bonus per linked pair!
export const CIRCUIT_NODES=[
  {id:0,code:'T1',name:'Aero Coil',kind:'flight',desc:'+6% speed'},
  {id:1,code:'R1',name:'Arc Bus',kind:'recharge',desc:'+8% recharge'},
  {id:2,code:'W1',name:'Pulse Amp',kind:'damage',desc:'+7% damage'},
  {id:3,code:'S1',name:'Plate Mesh',kind:'shield',desc:'+8% shield'},
  {id:4,code:'C0',name:'RT Core Hub',kind:'core',desc:'+5% all systems'},
  {id:5,code:'W2',name:'Salvo Bus',kind:'salvo',desc:'+1 multi-lock'},
  {id:6,code:'T2',name:'Vector Fin',kind:'flight',desc:'+6% speed'},
  {id:7,code:'S2',name:'Thermal Grid',kind:'thermal',desc:'Anti-ice +6% shd'},
  {id:8,code:'M1',name:'Kinetic Amp',kind:'melee',desc:'+12% melee/hurl'}
]

export const FORGE_PRESETS=[
  {
    id:'silver_centurion',
    name:'Silver Centurion',
    tagline:'Heavy weapons & frontal fortress',
    loadout:{
      wrist:'tri_beam',shoulder:'centurion_rail',chest:'aegis_capacitor',boosters:'hulkbuster_ram',
      circuit:[2,3,4,5,8]
    }
  },
  {
    id:'modular_mk13',
    name:'Modular Mk XIII',
    tagline:'Four-quadrant aerial lock-on specialist',
    loadout:{
      wrist:'grapple_amp',shoulder:'jericho_6',chest:'overdrive_uni',boosters:'vector_flaps',
      circuit:[0,1,2,4,5]
    }
  },
  {
    id:'stratosphere_recon',
    name:'Stratosphere Recon',
    tagline:'Mach-3 high-altitude anti-ice interceptor',
    loadout:{
      wrist:'cryo_stabilizer',shoulder:'flare_chaff',chest:'subzero_core',boosters:'mach_scram',
      circuit:[0,1,4,6,7]
    }
  }
]

export function defaultForgeLoadout(){
  return {
    wrist:'repulsor_mk3',
    shoulder:'jericho_6',
    chest:'palladium_arc',
    boosters:'vector_flaps',
    circuit:[1,4,5]
  }
}

export function sanitizeLoadout(raw){
  const def=defaultForgeLoadout()
  if(!raw||typeof raw!=='object')return def
  const out={...def}
  for(const slot of Object.keys(FORGE_SLOTS)){
    const valid=FORGE_SLOTS[slot].items.some(it=>it.id===raw[slot])
    out[slot]=valid?raw[slot]:def[slot]
  }
  const uniq=[]
  if(Array.isArray(raw.circuit)){
    for(const n of raw.circuit){
      const idx=Number(n)
      if(Number.isInteger(idx)&&idx>=0&&idx<CIRCUIT_NODES.length&&!uniq.includes(idx)){
        uniq.push(idx)
        if(uniq.length>=CIRCUIT_BUDGET)break
      }
    }
  }
  out.circuit=uniq.length?uniq:def.circuit
  return out
}

export function loadForgeLoadout(){
  if(typeof localStorage==='undefined')return defaultForgeLoadout()
  try{
    const txt=localStorage.getItem(STORAGE_KEY)
    return txt?sanitizeLoadout(JSON.parse(txt)):defaultForgeLoadout()
  }catch{
    return defaultForgeLoadout()
  }
}

export function saveForgeLoadout(loadout){
  if(typeof localStorage==='undefined')return
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(sanitizeLoadout(loadout)))}catch{}
}

function countCircuitLinks(nodes){
  const set=new Set(nodes)
  let links=0
  for(const id of set){
    const r=Math.floor(id/3),c=id%3
    if(c<2&&set.has(id+1))links++
    if(r<2&&set.has(id+3))links++
  }
  return links
}

export function computeForgeModifiers(raw){
  const l=sanitizeLoadout(raw)
  const mods={
    flightMult:1,
    carveMult:1,
    damageMult:1,
    fireRateMult:1,
    rechargeMult:1,
    shieldMult:1,
    meleeMult:1,
    grappleMult:1,
    unibeamMult:1,
    salvoMult:1,
    hpRegen:0,
    multiLockCap:4,
    iceShield:false,
    links:0
  }

  for(const [slot,cfg] of Object.entries(FORGE_SLOTS)){
    const item=cfg.items.find(it=>it.id===l[slot])
    if(!item?.mods)continue
    const m=item.mods
    if(m.flightMult)mods.flightMult*=m.flightMult
    if(m.carveMult)mods.carveMult*=m.carveMult
    if(m.damageMult)mods.damageMult*=m.damageMult
    if(m.fireRateMult)mods.fireRateMult*=m.fireRateMult
    if(m.rechargeMult)mods.rechargeMult*=m.rechargeMult
    if(m.shieldMult)mods.shieldMult*=m.shieldMult
    if(m.meleeMult)mods.meleeMult*=m.meleeMult
    if(m.grappleMult)mods.grappleMult*=m.grappleMult
    if(m.unibeamMult)mods.unibeamMult*=m.unibeamMult
    if(m.salvoMult)mods.salvoMult*=m.salvoMult
    if(m.hpRegen)mods.hpRegen+=m.hpRegen
    if(m.multiLockCap)mods.multiLockCap=Math.max(mods.multiLockCap,m.multiLockCap)
    if(m.iceShield)mods.iceShield=true
  }

  for(const idx of l.circuit){
    const node=CIRCUIT_NODES[idx]
    if(!node)continue
    if(node.kind==='flight')mods.flightMult*=1.06
    else if(node.kind==='recharge')mods.rechargeMult*=1.08
    else if(node.kind==='damage')mods.damageMult*=1.07
    else if(node.kind==='shield')mods.shieldMult*=1.08
    else if(node.kind==='salvo')mods.multiLockCap+=1
    else if(node.kind==='thermal'){mods.iceShield=true;mods.shieldMult*=1.06}
    else if(node.kind==='melee'){mods.meleeMult*=1.12;mods.grappleMult*=1.15}
    else if(node.kind==='core'){
      mods.flightMult*=1.05
      mods.damageMult*=1.05
      mods.rechargeMult*=1.05
      mods.shieldMult*=1.05
    }
  }

  const links=countCircuitLinks(l.circuit)
  mods.links=links
  if(links>0){
    const syn=1+links*.04
    mods.flightMult*=syn
    mods.damageMult*=syn
    mods.rechargeMult*=syn
  }
  return mods
}

export function mountSuitForge({onChange,sound}={}){
  let loadout=loadForgeLoadout()
  let mods=computeForgeModifiers(loadout)
  const dialog=typeof document!=='undefined'?document.getElementById('suitForge'):null

  function emit(){
    mods=computeForgeModifiers(loadout)
    saveForgeLoadout(loadout)
    onChange?.(mods,loadout)
    render()
  }

  function render(){
    if(!dialog)return
    const body=dialog.querySelector('.forge-body')
    if(!body)return
    const pct=v=>`${Math.round(v*100)}%`
    const presetsHtml=FORGE_PRESETS.map(p=>
      `<button type="button" class="forge-preset" data-forge-preset="${p.id}"><strong>${p.name}</strong><small>${p.tagline}</small></button>`
    ).join('')
    const slotsHtml=Object.entries(FORGE_SLOTS).map(([key,cfg])=>`
      <div class="forge-slot">
        <h4>${cfg.label}</h4>
        <div class="forge-options">
          ${cfg.items.map(it=>`<button type="button" data-forge-slot="${key}" data-forge-item="${it.id}" aria-pressed="${loadout[key]===it.id}"><b>${it.name}</b><small>${it.desc}</small></button>`).join('')}
        </div>
      </div>`).join('')
    const circuitHtml=CIRCUIT_NODES.map(n=>{
      const on=loadout.circuit.includes(n.id)
      return `<button type="button" class="circuit-node" data-circuit-node="${n.id}" aria-pressed="${on}"><span>${n.code}</span><b>${n.name}</b><small>${n.desc}</small></button>`
    }).join('')

    body.innerHTML=`
      <div class="forge-presets">${presetsHtml}</div>
      <div class="forge-layout">
        <div class="forge-list">${slotsHtml}</div>
        <div class="forge-circuit">
          <div class="forge-circuit-head">
            <h4>3×3 Holographic Circuit Grid</h4>
            <span>Nodes ${loadout.circuit.length}/${CIRCUIT_BUDGET} · Links +${mods.links*4}%</span>
          </div>
          <div class="circuit-grid">${circuitHtml}</div>
          <dl class="forge-metrics">
            <div><dt>Mach Speed</dt><dd>${pct(mods.flightMult)}</dd></div>
            <div><dt>Firepower</dt><dd>${pct(mods.damageMult)}</dd></div>
            <div><dt>Recharge</dt><dd>${pct(mods.rechargeMult)}</dd></div>
            <div><dt>Armor Shield</dt><dd>${pct(mods.shieldMult)}</dd></div>
            <div><dt>Multi-Lock</dt><dd>${mods.multiLockCap} targets</dd></div>
            <div><dt>Cryo-Shield</dt><dd>${mods.iceShield?'ACTIVE':'Standard'}</dd></div>
          </dl>
        </div>
      </div>`
  }

  function open(){
    if(!dialog)return
    if(dialog.open){close();return}
    render()
    dialog.hidden=false
    try{
      if(!dialog.open)dialog.showModal()
    }catch{
      dialog.setAttribute('open','')
    }
    sound?.click?.()
  }

  function close(){
    if(!dialog)return
    try{
      if(dialog.open)dialog.close()
    }catch{
      dialog.removeAttribute('open')
    }
    dialog.hidden=true
  }

  if(dialog){
    dialog.addEventListener('click',e=>{
      if(e.target===dialog){close();return}
      const closeBtn=e.target.closest('#forgeClose')
      if(closeBtn){close();sound?.click?.();return}
      const presetBtn=e.target.closest('[data-forge-preset]')
      if(presetBtn){
        const p=FORGE_PRESETS.find(x=>x.id===presetBtn.dataset.forgePreset)
        if(p){loadout=sanitizeLoadout(p.loadout);emit();sound?.click?.()}
        return
      }
      const slotBtn=e.target.closest('[data-forge-slot]')
      if(slotBtn){
        const slot=slotBtn.dataset.forgeSlot,item=slotBtn.dataset.forgeItem
        if(FORGE_SLOTS[slot]){
          loadout=sanitizeLoadout({...loadout,[slot]:item})
          emit();sound?.click?.()
        }
        return
      }
      const nodeBtn=e.target.closest('[data-circuit-node]')
      if(nodeBtn){
        const id=Number(nodeBtn.dataset.circuitNode)
        const cur=new Set(loadout.circuit)
        if(cur.has(id)){
          if(cur.size>1)cur.delete(id)
        }else{
          if(cur.size>=CIRCUIT_BUDGET){
            const first=loadout.circuit[0]
            cur.delete(first)
          }
          cur.add(id)
        }
        loadout=sanitizeLoadout({...loadout,circuit:[...cur]})
        emit();sound?.click?.()
      }
    })
    dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
  }

  render()

  return {
    open,close,
    get isOpen(){return !!dialog?.open},
    get loadout(){return loadout},
    get modifiers(){return mods},
    applyPreset(id){
      const p=FORGE_PRESETS.find(x=>x.id===id)
      if(!p)return false
      loadout=sanitizeLoadout(p.loadout)
      emit()
      return true
    }
  }
}
