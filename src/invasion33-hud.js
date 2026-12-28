import {Vector3} from 'three'

export function invasionHud(camera){
 if(typeof document==='undefined'||!camera)return null
 const root=document.createElement('div')
 root.id='iv33'
 root.innerHTML=`
 <div class="iv33-title"><span></span><b></b><div>${'<i></i>'.repeat(6)}</div></div>
 <div class="iv33-contact"><span></span><i></i></div>
 <section class="iv33-story" aria-label="Mission radio dialogue" aria-live="polite" aria-atomic="true" hidden>
  <div><span class="iv33-speaker"></span><button class="iv33-dismiss" type="button" aria-label="Dismiss mission dialogue">DISMISS</button></div>
  <p></p>
 </section>
 <div class="iv33-win"><span>BREACH SEALED</span><strong>Invasion stopped</strong><small></small><div class="iv33-again">Restart invasion</div></div>`
 const title=root.querySelector('.iv33-title'),label=title.firstElementChild,value=title.children[1]
 const bars=Array.from(title.querySelectorAll('i'))
 const win=root.querySelector('.iv33-win'),contact=root.querySelector('.iv33-contact')
 const story=root.querySelector('.iv33-story'),speaker=story.querySelector('.iv33-speaker'),dialogue=story.querySelector('p')
 let storyUntil=0,storyDismissed=false,lastLinks=6,lastPhase='idle',openingIndex=0
 const opening=[
  ['TOWER CONTROL','Unknown breach over the city. Multiple hostile contacts just came through.'],
  ['AEGIS','I see them. Point me at the shield source.'],
  ['TOWER CONTROL','Six relays are feeding the central tower. Break the network, then hit the core.'],
  ['AEGIS','Copy. Keep the evacuation route clear.']
 ]
 function say(name,line,age,duration=5){
  if(storyDismissed)return
  speaker.textContent=name
  dialogue.textContent=line
  storyUntil=age+duration
  story.hidden=false
 }
 root.querySelector('.iv33-dismiss').addEventListener('click',()=>{storyDismissed=true;story.hidden=true})
 const marks=Array.from({length:10},()=>{
    const marker=document.createElement('div')
    marker.className='iv33-mark'
    marker.innerHTML='<i></i><span></span>'
    root.appendChild(marker)
    return marker
 })
 document.body.appendChild(root)
 const p=new Vector3()
 // Interpolate on the HUD clock. Starting a compositor transition on the
 // clipped title on the first hit can stall a frame on desktop Chrome.
 const levels=new Float64Array(6)
 let then=-1,lock=null,ship=null,ttl=0
 function reset(){
   root.hidden=true;then=-1;lock=null;ship=null;ttl=0
   storyUntil=0;storyDismissed=false;lastLinks=6;lastPhase='idle';story.hidden=true;openingIndex=0
 }
 reset()
 function paint(towers,phase,eye,links,kills,age,portal,units,charge,elapsed){
   if(age-then<1/36&&phase===root.dataset.phase)return
   const blend=then<0||phase!==root.dataset.phase?1:1-Math.exp(-30*(age-then))
   then=age
   root.hidden=false
   root.dataset.phase=phase
   contact.hidden=true
   if(phase==='won'){
     if(lastPhase!=='won')say('TOWER CONTROL','City secure. The signal that opened the breach is still out there.',age,7)
     lastPhase=phase;lastLinks=links
     win.lastElementChild.textContent=document.body.classList.contains('touch33')?'Pause  /  Restart invasion':'R  /  Restart invasion'
     win.querySelector('small').textContent=kills+' eliminated  /  '+Math.floor(age/60)+':'+String(Math.floor(age%60)).padStart(2,'0')
     return
   }
   if(lastPhase!=='idle'&&phase!==lastPhase){
     if(phase==='core'){
       openingIndex=opening.length
       say('TOWER CONTROL','Shield is down. Hit the exposed core before it recharges.',age,6)
     }else if(phase==='closing'){
       openingIndex=opening.length
       say('AEGIS','Core offline. The rift is collapsing—clearing the blast zone.',age,6)
     }else if(phase==='feed'&&towers[6]?.restored){
       openingIndex=opening.length
       say('TOWER CONTROL','Failsafe activated. Three new relays just came online—find them, fast.',age,6)
     }
   }
   if(lastLinks>links&&links>0&&!towers[6]?.restored){
     openingIndex=opening.length
     say('TOWER CONTROL','Relay offline. The shield is weakening—keep moving.',age,4.5)
   }
   if(storyUntil&&age>=storyUntil)story.hidden=true
   if(!storyDismissed&&openingIndex<opening.length&&age>=[.6,4.1,7.8,11.6][openingIndex]){
     const [name,line]=opening[openingIndex++]
     say(name,line,age,3.25)
   }
   lastPhase=phase;lastLinks=links
   const closing=phase==='closing',core=towers[6]
   const second=links>0&&core.restored,total=second?3:6
   const incoming=second&&towers.some(t=>t.flight)
   label.textContent=incoming?'Relays inbound':links?'Destroy relays':closing?'Sealing rift':'Destroy core'
   value.textContent=links?(total-links)+' / '+total:closing?'':Math.ceil(core.hp/core.maxHp*100)+'%'
   let best=Infinity,focus=6
   for(let i=0;i<6;i++){
      bars[i].hidden=i>=total
      if(i>=total)continue
      const t=towers[(second?7:0)+i]
      const fraction=closing?elapsed/4.22:core.hp/core.maxHp
      const fill=links?t.hp/t.maxHp:Math.min(1,Math.max(0,fraction*6-i))
      const shown=levels[i]+(fill-levels[i])*blend
      levels[i]=Math.abs(fill-shown)<.002?fill:shown
      bars[i].style.setProperty('--fill',levels[i])
      if(!links||!t.hp)continue
      const d=eye.distanceToSquared(t.flight?.landing??t.pos)
      if(d<best){best=d;focus=t.id}
   }
   if(links&&lock!==6&&towers[lock]?.hp&&eye.distanceToSquared(towers[lock].flight?.landing??towers[lock].pos)<best*1.1)focus=lock
   lock=focus
   const w=innerWidth*.5 ,h=innerHeight*.5
   const tx=document.body.classList.contains('touch33') ? .655 : .79,ty=Math.max(.44,Math.min(.61,1-68/h))
   for(let i=0;i<marks.length;i++){
      const t=towers[i],mark=marks[i],primary=focus===i
      mark.hidden=true
      if(!t||elapsed>=1.94||!primary&&(!t.hp||i===6))continue
      if(closing)p.copy(portal)
      else p.copy(t.flight?.landing??t.pos).y+=t.height*.87
      const distance=p.distanceTo(eye)
      p.project(camera)
      if(!Number.isFinite(p.x+p.y))continue
      const back=p.z>1
      let x=back?-p.x:p.x,y=back?p.y:-p.y
      if(back&&!x&&!y)x=1
      const f=Math.max(Math.abs(x)/tx,Math.abs(y)/ty)
      const off=back||f>1
      if(off&&!primary)continue
      if(off){x/=f;y/=f}
      mark.hidden=false
      mark.className='iv33-mark'+(primary?' focus':'')+(off?' edge':'')
      mark.style.transform='translate('+Math.round(x*w)+'px,'+Math.round(y*h)+'px)'
      mark.firstElementChild.style.transform='rotate('+(off?Math.atan2(y,x)+Math.PI/2:.7854)+'rad)'
      if(primary){
        mark.lastElementChild.textContent=closing?'Rift':t.name+'  /  '+Math.round(distance)+' m'
        mark.lastElementChild.style.top=!off&&Math.abs(x)<.1&&y>-.13?'-29px':'13px'
      }
   }
   if(!closing){
     const hit=units.find(u=>u.kind==='capital'&&u.hp>0&&u.flash>0)
     if(hit){ship=hit;ttl=age+1.3}
     if(charge>0){
       contact.hidden=false
       contact.firstElementChild.textContent='Core lock  /  Evade'
       contact.lastElementChild.style.transform='scaleX('+charge+')'
     }else if(ship?.hp>0&&age<ttl){
       contact.hidden=false
       contact.firstElementChild.textContent='Dreadnought  /  '+Math.ceil((1-ship.damage)*100)+'%'
       contact.lastElementChild.style.transform='scaleX('+(1-ship.damage)+')'
     }
   }
 }
 return {reset,paint,dispose(){root.remove()}}
}
