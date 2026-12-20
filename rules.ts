export type Player = 0 | 1 | 2 | 3
export type Match = { pieces: number[][], player: Player, die: number, message: string, lastRolls?: number[] }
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
  if (s.pieces[s.player].some(p => destination(p, die) !== null))
    return {...s, lastRolls, die, message: names[s.player] + ' rolled ' + die + '. Choose a highlighted piece.'}
  return {...s, lastRolls, player: die === 6 ? s.player : nextPlayer(s), message: names[s.player] + ' rolled ' + die + ' with no legal move.'}
}
export function move(s: Match, i: number): Match {
  if (!s.die || won(s) || !Number.isInteger(i) || i < 0 || i > 3) return s
  const next = destination(s.pieces[s.player][i], s.die)
  if (next === null) return s
  const pieces = s.pieces.map(row => [...row])
  pieces[s.player][i] = next
  const cell = square(next, s.player)
  if(next<=50 && !safe(cell)){
    pieces.forEach((row,opponent)=>{
      if(opponent!==s.player) pieces[opponent]=row.map(p=>
        p>=0 && p<=50 && square(p,opponent)===cell ? -1 : p)
    })
  }
  const win = pieces[s.player].every(p => p === 56)
  return {...s, pieces, die: 0, player: win || s.die === 6 ? s.player : nextPlayer(s),
    message: win ? names[s.player] + ' wins!' : names[s.player] + ' moved piece ' + (i+1) + (s.die === 6 ? ' and rolls again.' : '.')}
}
