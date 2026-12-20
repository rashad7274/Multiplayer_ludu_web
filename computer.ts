import {destination, move, roll, safe, square, won, type Match} from './rules.ts'

export const difficulties = ['Easy','Medium','Hard'] as const
export type Difficulty = typeof difficulties[number]

function choices(state:Match){
  if(!state.die || won(state)) return []
  return state.pieces[state.player].flatMap((position,i)=>
    destination(position,state.die)===null ? [] : [i])
}

// Evaluate a two-player position from the computer's perspective.
function score(state:Match, strategic:boolean){
  function value(position:number, seat:number){
    if(position<0)return 0
    if(position===56)return 190
    if(position>50)return 90+position
    const protectedSquare=safe(square(position,seat))
    return 18+position+(protectedSquare?14:0)
  }
  const totals=state.pieces.map((row,p)=>row.reduce((sum,n)=>sum+value(n,p),0))
  return totals[1]-totals[0]+(state.player===1?1:-1)*(strategic?10:6)
}

// Average the best legal response to each possible die, including bonus turns.
function expectedScore(state:Match){
  if(won(state))return 10000
  let total=0
  for(let face=1;face<=6;face++){
    const rolled=roll(state,face)
    const options=choices(rolled)
    const outcomes=options.length ? options.map(i=>move(rolled,i)) : [rolled]
    const values=outcomes.map(result=>won(result)
      ? (result.player===1?10000:-10000)
      : score(result,true))
    total+=state.player===1?Math.max(...values):Math.min(...values)
  }
  return total/6
}

export function computerChoice(state:Match,level:Difficulty):number|null{
  if(state.player!==1 || state.teamUp || state.pieces.length!==2)return null
  const legal=choices(state)
  if(!legal.length)return null
  if(level==='Easy')return legal[Math.floor(Math.random()*legal.length)]
  let best=legal[0]
  let highest=-Infinity
  for(const piece of legal){
    const result=move(state,piece)
    const points=level==='Hard'?expectedScore(result):score(result,false)
    if(points>highest){
      best=piece
      highest=points
    }
  }
  return best
}
