import { buildDaySpeech } from './day.ts'
import { dealWithAtLeastOneWerewolf } from './deal.ts'
import { GameRuleError } from './errors.ts'
import { buildNightSteps } from './night.ts'
import { randomInt, type Rng } from './random.ts'
import {
  SEAT_IDS,
  isSeatId,
  type Ballot,
  type DayState,
  type GamePhase,
  type GameSnapshot,
  type GameState,
  type NightState,
  type ResultState,
  type RoleRevealState,
  type VotingState,
} from './state.ts'
import { getVoteTargets, settleVotes } from './voting.ts'

const PHASE_LABELS: Record<GamePhase, string> = {
  roleReveal: '查看身份',
  night: '夜晚',
  day: '白天',
  voting: '投票',
  result: '结算',
}

function assertPhase<K extends GamePhase>(
  state: GameState,
  expected: K,
  action: string,
): asserts state is Extract<GameState, { phase: K }> {
  if (state.phase !== expected) {
    throw new GameRuleError(
      'WRONG_PHASE',
      `「${action}」只能在「${PHASE_LABELS[expected]}」阶段进行；当前处于「${PHASE_LABELS[state.phase]}」阶段`,
    )
  }
}

function snapshotOf(state: GameState): GameSnapshot {
  return { cards: state.cards, players: state.players, deck: state.deck }
}

function enterDay(snapshot: GameSnapshot, rng: Rng): DayState {
  return { ...snapshot, phase: 'day', speech: buildDaySpeech(rng) }
}

/** 开始新的一局：洗牌并发给 1~3 号玩家与牌堆 A/B/C。 */
export function createGame(rng: Rng): RoleRevealState {
  const deal = dealWithAtLeastOneWerewolf(rng)
  return {
    phase: 'roleReveal',
    cards: deal.cards,
    players: deal.players,
    deck: deal.deck,
  }
}

/** 结束查看身份，进入夜晚。夜间步骤按角色定义生成，不按座位遍历。 */
export function beginNight(state: GameState, rng: Rng): GameState {
  assertPhase(state, 'roleReveal', '进入夜晚')
  const snapshot = snapshotOf(state)
  const nightSteps = buildNightSteps(snapshot)
  if (nightSteps.length === 0) {
    return enterDay(snapshot, rng)
  }
  const night: NightState = {
    ...snapshot,
    phase: 'night',
    nightSteps,
    currentStepIndex: 0,
  }
  return night
}

/** 完成当前夜间步骤并进入下一步；最后一步结束后进入白天并随机决定发言顺序。 */
export function advanceNight(state: GameState, rng: Rng): GameState {
  assertPhase(state, 'night', '推进夜晚')
  const nextStepIndex = state.currentStepIndex + 1
  if (nextStepIndex >= state.nightSteps.length) {
    return enterDay(snapshotOf(state), rng)
  }
  const night: NightState = { ...state, currentStepIndex: nextStepIndex }
  return night
}

/** 白天讨论结束，进入投票。 */
export function beginVoting(state: GameState): GameState {
  assertPhase(state, 'day', '开始投票')
  const voting: VotingState = { ...snapshotOf(state), phase: 'voting', ballots: [] }
  return voting
}

/** 提交一票；收齐所有在场玩家的票后自动计票并进入结算。 */
export function castVote(state: GameState, voter: number, target: number): GameState {
  assertPhase(state, 'voting', '投票')
  if (!isSeatId(voter)) {
    throw new GameRuleError('INVALID_SEAT', `没有 ${voter} 号玩家`)
  }
  if (!isSeatId(target)) {
    throw new GameRuleError('INVALID_VOTE_TARGET', `不能投给不存在的 ${target} 号玩家`)
  }
  if (voter === target) {
    throw new GameRuleError('SELF_VOTE', `${voter} 号玩家不能投给自己`)
  }
  if (state.ballots.some((ballot) => ballot.voter === voter)) {
    throw new GameRuleError('ALREADY_VOTED', `${voter} 号玩家已经投过票，不能改票`)
  }

  const ballots: Ballot[] = [...state.ballots, { voter, target }]
  const allVoted = SEAT_IDS.every((seat) => ballots.some((ballot) => ballot.voter === seat))
  if (allVoted) {
    const outcome = settleVotes(state, ballots)
    const result: ResultState = { ...snapshotOf(state), phase: 'result', outcome }
    return result
  }
  const voting: VotingState = { ...state, ballots }
  return voting
}

/** 让还没投票的电脑玩家各自在合法候选人中随机投一票。 */
export function castComputerVotes(state: GameState, rng: Rng): GameState {
  assertPhase(state, 'voting', '电脑投票')
  let current: GameState = state
  for (const player of state.players) {
    if (player.controller !== 'computer') continue
    if (current.phase !== 'voting') break
    if (current.ballots.some((ballot) => ballot.voter === player.seat)) continue
    const targets = getVoteTargets(player.seat)
    const target = targets[randomInt(rng, targets.length)]
    current = castVote(current, player.seat, target)
  }
  return current
}
