import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fresh, roll, move, destination, won, bypass, homeLocked, legalPieces} from './rules.ts'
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
    assert.equal(roll(s,1).pieces[1][0],result)
  }
})
test('exact finish and victory',()=>{
  const s=fresh()
  s.pieces[0]=[56,56,56,54]
  assert.equal(destination(54,3),null)
  const end=roll(s,2)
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
  const result=roll(s,1)
  assert.deepEqual(result.pieces,[[3,-1,-1,-1],[-1,51,-1,-1],[-1,-1,-1,-1],[-1,56,-1,-1]])
})
test('third six cancels only the third move, even across a saved match',()=>{
  const first=move(roll(fresh(),6),0)
  const second=move(roll(first,6),0)
  const third=roll(JSON.parse(JSON.stringify(second)),6)
  assert.equal(second.pieces[0][0],6)
  assert.deepEqual(third.pieces,second.pieces)
  assert.equal(third.die,0)
  assert.equal(third.player,1)
  assert.equal(third.sixes,0)
})
test('forced capture resets six streak and gives another roll',()=>{
  const s=fresh()
  s.sixes=2
  s.pieces[0][0]=1
  s.pieces[1][0]=28
  const result=roll(s,1)
  assert.equal(result.player,0)
  assert.equal(result.pieces[1][0],-1)
  assert.equal(result.die,0)
  assert.equal(roll(result,6).sixes,1)
})
test('exact home gives a bonus, with manual choice preserved',()=>{
  const s=fresh()
  s.pieces[0]=[54,20,56,56]
  const choice=roll(s,2)
  assert.equal(choice.die,2)
  const home=move(choice,0)
  assert.equal(home.player,0)
  assert.equal(home.pieces[0][0],56)
  const forced=roll(home,3)
  assert.equal(forced.pieces[0][1],23)
  assert.equal(forced.player,1)
})
test('six and capture together give one bonus and no-move sixes count',()=>{
  const s=fresh()
  s.pieces[0]=[1,56,56,56]
  s.pieces[1][0]=33
  const capture=roll(s,6)
  assert.equal(capture.player,0)
  assert.equal(capture.pieces[1][0],-1)
  assert.equal(roll(capture,2).player,1)
  s.pieces[0][0]=55
  assert.equal(roll(roll(roll(s,6),6),6).player,1)
})
test('classic turns go clockwise and skip empty corners',()=>{
  for(const order of [[0,1],[0,2,1],[0,2,1,3]]){
    let state=fresh(order.length)
    for(const seat of [...order,0]){
      assert.equal(state.player,seat)
      state=roll(state,2)
    }
  }
})
test('four players finish out of seat order, skip spectators and assign last place',()=>{
  const s=fresh(4)
  s.player=2
  s.pieces=s.pieces.map(()=>[56,56,56,55])
  const first=roll(s,1)
  assert.deepEqual(first.ranks,[2])
  assert.equal(first.player,1)
  assert.equal(won(first),false)
  const second=roll(JSON.parse(JSON.stringify(first)),1)
  assert.deepEqual(second.ranks,[2,1])
  assert.equal(second.player,3)
  const passed=roll(roll(second,2),2)
  assert.equal(passed.player,3)
  const end=roll(passed,1)
  assert.deepEqual(end.ranks,[2,1,3,0])
  assert.equal(won(end),true)
  assert.equal(roll(end,6),end)
})
test('previously completed matches stay finished',()=>{
  const old=fresh(3)
  old.pieces[0].fill(56)
  assert.ok(won(old))
  assert.equal(roll(old,1),old)
})
test('team turns alternate clockwise and teammates can share a square',()=>{
  let state=fresh(4,true)
  for(const seat of [2,1,3,0]){
    state=roll(state,1)
    assert.equal(state.player,seat)
  }
  state.pieces[0][0]=1
  state.pieces[1][0]=28
  const result=roll(state,1)
  assert.equal(result.pieces[1][0],28)
  assert.equal(result.player,2)
})
test('a finished player helps on bonus and ordinary turns until the eighth piece finishes',()=>{
  const state=fresh(4,true)
  state.pieces[0]=[56,56,56,55]
  state.pieces[1]=[56,56,54,55]
  const help=roll(state,1)
  assert.equal(won(help),false)
  assert.equal(help.player,0)
  const choice=roll(help,1)
  const moved=move(choice,3)
  assert.equal(moved.pieces[1][3],56)
  assert.equal(moved.player,0)
  const end=roll(moved,2)
  assert.ok(won(end))
  assert.equal(end.message,'Team A wins!')
})

