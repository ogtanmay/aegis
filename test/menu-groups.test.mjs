import test from 'node:test'
import assert from 'node:assert/strict'
import {MENU_GROUPS,getGroupForAction,resolveNextGroup,mountMenuGroups} from '../src/menu-groups.js'

test('Main menu groups contain exact requested mode groupings',()=>{
  assert.equal(MENU_GROUPS.length,3)
  assert.deepEqual(MENU_GROUPS[0].ids,['start','freeFlight','patrol','arena','invasion','course'])
  assert.deepEqual(MENU_GROUPS[1].ids,['pier','grandPrix'])
  assert.deepEqual(MENU_GROUPS[2].ids,['starkTowerBtn','arcticBtn'])
})

test('Hangar stays standalone and is not trapped inside any mode group tab',()=>{
  assert.equal(getGroupForAction('gallery'),null)
  assert.equal(getGroupForAction('start'),'missions')
  assert.equal(getGroupForAction('grandPrix'),'events')
  assert.equal(getGroupForAction('arcticBtn'),'locations')
})

test('Group tab cycling wraps cleanly forward and backward',()=>{
  assert.equal(resolveNextGroup('missions',1),'events')
  assert.equal(resolveNextGroup('events',1),'locations')
  assert.equal(resolveNextGroup('locations',1),'missions')
  assert.equal(resolveNextGroup('missions',-1),'locations')
})

test('mountMenuGroups tracks forward and back tab-swap animation direction',()=>{
  const ctrl=mountMenuGroups()
  assert.equal(ctrl.active,'missions')
  ctrl.select('events')
  assert.equal(ctrl.active,'events')
  assert.equal(ctrl.direction,'forward')
  ctrl.select('locations')
  assert.equal(ctrl.direction,'forward')
  ctrl.select('missions')
  assert.equal(ctrl.direction,'back')
})
