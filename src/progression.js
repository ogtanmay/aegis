// Stark Tech Progression, Suit Mastery & Unlockable Perks (persisted in localStorage).
// Pure core helpers + lightweight DOM overlay panel toggleable via Ctrl+L or the Radial Wheel.

export const PROG_STORAGE_KEY='aegis.progression.v1'

export const REACTOR_COLORS=[
  {id:'cyan',label:'Arc Cyan',hex:0x5cecff,css:'#5cecff',unlockLevel:1},
  {id:'gold',label:'Mark 42 Gold',hex:0xffcf54,css:'#ffcf54',unlockLevel:2},
  {id:'emerald',label:'Vibranium Emerald',hex:0x42ff9c,css:'#42ff9c',unlockLevel:3},
  {id:'crimson',label:'Overdrive Crimson',hex:0xff4458,css:'#ff4458',unlockLevel:4},
  {id:'violet',label:'Chronovium Violet',hex:0xc46eff,css:'#c46eff',unlockLevel:5},
  {id:'ice',label:'Cryo White-Blue',hex:0xdff8ff,css:'#dff8ff',unlockLevel:6}
]

export const STARK_PERKS=[
  {id:'fast_charge',name:'High-Density Capacitors',desc:'+18% arc reactor recharge rate',cost:1,effect:{rechargeMult:1.18}},
  {id:'heavy_salvo',name:'Twin Salvo Targeting',desc:'+20% repulsor, missile & ultimate damage',cost:1,effect:{damageMult:1.20}},
  {id:'nano_plate',name:'Gold-Titanium Matrix',desc:'+20% armor & shield durability',cost:2,effect:{armorMult:1.20}},
  {id:'thruster_boost',name:'Sub-Orbital Injectors',desc:'+12% top cruise & Mach surge speed',cost:2,effect:{flightMult:1.12}},
  {id:'high_ceiling',name:'Stratosphere Thruster Pack',desc:'+140 m max flight ceiling & icing resistance',cost:3,effect:{ceilingBonus:140,iceResist:true}}
]

export function xpForLevel(level){
  return 180+(Math.max(1,level)-1)*120
}

export function defaultProgressionState(){
  return {
    xp:0,
    level:1,
    points:1,
    reactorColor:'cyan',
    unlockedPerks:[],
    stats:{events:0,bosses:0,rescues:0,stunts:0,f1Laps:0,carThrows:0,suitUps:0},
    suitMastery:{}
  }
}

export function computePerkModifiers(state){
  const mods={rechargeMult:1,damageMult:1,armorMult:1,flightMult:1,ceilingBonus:0,iceResist:false}
  const unlocked=state?.unlockedPerks||[]
  for(const p of STARK_PERKS){
    if(!unlocked.includes(p.id))continue
    if(p.effect.rechargeMult)mods.rechargeMult*=p.effect.rechargeMult
    if(p.effect.damageMult)mods.damageMult*=p.effect.damageMult
    if(p.effect.armorMult)mods.armorMult*=p.effect.armorMult
    if(p.effect.flightMult)mods.flightMult*=p.effect.flightMult
    if(p.effect.ceilingBonus)mods.ceilingBonus+=p.effect.ceilingBonus
    if(p.effect.iceResist)mods.iceResist=true
  }
  return mods
}

export function addXpPure(state,amount,reason='',suitKey=''){
  const gain=Math.max(0,Math.round(amount||0))
  state.xp=(state.xp||0)+gain
  if(suitKey){
    state.suitMastery=state.suitMastery||{}
    state.suitMastery[suitKey]=(state.suitMastery[suitKey]||0)+gain
  }
  let leveledUp=false
  while(state.xp>=xpForLevel(state.level)){
    state.xp-=xpForLevel(state.level)
    state.level++
    state.points=(state.points||0)+1
    leveledUp=true
  }
  if(reason&&state.stats&&reason in state.stats){
    state.stats[reason]=(state.stats[reason]||0)+1
  }
  return {leveledUp,level:state.level,gain}
}

