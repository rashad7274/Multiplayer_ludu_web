export type Player = 0 | 1 | 2 | 3
export type Match = { pieces: number[][], player: Player, die: number, message: string, lastRolls?: number[], sixes?: number }
export const names = ['Coral', 'Ocean', 'Gold', 'Mint']
export const quadrant = [0,2,1,3]
export const fresh = (count=2): Match => ({
  pieces: Array.from({length:count},()=>Array(4).fill(-1)), player: 0, die: 0, message: 'Coral opens the game.'
})
export function destination(position: number, die: number) {
  if (position === -1) return die === 6 ? 0 : null
  return position + die <= 56 ? position + die : null
}
export const square = (position: number, player: number) => (position + quadrant[player] * 13) % 52
export const safe = (cell: number) => [0, 8].includes(cell % 13)
export const won = (s: Match) => s.pieces[s.player].every(p => p === 56)
const nextPlayer = (s:Match) => ((s.player+1)%s.pieces.length) as Player
export function roll(s: Match, die: number): Match {
  if (s.die || won(s) || !Number.isInteger(die) || die < 1 || die > 6) return s
  const lastRolls = s.pieces.map((_,i)=>s.lastRolls?.[i] ?? 0)
  lastRolls[s.player] = die
  const sixes = die === 6 ? (s.sixes ?? 0) + 1 : 0
  const name = names[s.player]
  if (sixes >= 3) {
    return {...s, lastRolls, sixes:0, player:nextPlayer(s),
      message:name + ' rolled three sixes in a row. Third roll cancelled.'}
  }
  const pending = {...s, lastRolls, sixes, die,
    message:name + ' rolled ' + die + '. Choose a highlighted piece.'}
  const legal = s.pieces[s.player].flatMap((position,i) =>
    destination(position,die) === null ? [] : [i])
  if (legal.length === 1) return move(pending,legal[0])
  if (legal.length > 1) return pending
  return {...s, lastRolls, sixes, player:die === 6 ? s.player : nextPlayer(s),
    message:name + ' rolled ' + die + ' with no legal move.' + (die === 6 ? ' Roll again.' : '')}
}
export function move(s: Match, i: number): Match {
  if (!s.die || won(s) || !Number.isInteger(i) || i < 0 || i > 3) return s
  const next = destination(s.pieces[s.player][i], s.die)
  if (next === null) return s
  const pieces = s.pieces.map(row => [...row])
  pieces[s.player][i] = next
  const cell = square(next, s.player)
  let captured = 0
  if(next<=50 && !safe(cell)){
    pieces.forEach((row,opponent)=>{
      if(opponent===s.player) return
      pieces[opponent]=row.map(p=>{
        if(p<0 || p>50 || square(p,opponent)!==cell) return p
        captured++
        return -1
      })
    })
  }
  const win = pieces[s.player].every(p => p === 56)
  const bonus = s.die === 6 || captured > 0 || next === 56
  let action = 'moved piece ' + (i+1)
  if(captured) action = 'captured ' + captured + (captured===1?' piece':' pieces')
  if(next===56) action = 'brought piece ' + (i+1) + ' home'
  const name = names[s.player]
  return {...s, pieces, die:0, player:win || bonus ? s.player : nextPlayer(s),
    sixes:s.die===6 && !win ? s.sixes ?? 1 : 0,
    message:win ? name+' wins!' : name+' '+action+(bonus?' and rolls again.':'.')}
}
