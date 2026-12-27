// Circular Arc-HUD Radial Wheel (toggle with KeyZ).
// Gives instant one-click access to Biomes, Iconic Suits, Power Modes, Photo Mode,
// Dynamic Events, Bosses, Stark Tech Progression, and Customizable Keybinds.

export function createRadialWheel({actions=[],sound}={}){
  let el=null
  let isOpen=false

  function close(){
    isOpen=false
    if(el){el.hidden=true;el.style.display='none'}
  }

  function render(){
    if(!el)return
    const count=actions.length
    const radius=178
    el.innerHTML=`
      <div style="position:relative;width:440px;height:440px;max-width:92vw;max-height:92vw;display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',Type,system-ui,sans-serif;">
        <div style="position:absolute;inset:38px;border-radius:50%;border:2px solid rgba(92,236,255,.35);box-shadow:0 0 42px rgba(92,236,255,.16) inset;background:radial-gradient(circle,rgba(8,18,32,.78),rgba(6,12,24,.35));pointer-events:none;"></div>
        <button id="rwCenter" style="position:relative;z-index:2;width:124px;height:124px;border-radius:50%;border:2px solid #5cecff;background:radial-gradient(circle,#102b46,#071220);color:#dff8ff;font-family:'JetBrains Mono',Type,system-ui,sans-serif;font-weight:800;font-size:12px;letter-spacing:.12em;cursor:pointer;box-shadow:0 0 28px rgba(92,236,255,.45);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;line-height:1.15;padding:0;">
          <span>ARC MENU</span>
          <span style="font-size:10px;opacity:.72;font-weight:600;letter-spacing:.08em;">[Z / ESC]</span>
        </button>
        ${actions.map((item,i)=>{
          const angle=(i/count)*Math.PI*2-Math.PI/2
          const x=Math.cos(angle)*radius
          const y=Math.sin(angle)*radius
          const accent=item.color||'#5cecff'
          return `<button data-rw="${i}" class="rw-item" style="position:absolute;left:50%;top:50%;transform:translate(calc(-50% + ${x.toFixed(1)}px),calc(-50% + ${y.toFixed(1)}px));min-width:122px;padding:9px 13px;border-radius:3px;border:1.5px solid ${accent}bb;border-left:4px solid ${accent};background:rgba(10,16,28,.94);color:#eef8ff;font-family:'JetBrains Mono',Type,system-ui,sans-serif;font-size:11px;font-weight:700;cursor:pointer;box-shadow:0 10px 24px rgba(0,0,0,.55);transition:transform .12s,background .12s;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;line-height:1.15;text-align:center;">
            <span style="color:${accent};font-size:9px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;">${item.group||''}</span>
            <span style="white-space:nowrap;">${item.label}</span>
          </button>`
        }).join('')}
      </div>
    `
    el.querySelector('#rwCenter')?.addEventListener('click',close)
    el.querySelectorAll('[data-rw]').forEach(btn=>{
      btn.addEventListener('click',()=>{
        const item=actions[Number(btn.dataset.rw)]
        close()
        sound?.click?.()
        item?.run?.()
      })
    })
  }

  function ensureDom(){
    if(el||typeof document==='undefined')return
    el=document.createElement('div')
    el.id='radialWheelOverlay'
    el.hidden=true
    el.style.cssText='position:fixed;inset:0;z-index:86;display:none;align-items:center;justify-content:center;background:rgba(3,7,14,.5);backdrop-filter:blur(4px);'
    el.addEventListener('click',e=>{if(e.target===el)close()})
    document.body.appendChild(el)
  }

  function open(){
    ensureDom()
    if(!el)return
    isOpen=true
    el.hidden=false
    el.style.display='flex'
    render()
    if(document.pointerLockElement)document.exitPointerLock?.()
  }

  function toggle(){if(isOpen)close();else open()}

  return {
    open,close,toggle,
    get isOpen(){return isOpen}
  }
}
