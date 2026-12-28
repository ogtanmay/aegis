export const CAMPAIGN_STORAGE_KEY='aegis.storyCampaign.v1'

export const CAMPAIGN_MISSIONS=[
 {id:'workshop',chapter:'CHAPTER 01',title:'The First Suit',location:'CAVE WORKSHOP',objective:'Build the prototype armor, then suit up.'},
 {id:'flight',chapter:'CHAPTER 02',title:'First Flight',location:'THE CITY',objective:'Climb above 120 m and hold steady flight for 5 seconds.'},
 {id:'convoy',chapter:'CHAPTER 03',title:'The Weapons Run',location:'CITY PERIMETER',objective:'Clear a City Patrol wave to stop the weapons shipment.'},
 {id:'monger',chapter:'CHAPTER 04',title:'Iron Monger',location:'STARK INDUSTRIES',objective:'Defeat Iron Monger.'},
 {id:'riftfall',chapter:'CHAPTER 05',title:'Riftfall',location:'NORTHSTAR CITY',objective:'Break the relays and seal the invasion rift.'}
]

const ids=new Set(CAMPAIGN_MISSIONS.map(m=>m.id))

export function createCampaign({storage=globalThis.localStorage,onChange}={}){
 let completed=[]
 try{
  const saved=JSON.parse(storage?.getItem?.(CAMPAIGN_STORAGE_KEY)||'null')
  if(Array.isArray(saved?.completed)){
   for(const mission of CAMPAIGN_MISSIONS){
    if(!saved.completed.includes(mission.id))break
    completed.push(mission.id)
   }
  }
 }catch{}
 function save(){
  try{storage?.setItem?.(CAMPAIGN_STORAGE_KEY,JSON.stringify({version:1,completed}))}catch{}
 }
 function complete(id){
  const mission=CAMPAIGN_MISSIONS[completed.length]
  if(!mission||mission.id!==id)return false
  completed=[...completed,id]
  save();onChange?.(api.current,api.completed)
  return true
 }
 function reset(){completed=[];save();onChange?.(api.current,api.completed)}
 const api={
  get current(){return CAMPAIGN_MISSIONS[completed.length]??null},
  get completed(){return [...completed]},
  get completeCount(){return completed.length},
  isUnlocked(id){return CAMPAIGN_MISSIONS.findIndex(m=>m.id===id)<=completed.length&&ids.has(id)},
  isComplete(id){return completed.includes(id)},
  complete,reset
 }
 return api
}
