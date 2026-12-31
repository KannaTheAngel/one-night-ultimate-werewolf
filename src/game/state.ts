import type { Card, CardId, DeckSlot, RoleId, Team } from './roles.ts'

export type SeatId = 1 | 2 | 3

export const SEAT_IDS: readonly SeatId[] = [1, 2, 3]

/** 首版固定由 1 号玩家操作，其余座位由电脑控制。 */
export const HUMAN_SEAT: SeatId = 1

export type PlayerController = 'human' | 'computer'

export interface PlayerState {
  readonly seat: SeatId
  readonly controller: PlayerController
  /** 当前持有的身份牌。 */
  readonly cardId: CardId
}

export interface NightStep {
  readonly role: RoleId
  /** 该步骤在夜间顺序中的位置，来自角色定义。 */
  readonly order: number
}

export interface Ballot {
  readonly voter: SeatId
  readonly target: SeatId
}

export type GamePhase = 'roleReveal' | 'night' | 'day' | 'voting' | 'result'

/** 引擎掌握的完整牌局真相。 */
export interface GameSnapshot {
  readonly cards: readonly Card[]
  readonly players: readonly PlayerState[]
  readonly deck: Readonly<Record<DeckSlot, CardId>>
}

export interface RoleRevealState extends GameSnapshot {
  readonly phase: 'roleReveal'
}

export interface NightState extends GameSnapshot {
  readonly phase: 'night'
  readonly nightSteps: readonly NightStep[]
  readonly currentStepIndex: number
}

export type SpeakingDirection = 'clockwise' | 'counterclockwise'

export interface DaySpeech {
  readonly startSeat: SeatId
  readonly direction: SpeakingDirection
  /** 按发言先后排列的座位顺序。 */
  readonly order: readonly SeatId[]
}

export interface DayState extends GameSnapshot {
  readonly phase: 'day'
  readonly speech: DaySpeech
}

export interface VotingState extends GameSnapshot {
  readonly phase: 'voting'
  readonly ballots: readonly Ballot[]
}

export type ResultReason = 'werewolf-eliminated' | 'villager-eliminated' | 'tie'

export interface GameOutcome {
  readonly winner: Team
  readonly reason: ResultReason
  readonly ballots: readonly Ballot[]
  readonly tally: Readonly<Record<SeatId, number>>
  readonly topSeats: readonly SeatId[]
}

export interface ResultState extends GameSnapshot {
  readonly phase: 'result'
  readonly outcome: GameOutcome
}

export type GameState = RoleRevealState | NightState | DayState | VotingState | ResultState

export function isSeatId(value: number): value is SeatId {
  return value === 1 || value === 2 || value === 3
}

export function roleOfCard(cards: readonly Card[], cardId: CardId): RoleId {
  const card = cards.find((candidate) => candidate.id === cardId)
  if (!card) {
    throw new Error(`未知的身份牌：${cardId}`)
  }
  return card.role
}

export function playerAt(players: readonly PlayerState[], seat: SeatId): PlayerState {
  const player = players.find((candidate) => candidate.seat === seat)
  if (!player) {
    throw new Error(`找不到 ${seat} 号玩家`)
  }
  return player
}

export function roleOfSeat(
  snapshot: Pick<GameSnapshot, 'cards' | 'players'>,
  seat: SeatId,
): RoleId {
  return roleOfCard(snapshot.cards, playerAt(snapshot.players, seat).cardId)
}
