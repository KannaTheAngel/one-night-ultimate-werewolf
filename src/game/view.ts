import { GameRuleError } from './errors.ts'
import { DECK_SLOTS, type DeckSlot, type RoleId, type Team } from './roles.ts'
import {
  SEAT_IDS,
  isSeatId,
  playerAt,
  roleOfCard,
  roleOfSeat,
  type Ballot,
  type DaySpeech,
  type GameState,
  type NightState,
  type PlayerController,
  type ResultReason,
  type SeatId,
} from './state.ts'
import { getVoteTargets } from './voting.ts'

export interface PublicPlayer {
  readonly seat: SeatId
  readonly controller: PlayerController
  readonly isSelf: boolean
}

export type NightPerspective =
  | { readonly kind: 'waiting' }
  | { readonly kind: 'werewolf'; readonly otherWerewolves: readonly SeatId[] }

export interface NightView {
  /** 当前是夜晚的第几个步骤（从 1 开始）。 */
  readonly step: number
  readonly totalSteps: number
  readonly perspective: NightPerspective
}

export interface VotingView {
  /** 当前查看者可以投给的座位。 */
  readonly candidates: readonly SeatId[]
  readonly hasVoted: boolean
  readonly yourVote: SeatId | null
  /** 已提交的票数；只暴露数量，不暴露投票人是谁、投给了谁。 */
  readonly votedCount: number
  readonly totalVoters: number
}

export interface RevealedSeat {
  readonly seat: SeatId
  readonly controller: PlayerController
  readonly role: RoleId
  readonly votesReceived: number
}

export interface RevealedDeckCard {
  readonly slot: DeckSlot
  readonly role: RoleId
}

export interface ResultView {
  readonly winner: Team
  readonly reason: ResultReason
  readonly ballots: readonly Ballot[]
  readonly seats: readonly RevealedSeat[]
  readonly deck: readonly RevealedDeckCard[]
  readonly topSeats: readonly SeatId[]
}

interface PlayerViewBase {
  readonly viewer: SeatId
  /** 查看者自己的角色；只有本人知道自己拿到的牌。 */
  readonly yourRole: RoleId
  /** 公开的座位信息，不含任何人的角色或持牌。 */
  readonly players: readonly PublicPlayer[]
}

export interface RoleRevealView extends PlayerViewBase {
  readonly phase: 'roleReveal'
}

export interface NightPlayerView extends PlayerViewBase {
  readonly phase: 'night'
  readonly night: NightView
}

export interface DayPlayerView extends PlayerViewBase {
  readonly phase: 'day'
  /** 公开信息：从哪个座位开始、按什么方向发言。 */
  readonly speech: DaySpeech
}

export interface VotingPlayerView extends PlayerViewBase {
  readonly phase: 'voting'
  readonly voting: VotingView
}

export interface ResultPlayerView extends PlayerViewBase {
  readonly phase: 'result'
  readonly result: ResultView
}

/**
 * 单个玩家能看到的内容。它是引擎从完整真相中筛出来的新对象：
 * 结算前不包含其他玩家的角色、任何牌 ID、牌堆 A/B/C 或电脑的投票选择。
 */
export type PlayerView =
  | RoleRevealView
  | NightPlayerView
  | DayPlayerView
  | VotingPlayerView
  | ResultPlayerView

function describeNightPerspective(
  state: NightState,
  viewer: SeatId,
  viewerRole: RoleId,
): NightPerspective {
  const step = state.nightSteps[state.currentStepIndex]
  if (!step) {
    throw new Error('当前夜晚没有可执行的步骤')
  }
  if (step.role !== 'werewolf' || viewerRole !== 'werewolf') {
    return { kind: 'waiting' }
  }
  const otherWerewolves = SEAT_IDS.filter(
    (seat) => seat !== viewer && roleOfSeat(state, seat) === 'werewolf',
  )
  return { kind: 'werewolf', otherWerewolves }
}

export function getPlayerView(state: GameState, viewerSeat: number): PlayerView {
  if (!isSeatId(viewerSeat)) {
    throw new GameRuleError('INVALID_SEAT', `没有 ${viewerSeat} 号玩家`)
  }
  const viewer = viewerSeat
  const base = {
    viewer,
    yourRole: roleOfSeat(state, viewer),
    players: SEAT_IDS.map((seat) => {
      const player = playerAt(state.players, seat)
      return {
        seat,
        controller: player.controller,
        isSelf: seat === viewer,
      }
    }),
  }

  switch (state.phase) {
    case 'roleReveal':
      return { ...base, phase: 'roleReveal' }

    case 'night': {
      const night: NightView = {
        step: state.currentStepIndex + 1,
        totalSteps: state.nightSteps.length,
        perspective: describeNightPerspective(state, viewer, base.yourRole),
      }
      return { ...base, phase: 'night', night }
    }

    case 'day':
      return {
        ...base,
        phase: 'day',
        speech: {
          startSeat: state.speech.startSeat,
          direction: state.speech.direction,
          order: [...state.speech.order],
        },
      }

    case 'voting': {
      const yourBallot = state.ballots.find((ballot) => ballot.voter === viewer)
      const voting: VotingView = {
        candidates: getVoteTargets(viewer),
        hasVoted: yourBallot !== undefined,
        yourVote: yourBallot ? yourBallot.target : null,
        votedCount: state.ballots.length,
        totalVoters: SEAT_IDS.length,
      }
      return { ...base, phase: 'voting', voting }
    }

    case 'result': {
      const { outcome } = state
      const seats: RevealedSeat[] = SEAT_IDS.map((seat) => {
        const player = playerAt(state.players, seat)
        return {
          seat,
          controller: player.controller,
          role: roleOfSeat(state, seat),
          votesReceived: outcome.tally[seat],
        }
      })
      const deck: RevealedDeckCard[] = DECK_SLOTS.map((slot) => ({
        slot,
        role: roleOfCard(state.cards, state.deck[slot]),
      }))
      const result: ResultView = {
        winner: outcome.winner,
        reason: outcome.reason,
        ballots: outcome.ballots.map((ballot) => ({ voter: ballot.voter, target: ballot.target })),
        seats,
        deck,
        topSeats: [...outcome.topSeats],
      }
      return { ...base, phase: 'result', result }
    }
  }
}
