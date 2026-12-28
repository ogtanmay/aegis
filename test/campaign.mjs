import assert from 'node:assert/strict'
import {Scene} from 'three'
import {CAMPAIGN_MISSIONS,CAMPAIGN_STORAGE_KEY,createCampaign} from '../src/campaign.js'
import {createCampaignWorkshop} from '../src/campaign-workshop.js'
import {createHall} from '../src/hall.js'
import {suits,finishes} from '../src/suits.js'

function memoryStore(initial={}){
 const data=new Map(Object.entries(initial))
 return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)}
}

const storage=memoryStore()
const campaign=createCampaign({storage})
assert.equal(campaign.current.id,'workshop')
assert.equal(campaign.completeCount,0)
assert.equal(campaign.isUnlocked('workshop'),true)
assert.equal(campaign.isUnlocked('flight'),false)
assert.equal(campaign.complete('flight'),false,'future mission cannot be completed early')
assert.equal(campaign.complete('workshop'),true)
assert.equal(campaign.current.id,'flight')
assert.deepEqual(campaign.completed,['workshop'])
const restored=createCampaign({storage})
assert.equal(restored.current.id,'flight','campaign progress survives a reload')
assert.equal(restored.isUnlocked('flight'),true)
assert.equal(restored.isComplete('workshop'),true)
for(const mission of CAMPAIGN_MISSIONS.slice(1))assert.equal(restored.complete(mission.id),true)
assert.equal(restored.current,null,'completing the last mission ends the campaign')
restored.reset()
assert.equal(createCampaign({storage}).current.id,'workshop','replay starts at the first chapter')

const malformed=memoryStore({[CAMPAIGN_STORAGE_KEY]:'not-json'})
assert.equal(createCampaign({storage:malformed}).current.id,'workshop')
const skipped=memoryStore({[CAMPAIGN_STORAGE_KEY]:JSON.stringify({completed:['workshop','monger']})})
assert.equal(createCampaign({storage:skipped}).current.id,'flight','out-of-order save entries do not skip chapters')

const scene=new Scene(),workshop=createCampaignWorkshop(scene)
assert.equal(workshop.root.visible,false)
workshop.setVisible(true)
for(let i=1;i<=4;i++){
 const result=workshop.advance()
 assert.equal(result.index,i)
 assert.equal(result.done,i===4)
}
assert.equal(workshop.built,4)
assert.equal(workshop.advance().done,true)
workshop.reset()
assert.equal(workshop.built,0)
workshop.setVisible(false)
assert.equal(workshop.root.visible,false)
assert.equal(scene.children.length,1)

let assembled=null
const hall=createHall({suits,finishes,onEquip(){},onSuitUp:(index,info)=>{assembled={index,...info}}})
hall.enter(0,{campaign:true})
assert.equal(hall.active,true)
for(let i=1;i<=4;i++)assert.equal(hall.advanceCampaignBuild().index,i)
hall.triggerSuitUp(0)
hall.update(1.1)
assert.deepEqual(assembled,{index:0,campaign:true},'the first-suit assembly completes from the cave workshop')
hall.exit();hall.dispose()

console.log(JSON.stringify({chapters:CAMPAIGN_MISSIONS.length,first:CAMPAIGN_MISSIONS[0].title,workshopParts:4,persistence:true,sequence:true,hallAssembly:true}))
