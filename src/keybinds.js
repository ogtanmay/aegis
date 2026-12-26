// Customizable Keybinds Manager (persisted in localStorage).
// Allows players to view and rebind core AEGIS actions live without editing code.

export const KEYBIND_STORAGE_KEY='aegis.keybinds.v1'

export const DEFAULT_KEYBINDS={
  stepOut:    {label:'Step Out of Armor',      defaultCode:'<',           code:'<',           hint:'US Shift+, or ISO < key'},
  callSuit:   {label:'Call Suit (as Tony)',    defaultCode:'Enter',       code:'Enter',       hint:'Summons suit back'},
  signature:  {label:'Suit Signature Ultimate',defaultCode:'KeyQ',        code:'KeyQ',        hint:'Q (unique per suit)'},
  carLift:    {label:'Lift / Throw Car',       defaultCode:'KeyT',        code:'KeyT',        hint:'Model 51 & Hulkbuster'},
  nanoblades: {label:'Forearm Blades Slash',   defaultCode:'KeyY',        code:'KeyY',        hint:'Close-quarters slash'},
  radialWheel:{label:'Arc Radial Wheel',       defaultCode:'KeyZ',        code:'KeyZ',        hint:'Suits, biomes & tools'}
}

export function formatKeyLabel(code){
  if(!code)return '?'
  if(code==='<')return '<'
  if(code.startsWith('Key'))return code.slice(3)
  if(code.startsWith('Digit'))return code.slice(5)
  return code
}

export function createKeybindManager({storage=globalThis.localStorage,notify,sound}={}){
  const binds={}
  for(const [id,spec] of Object.entries(DEFAULT_KEYBINDS)){
    binds[id]={...spec}
  }
  try{
    const raw=storage?.getItem?.(KEYBIND_STORAGE_KEY)
    if(raw){
      const saved=JSON.parse(raw)
      if(saved&&typeof saved==='object'){
        for(const [id,code] of Object.entries(saved)){
          if(binds[id]&&typeof code==='string'&&code.length>0)binds[id].code=code
        }
      }
    }
  }catch{}

  function save(){
    const out={}
    for(const [id,spec] of Object.entries(binds))out[id]=spec.code
    try{storage?.setItem?.(KEYBIND_STORAGE_KEY,JSON.stringify(out))}catch{}
  }

  function matches(id,event){
    const spec=binds[id]
    if(!spec||!event)return false
    if(spec.code==='<'){
      return event.key==='<'||(event.code==='IntlBackslash'&&!event.shiftKey&&event.key!=='>')
    }
    return event.code===spec.code
  }

  function resetAll(){
    for(const [id,spec] of Object.entries(DEFAULT_KEYBINDS))binds[id].code=spec.defaultCode
    save()
    render()
    notify?.('Keybinds reset to defaults',1.2)
  }

  let el=null,isOpen=false,listeningId=null

  function onCaptureKey(e){
    if(!isOpen||!listeningId)return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(e.code==='Escape'){listeningId=null;render();return}
    const val=e.key==='<'?'<':e.code
    // Refuse forbidden zoom keys
    if(['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(val))return
    binds[listeningId].code=val
    save()
    sound?.click?.()
    listeningId=null
    render()
  }

  function render(){
    if(!el)return
    el.innerHTML=`
      <div style="width:min(560px,92vw);max-height:84vh;overflow:auto;background:linear-gradient(160deg,rgba(8,14,24,.97),rgba(14,20,34,.96));border:1px solid rgba(92,236,255,.38);border-radius:14px;padding:20px 22px;color:#edf6ff;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,.65);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <div style="font-size:11px;letter-spacing:.18em;color:#5cecff;font-weight:700;">CONTROL MAPPING</div>
            <div style="font-size:21px;font-weight:800;">Customizable Keybinds</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="kbReset" style="background:rgba(255,190,64,.14);color:#ffd578;border:1px solid rgba(255,190,64,.4);border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">Reset</button>
            <button id="kbClose" style="background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:700;">Close</button>
          </div>
        </div>
        <div style="display:grid;gap:8px;">
          ${Object.entries(binds).map(([id,spec])=>`
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);">
              <div>
                <div style="font-weight:700;font-size:14px;">${spec.label}</div>
                <div style="font-size:11px;color:#9cb8d4;">${spec.hint}</div>
              </div>
              <button data-rebind="${id}" style="min-width:92px;padding:6px 12px;border-radius:8px;border:1px solid ${listeningId===id?'#ffcf54':'rgba(92,236,255,.45)'};background:${listeningId===id?'rgba(255,207,84,.2)':'rgba(92,236,255,.12)'};color:#fff;font-weight:800;cursor:pointer;">
                ${listeningId===id?'Press key...':formatKeyLabel(spec.code)}
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `
    el.querySelector('#kbClose')?.addEventListener('click',close)
    el.querySelector('#kbReset')?.addEventListener('click',resetAll)
    el.querySelectorAll('[data-rebind]').forEach(btn=>{
      btn.addEventListener('click',()=>{
        listeningId=btn.dataset.rebind
        render()
      })
    })
  }

  function ensureDom(){
    if(el||typeof document==='undefined')return
    el=document.createElement('div')
    el.id='keybindsOverlay'
    el.hidden=true
    el.style.cssText='position:fixed;inset:0;z-index:92;display:none;align-items:center;justify-content:center;background:rgba(4,8,16,.66);backdrop-filter:blur(6px);'
    el.addEventListener('click',e=>{if(e.target===el)close()})
    document.body.appendChild(el)
  }

  function open(){
    ensureDom()
    if(!el)return
    isOpen=true;listeningId=null
    el.hidden=false;el.style.display='flex'
    window.addEventListener('keydown',onCaptureKey,true)
    render()
    if(document.pointerLockElement)document.exitPointerLock?.()
  }

  function close(){
    isOpen=false;listeningId=null
    window.removeEventListener('keydown',onCaptureKey,true)
    if(el){el.hidden=true;el.style.display='none'}
  }

  function toggle(){if(isOpen)close();else open()}

  return {
    matches,open,close,toggle,resetAll,
    get isOpen(){return isOpen},
    get binds(){return binds}
  }
}
