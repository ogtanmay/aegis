// Main Menu grouped category definitions & state controller.
// Keeps Hangar as a standalone option by itself while cleanly organizing
// the 9 game modes into 3 Persona 5 category tabs with directional swap animations.

export const MENU_GROUPS=[
  {
    id:'missions',
    label:'Missions',
    ids:['start','freeFlight','patrol','arena','invasion','course']
  },
  {
    id:'events',
    label:'Events',
    ids:['pier','grandPrix']
  },
  {
    id:'locations',
    label:'Locations',
    ids:['starkTowerBtn','arcticBtn']
  }
]

export function getGroupForAction(actionId){
  for(const g of MENU_GROUPS){
    if(g.ids.includes(actionId))return g.id
  }
  return null
}

export function resolveNextGroup(currentId,delta=1){
  const idx=Math.max(0,MENU_GROUPS.findIndex(g=>g.id===currentId))
  const next=(idx+delta+MENU_GROUPS.length)%MENU_GROUPS.length
  return MENU_GROUPS[next].id
}

export function mountMenuGroups({menuEl,tabListEl,onChange}={}){
  let activeGroup=MENU_GROUPS[0].id
  let lastDirection='forward'
  if(!menuEl||!tabListEl){
    return {
      get active(){return activeGroup},
      get direction(){return lastDirection},
      select(id){
        const prevIdx=MENU_GROUPS.findIndex(g=>g.id===activeGroup)
        const nextIdx=MENU_GROUPS.findIndex(g=>g.id===id)
        if(nextIdx>=0){
          lastDirection=nextIdx>=prevIdx?'forward':'back'
          activeGroup=id
        }
        return activeGroup
      },
      cycle(delta=1){
        lastDirection=delta>=0?'forward':'back'
        activeGroup=resolveNextGroup(activeGroup,delta)
        return activeGroup
      }
    }
  }

  const tabs=Array.from(tabListEl.querySelectorAll('[data-menu-tab]'))
  const actionsEl=typeof menuEl.querySelector==='function'?menuEl.querySelector('.intro .actions'):null
  let swapTimer=null

  function assignStagger(groupId){
    if(!actionsEl||typeof actionsEl.querySelectorAll!=='function')return
    const buttons=actionsEl.querySelectorAll(`button[data-group="${groupId}"]`)
    buttons.forEach((btn,idx)=>{
      btn.style?.setProperty?.('--p5-idx',String(idx))
    })
  }

  function triggerSwapAnimation(dir,selectedTab){
    menuEl.dataset.tabDir=dir
    if(actionsEl?.classList){
      actionsEl.classList.remove('p5-tab-swap')
      // Force reflow so directional Persona 5 slash replays cleanly on rapid tab taps
      void actionsEl.offsetWidth
      actionsEl.classList.add('p5-tab-swap')
      if(swapTimer)clearTimeout(swapTimer)
      swapTimer=setTimeout(()=>actionsEl.classList.remove('p5-tab-swap'),460)
    }
    if(selectedTab?.classList){
      selectedTab.classList.remove('p5-tab-pop')
      void selectedTab.offsetWidth
      selectedTab.classList.add('p5-tab-pop')
    }
  }

  function select(id,silent=false){
    const valid=MENU_GROUPS.some(g=>g.id===id)?id:MENU_GROUPS[0].id
    const prevIdx=Math.max(0,MENU_GROUPS.findIndex(g=>g.id===activeGroup))
    const nextIdx=Math.max(0,MENU_GROUPS.findIndex(g=>g.id===valid))
    const changed=valid!==activeGroup
    const dir=nextIdx>=prevIdx?'forward':'back'
    lastDirection=dir
    activeGroup=valid
    menuEl.dataset.menuGroup=valid
    menuEl.dataset.tabDir=dir
    let selectedTab=null
    for(const btn of tabs){
      const isCurrent=btn.dataset.menuTab===valid
      btn.setAttribute('aria-selected',String(isCurrent))
      btn.tabIndex=isCurrent?0:-1
      if(isCurrent)selectedTab=btn
    }
    assignStagger(valid)
    if(!silent&&changed){
      triggerSwapAnimation(dir,selectedTab)
    }
    if(!silent)onChange?.(valid)
    return activeGroup
  }

  for(const btn of tabs){
    btn.addEventListener('click',()=>{
      select(btn.dataset.menuTab)
    })
    btn.addEventListener('keydown',e=>{
      if(e.key==='ArrowRight'){
        e.preventDefault()
        const next=select(resolveNextGroup(activeGroup,1))
        tabs.find(t=>t.dataset.menuTab===next)?.focus()
      }else if(e.key==='ArrowLeft'){
        e.preventDefault()
        const prev=select(resolveNextGroup(activeGroup,-1))
        tabs.find(t=>t.dataset.menuTab===prev)?.focus()
      }
    })
  }

  select(MENU_GROUPS[0].id,true)

  return {
    get active(){return activeGroup},
    get direction(){return lastDirection},
    select,
    cycle(delta=1){return select(resolveNextGroup(activeGroup,delta))}
  }
}
