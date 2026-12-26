export type Player = 0 | 1 | 2 | 3
export type Match = { seats?: number[], teamUp?: boolean, pieces: number[][], player: Player, die: number, message: string, lastRolls?: number[], sixes?: number, ranks?: Player[] }
export const names = ['Magma', 'Volt', 'Canopy', 'Monsoon']
export const colors = ['red','yellow','green','blue']
export function displayMessage(message:string){
  return message.replace(/\b(Red|Yellow|Green|Blue)\b/g, color=>names[colors.indexOf(color.toLowerCase())])
}
export const quadrant = [0,2,1,3]
export const fresh = (count=2, teamUp=false): Match => ({
  teamUp,
  pieces: Array.from({length:count},()=>Array(4).fill(-1)), player: 0, die: 0, message: names[0]+' opens the game.'
})
export function destination(position: number, die: number) {
  if (position === -1) return die === 6 ? 0 : null
  return position + die <= 56 ? position + die : null
}
export const square = (position: number, player: number) => (position + quadrant[player] * 13) % 52
export const safe = (cell: number) => [0, 8].includes(cell % 13)
export const places = ['1st','2nd','3rd','4th']
export const teams:Player[][] = [[0,1],[2,3]]
export const teamName = (seat:number) => seat<2 ? 'Team A' : 'Team B'
export function pieceOwner(s:Match):Player {
  if(s.teamUp && s.pieces[s.player].every(n=>n===56))return (s.player^1) as Player
  return s.player
}
export function standings(s:Match):Player[] {
  if(s.teamUp)return []
  if(s.ranks) return s.ranks
  // Older completed matches stored only the winner.
  return s.pieces[s.player].every(p=>p===56) ? [s.player] : []
}
export function won(s:Match){
  if(s.teamUp)return teams[Math.floor(s.player/2)].every(p=>s.pieces[p].every(n=>n===56))
  return s.ranks ? s.ranks.length===s.pieces.length : standings(s).length>0
}
const colorOf=(s:Match,p:number)=>s.seats?.[p] ?? p
function nextPlayer(s:Match):Player {
  for(let offset=1;offset<quadrant.length;offset++){
    const corner=(quadrant[colorOf(s,s.player)]+offset)%quadrant.length
    const color=quadrant.indexOf(corner)
    const candidate=(s.seats?s.seats.indexOf(color):color) as Player
    if(candidate>=0 && candidate<s.pieces.length && !s.ranks?.includes(candidate))return candidate
  }
  return s.player
}
export function roll(s: Match, die: number): Match {
  if (s.die || won(s) || !Number.isInteger(die) || die < 1 || die > 6) return s
  const lastRolls = s.pieces.map((_,i)=>s.lastRolls?.[i] ?? 0)
  lastRolls[s.player] = die
  const sixes = die === 6 ? (s.sixes ?? 0) + 1 : 0
  const name = names[colorOf(s,s.player)]
  if (sixes >= 3) {
    return {...s, lastRolls, sixes:0, player:nextPlayer(s),
      message:name + ' rolled three sixes in a row. Third roll cancelled.'}
  }
  const pending = {...s, lastRolls, sixes, die,
    message:name + ' rolled ' + die + '. Choose a highlighted piece.'}
  const legal = s.pieces[pieceOwner(s)].flatMap((position,i) =>
    destination(position,die) === null ? [] : [i])
  if (legal.length === 1) return move(pending,legal[0])
  if (legal.length > 1) return pending
  return {...s, lastRolls, sixes, player:die === 6 ? s.player : nextPlayer(s),
    message:name + ' rolled ' + die + ' with no legal move.' + (die === 6 ? ' Roll again.' : '')}
}
export function move(s: Match, i: number): Match {
  if (!s.die || won(s) || !Number.isInteger(i) || i < 0 || i > 3) return s
  const owner=pieceOwner(s)
  const next = destination(s.pieces[owner][i], s.die)
  if (next === null) return s
  const pieces = s.pieces.map(row => [...row])
  pieces[owner][i] = next
  const cell = square(next,colorOf(s,owner))
  let captured = 0
  if(next<=50 && !safe(cell)){
    pieces.forEach((row,opponent)=>{
      if(opponent===owner || (s.teamUp && teamName(opponent)===teamName(owner))) return
      pieces[opponent]=row.map(p=>{
        if(p<0 || p>50 || square(p,colorOf(s,opponent))!==cell) return p
        captured++
        return -1
      })
    })
  }
  const name = names[colorOf(s,s.player)]
  if(s.teamUp && won({...s,pieces})){
    return {...s,pieces,die:0,sixes:0,message:teamName(s.player)+' wins!'}
  }
  if(!s.teamUp && pieces[s.player].every(p=>p===56)){
    const ranks = [...(s.ranks ?? []),s.player]
    const player = nextPlayer(s)
    if(ranks.length===pieces.length-1){
      ranks.push(player)
      return {...s,pieces,ranks,player:ranks[0],die:0,sixes:0,message:names[colorOf(s,ranks[0])]+' wins!'}
    }
    return {...s,pieces,ranks,player,die:0,sixes:0,
      message:name+' finished '+places[ranks.length-1]+'. '+names[colorOf(s,player)]+' rolls next.'}
  }
  const bonus = s.die === 6 || captured > 0 || next === 56
  let action = 'moved piece ' + (i+1)
  if(captured) action = 'captured ' + captured + (captured===1?' piece':' pieces')
  if(next===56) action = 'brought piece ' + (i+1) + ' home'
  if(owner!==s.player) action+=' for '+names[colorOf(s,owner)]
  return {...s, pieces, die:0, player:bonus ? s.player : nextPlayer(s),
    sixes:s.die===6 ? s.sixes ?? 1 : 0,
    message:name+' '+action+(bonus?' and rolls again.':'.')}
}
