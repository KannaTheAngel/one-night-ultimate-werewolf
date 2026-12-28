import { ROLE_DEFINITIONS } from './roles.ts'
import {
  SEAT_IDS,
  roleOfSeat,
  type Ballot,
  type GameOutcome,
  type GameSnapshot,
  type ResultReason,
  type SeatId,
} from './state.ts'

/** 某位玩家可以投的对象：除自己以外的所有在场玩家。 */
export function getVoteTargets(voter: SeatId): SeatId[] {
  return SEAT_IDS.filter((seat) => seat !== voter)
}

/**
 * 计票并判定胜负（只在所有玩家都投完票后调用）：
 * - 最高票是狼人 → 好人胜利；
 * - 最高票是村民 → 狼人胜利；
 * - 最高票平票 → 狼人胜利。
 */
export function settleVotes(
  snapshot: Pick<GameSnapshot, 'cards' | 'players'>,
  ballots: readonly Ballot[],
): GameOutcome {
  const tally: Record<SeatId, number> = { 1: 0, 2: 0, 3: 0 }
  for (const ballot of ballots) {
    tally[ballot.target] += 1
  }

  const maxVotes = Math.max(...SEAT_IDS.map((seat) => tally[seat]))
  const topSeats = SEAT_IDS.filter((seat) => tally[seat] === maxVotes)

  let winner: GameOutcome['winner']
  let reason: ResultReason
  if (topSeats.length > 1) {
    winner = 'werewolf'
    reason = 'tie'
  } else {
    const topRole = roleOfSeat(snapshot, topSeats[0])
    if (ROLE_DEFINITIONS[topRole].team === 'werewolf') {
      winner = 'village'
      reason = 'werewolf-eliminated'
    } else {
      winner = 'werewolf'
      reason = 'villager-eliminated'
    }
  }

  return {
    winner,
    reason,
    ballots: [...ballots],
    tally,
    topSeats,
  }
}