export function createProgression({storage=globalThis.localStorage,notify,sound,onChange}={}){
  let state=defaultProgressionState()
  try{
    const raw=storage?.getItem?.(PROG_STORAGE_KEY)
    if(raw){
      const parsed=JSON.parse(raw)
      if(parsed&&typeof parsed==='object'){
        state={
          ...defaultProgressionState(),
          ...parsed,
          stats:{...defaultProgressionState().stats,...(parsed.stats||{})},
          unlockedPerks:Array.isArray(parsed.unlockedPerks)?parsed.unlockedPerks:[],
          suitMastery:parsed.suitMastery&&typeof parsed.suitMastery==='object'?parsed.suitMastery:{}
        }
      }
    }
  }catch{}

  function save(){
    try{storage?.setItem?.(PROG_STORAGE_KEY,JSON.stringify(state))}catch{}
  }

  let el=null
  let isOpen=false

  function applyReactorColor(id){
    const found=REACTOR_COLORS.find(c=>c.id===id)
    if(!found||state.level<found.unlockLevel)return false
    state.reactorColor=found.id
    save()
    sound?.click?.()
    onChange?.(state,computePerkModifiers(state),found)
    renderPanel()
    return true
  }

  function unlockPerk(id){
    const perk=STARK_PERKS.find(p=>p.id===id)
    if(!perk||state.unlockedPerks.includes(id)||state.points<perk.cost)return false
    state.points-=perk.cost
    state.unlockedPerks.push(id)
    save()
    sound?.prime?.(1)
    notify?.(`STARK TECH UNLOCKED   /   ${perk.name}`,1.8)
    onChange?.(state,computePerkModifiers(state),activeReactorColor())
    renderPanel()
    return true
  }

  function activeReactorColor(){
    return REACTOR_COLORS.find(c=>c.id===state.reactorColor)||REACTOR_COLORS[0]
  }

  function award(amount,reason='',suitKey=''){
    const res=addXpPure(state,amount,reason,suitKey)
    save()
    if(res.leveledUp){
      sound?.prime?.(0)
      notify?.(`STARK TECH LEVEL ${res.level}   /   +1 Tech Point · New Arc Reactor Colors Check [Ctrl+L]`,2.6)
      onChange?.(state,computePerkModifiers(state),activeReactorColor())
    }
    if(isOpen)renderPanel()
    return res
  }

  function renderPanel(){
    if(!el)return
    const need=xpForLevel(state.level)
    const pct=Math.min(100,Math.round((state.xp/need)*100))
    const col=activeReactorColor()
    el.innerHTML=`
      <div style="width:min(680px,92vw);max-height:86vh;overflow:auto;background:linear-gradient(160deg,rgba(8,14,24,.96),rgba(14,22,36,.95));border:1px solid ${col.css}66;border-radius:14px;padding:20px 22px;color:#edf6ff;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,.65);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <div style="font-size:11px;letter-spacing:.18em;color:${col.css};font-weight:700;">STARK TECH PROGRESSION</div>
            <div style="font-size:22px;font-weight:800;">Level ${state.level} · ${state.points} Tech Point${state.points===1?'':'s'}</div>
          </div>
          <button id="progClose" style="background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:700;">Close [Esc]</button>
        </div>
        <div style="height:8px;background:rgba(255,255,255,.1);border-radius:999px;overflow:hidden;margin-bottom:6px;">
          <div style="height:100%;width:${pct}%;background:${col.css};transition:width .25s;"></div>
        </div>
        <div style="font-size:12px;color:#9cb8d4;margin-bottom:16px;">${state.xp} / ${need} XP · Events ${state.stats.events} · Bosses ${state.stats.bosses} · Rescues ${state.stats.rescues} · F1 Laps ${state.stats.f1Laps} · Car Throws ${state.stats.carThrows}</div>
        <div style="font-size:11px;letter-spacing:.16em;color:#9cb8d4;font-weight:700;margin-bottom:8px;">ARC REACTOR CORE COLOR</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px;">
          ${REACTOR_COLORS.map(c=>{
            const locked=state.level<c.unlockLevel
            const active=state.reactorColor===c.id
            return `<button data-rcolor="${c.id}" ${locked?'disabled':''} style="display:flex;align-items:center;gap:6px;padding:7px 11px;border-radius:9px;border:1px solid ${active?c.css:'rgba(255,255,255,.14)'};background:${active?'rgba(255,255,255,.12)':'rgba(255,255,255,.04)'};color:${locked?'#678': '#eef'};cursor:${locked?'not-allowed':'pointer'};font-size:12px;font-weight:600;">
              <span style="width:10px;height:10px;border-radius:50%;background:${c.css};opacity:${locked?.35:1};display:inline-block;"></span>
              ${c.label}${locked?` (Lv ${c.unlockLevel})`:''}
            </button>`
          }).join('')}
        </div>
        <div style="font-size:11px;letter-spacing:.16em;color:#9cb8d4;font-weight:700;margin-bottom:8px;">UPGRADE PERKS</div>
        <div style="display:grid;gap:8px;">
          ${STARK_PERKS.map(p=>{
            const own=state.unlockedPerks.includes(p.id)
            const afford=!own&&state.points>=p.cost
            return `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid ${own?col.css+'66':'rgba(255,255,255,.1)'};">
              <div>
                <div style="font-weight:700;font-size:14px;">${p.name}</div>
                <div style="font-size:12px;color:#9cb8d4;">${p.desc}</div>
              </div>
              <button data-perk="${p.id}" ${own||!afford?'disabled':''} style="padding:6px 12px;border-radius:8px;border:none;font-weight:700;font-size:12px;cursor:${afford?'pointer':'default'};background:${own?'#1e4d3a':afford?col.css:'rgba(255,255,255,.08)'};color:${afford?'#06121c':'#d8e8f8'};">
                ${own?'ACTIVE':`UNLOCK (${p.cost})`}
              </button>
            </div>`
          }).join('')}
        </div>
      </div>
    `
    el.querySelector('#progClose')?.addEventListener('click',close)
    el.querySelectorAll('[data-rcolor]').forEach(btn=>{
      btn.addEventListener('click',()=>applyReactorColor(btn.dataset.rcolor))
    })
    el.querySelectorAll('[data-perk]').forEach(btn=>{
      btn.addEventListener('click',()=>unlockPerk(btn.dataset.perk))
    })
  }

  function ensureDom(){
    if(el||typeof document==='undefined')return
    el=document.createElement('div')
    el.id='progressionOverlay'
    el.hidden=true
    el.style.cssText='position:fixed;inset:0;z-index:88;display:none;align-items:center;justify-content:center;background:rgba(4,8,16,.62);backdrop-filter:blur(6px);'
    el.addEventListener('click',e=>{if(e.target===el)close()})
    document.body.appendChild(el)
  }

  function open(){
    ensureDom()
    if(!el)return
    isOpen=true
    el.hidden=false
    el.style.display='flex'
    renderPanel()
    if(document.pointerLockElement)document.exitPointerLock?.()
  }

  function close(){
    isOpen=false
    if(el){el.hidden=true;el.style.display='none'}
  }

  function toggle(){if(isOpen)close();else open()}

  return {
    award,open,close,toggle,unlockPerk,applyReactorColor,activeReactorColor,
    get isOpen(){return isOpen},
    get state(){return state},
    get modifiers(){return computePerkModifiers(state)}
  }
}