import {computerChoice,difficulties} from './computer.ts'
test('computer only chooses legal pieces on its own turn',()=>{
  const s=fresh()
  s.pieces[1]=[55,10,56,24]
  for(const level of difficulties){
    assert.equal(computerChoice(s,level),null)
    const pending=roll({...s,player:1},3)
    assert.ok([1,3].includes(computerChoice(pending,level)!))
    assert.equal(computerChoice({...pending,player:0},level),null)
  }
})
test('computer takes a capture and prioritizes finishing over ordinary progress',()=>{
  const s=fresh()
  s.player=1
  s.pieces[0][0]=29
  s.pieces[1]=[14,2,-1,-1]
  assert.equal(computerChoice(roll(s,1),'Medium'),1)
  s.pieces[1]=[14,55,-1,-1]
  for(const level of ['Medium','Hard'] as const)assert.equal(computerChoice(roll(s,1),level),1)
})

test('solo matches allow any human seat and leave every other seat to AI',()=>{
  for(const count of [2,4]){
    for(const human of [0,1,2,3] as const){
      if(human>=count)continue
      for(const player of [0,1,2,3] as const){
        if(player>=count)continue
        const pending=roll({...fresh(count),player},6)
        for(const level of difficulties){
          const piece=computerChoice(pending,level,human)
          if(player===human)assert.equal(piece,null)
          else assert.ok(piece!==null && move(pending,piece)!==pending)
        }
      }
    }
  }
})

test('three bots complete the rankings after the human finishes first',()=>{
  let s=fresh(4)
  s.pieces[0]=[56,56,56,55]
  s=roll(s,1)
  let seed=42
  for(let turns=0;turns<2000 && !won(s);turns++){
    assert.notEqual(s.player,0)
    seed=seed*16807%2147483647
    s=roll(s,1+seed%6)
    if(s.die){
      const piece=computerChoice(s,'Hard',0)
      assert.notEqual(piece,null)
      s=move(s,piece!)
    }
  }
  assert.ok(won(s))
  assert.equal(s.ranks?.[0],0)
  assert.equal(new Set(s.ranks).size,4)
})

test('custom lobby colors determine captures and clockwise turns',()=>{
  const state={...fresh(3),seats:[2,3,0]}
  state.pieces[0][0]=0
  state.pieces[2][0]=14
  const captured=roll(state,1)
  assert.equal(captured.pieces[2][0],-1)
  assert.match(captured.message,/Canopy captured/)
  const next=roll(captured,1)
  assert.equal(next.player,1)
  assert.equal(roll(next,1).player,2)
})

test('protected stacks reject landing but allow passing, safe sharing and forced alternatives',()=>{
  const s=fresh(2,false,{blocks:true})
  s.pieces=[[26,28,-1,-1],[1,1,-1,-1]]
  const pending={...s,die:1}
  assert.deepEqual(legalPieces(pending),[1])
  assert.equal(move(pending,0),pending)
  assert.deepEqual(roll(s,1).pieces[0],[26,29,-1,-1])
  assert.equal(move(roll(s,2),0).pieces[0][0],28)
  s.pieces=[[25,-1,-1,-1],[0,0,-1,-1]]
  assert.deepEqual(roll(s,1).pieces,[[26,-1,-1,-1],[0,0,-1,-1]])
})

test('Quick starts with one active guti and ends on the first exact finish',()=>{
  const s=fresh(4,false,{quick:true})
  assert.ok(s.pieces.every(row=>row.join()==='0,-1,-1,-1'))
  s.pieces[0][0]=55
  assert.equal(won(roll(s,2)),false)
  const result=roll(s,1)
  assert.equal(won(result),true)
  assert.deepEqual(result.ranks,[0])
  assert.equal(roll(result,6),result)
})

test('locked home uses the last outer square and a capture unlocks every guti',()=>{
  const s=fresh(2,false,{requireCapture:true})
  s.pieces[0][0]=50
  const outside=roll(s,1)
  assert.equal(outside.pieces[0][0],bypass)
  assert.equal(roll({...outside,player:0},1).pieces[0][0],0)
  assert.equal(roll(s,4).pieces[0][0],2)
  s.pieces[1][0]=25
  const capture=roll(s,1)
  assert.equal(capture.pieces[1][0],-1)
  assert.equal(homeLocked(capture,0),false)
  assert.equal(homeLocked(capture,1),true)
  capture.pieces[0][1]=50
  assert.equal(move(roll(capture,1),1).pieces[0][1],51)
})

test('team capture unlocks partners and a bot can move for a teammate',()=>{
  const s=fresh(4,true,{requireCapture:true,blocks:true})
  s.pieces[0][0]=13
  s.pieces[2][0]=1
  const result=roll(s,1)
  assert.deepEqual(result.unlocked,[true,true,false,false])
  result.pieces[0].fill(56)
  result.pieces[1]=[3,55,-1,-1]
  const pending=roll(result,1)
  assert.equal(computerChoice(pending,'Medium',null),1)
})
