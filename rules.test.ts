import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fresh, roll, move, destination, won} from './rules.ts'
test('opening rolls and turn ownership',()=>{
  assert.equal(roll(fresh(),2).player,1)
  const s=roll(fresh(),6)
  assert.equal(roll(s,3),s)
  const next=move(s,2)
  assert.deepEqual(next.pieces[0],[-1,-1,0,-1])
  assert.equal(next.player,0)
})
test('captures on shared track, protects stars',()=>{
  for(const [from,target,result] of [[1,28,-1],[7,34,34]]){
    const s=fresh()
    s.pieces[0][0]=from
    s.pieces[1][0]=target
    assert.equal(move(roll(s,1),0).pieces[1][0],result)
  }
})
test('exact finish and victory',()=>{
  const s=fresh()
  s.pieces[0]=[56,56,56,54]
  assert.equal(destination(54,3),null)
  const end=move(roll(s,2),3)
  assert.ok(won(end))
  assert.equal(roll(end,6),end)
})
test('dice trays keep each player’s last roll after a pass and a move',()=>{
  const passed=roll(fresh(),3)
  const entered=move(roll(passed,6),0)
  assert.deepEqual(entered.lastRolls,[3,6])
  assert.deepEqual(roll(entered,4).lastRolls,[3,4])
})
test('a four-player capture checks every opponent and preserves pieces in home lanes',()=>{
  const s=fresh(4)
  s.pieces=[[2,-1,-1,-1],[29,51,-1,-1],[42,42,-1,-1],[16,56,-1,-1]]
  const result=move(roll(s,1),0)
  assert.deepEqual(result.pieces,[[3,-1,-1,-1],[-1,51,-1,-1],[-1,-1,-1,-1],[-1,56,-1,-1]])
})
