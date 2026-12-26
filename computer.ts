import {legalPieces, onTrack, teamName, homeLocked, move, roll, safe, square, won, type Player, type Match} from './rules.ts'

export const difficulties = ['Easy','Medium','Hard'] as const
export type Difficulty = typeof difficulties[number]

function choices(state:Match){
  if(!state.die || won(state)) return []
  return legalPieces(state)
}

// Score from the acting bot's perspective, even after the turn changes.
function score(state:Match, bot:Player, strategic:boolean){
  function value(position:number, seat:number){
    if(position<0)return 0
    if(position===56)return 190
    if(!onTrack(position))return 90+position
    const protectedSquare=safe(square(position,state.seats?.[seat]??seat))
    return 18+(homeLocked(state,seat)?0:position)+(protectedSquare?14:0)
  }
  const totals=state.pieces.map((row,p)=>row.reduce((sum,n)=>sum+value(n,p),0))
  if(state.ranks?.includes(bot))return 10000-1000*state.ranks.indexOf(bot)
  if(state.teamUp){
    if(won(state))return teamName(state.player)===teamName(bot)?10000:-10000
    return totals.reduce((sum,v,p)=>sum+(teamName(p)===teamName(bot)?v:-v),0)
  }
  const rivals=totals.filter((_,seat)=>seat!==bot)
  return (homeLocked(state,bot)?-100:0)+totals[bot]-rivals.reduce((a,b)=>a+b,0)/rivals.length+(state.player===bot?1:-1)*(strategic?10:6)
}

// Average the best legal response to each possible die, including bonus turns.
function expectedScore(state:Match,bot:Player){
  if(won(state)||state.ranks?.includes(bot))return score(state,bot,true)
  let total=0
  for(let face=1;face<=6;face++){
    const rolled=roll(state,face)
    const options=choices(rolled)
    const outcomes=options.length ? options.map(i=>move(rolled,i)) : [rolled]
    // Each opponent chooses the reply most valuable to its own seat.
    const actor=state.player
    const reply=outcomes.reduce((best,next)=>score(next,actor,true)>score(best,actor,true)?next:best)
    total+=score(reply,bot,true)
  }
  return total/6
}

export function computerChoice(state:Match,level:Difficulty,human:Player|null=0):number|null{
  if(state.player===human || (state.teamUp && human!==null))return null
  const legal=choices(state)
  if(!legal.length)return null
  if(level==='Easy')return legal[Math.floor(Math.random()*legal.length)]
  let best=legal[0]
  let highest=-Infinity
  for(const piece of legal){
    const result=move(state,piece)
    const points=level==='Hard'?expectedScore(result,state.player):score(result,state.player,false)
    if(points>highest){
      best=piece
      highest=points
    }
  }
  return best
}
