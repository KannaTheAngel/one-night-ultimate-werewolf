import { strict as assert } from 'node:assert'
import {
  GameRuleError,
  advanceNight,
  beginNight,
  beginVoting,
  castVote,
  createGame,
  createSeededRng,
  roleOfSeat,
  type GamePhase,
  type GameRuleErrorCode,
  type GameState,
  type Rng,
  type RoleId,
  type RoleRevealState,
  type VotingState,
} from '../index.ts'

export function expectRuleError(action: () => unknown, code: GameRuleErrorCode): void {
  let thrown: unknown
  let didThrow = false
  try {
    action()
  } catch (error) {
    thrown = error
    didThrow = true
  }
  if (!didThrow) {
    assert.fail(`期望抛出规则错误 ${code}，但操作没有抛出异常`)
  }
  assert.ok(thrown instanceof GameRuleError, `期望 GameRuleError，实际抛出：${String(thrown)}`)
  assert.equal(thrown.code, code)
}

export function expectPhase<K extends GamePhase>(
  state: GameState,
  phase: K,
): Extract<GameState, { phase: K }> {
  if (state.phase !== phase) {
    throw new Error(`期望状态阶段为 ${phase}，实际是 ${state.phase}`)
  }
  return state as Extract<GameState, { phase: K }>
}

export function rolesOfPlayers(
  state: Pick<GameState, 'cards' | 'players'>,
): [RoleId, RoleId, RoleId] {
  return [roleOfSeat(state, 1), roleOfSeat(state, 2), roleOfSeat(state, 3)]
}

export function findGame(
  predicate: (state: RoleRevealState) => boolean,
  description: string,
  maxSeed = 2000,
): RoleRevealState {
  for (let seed = 1; seed <= maxSeed; seed += 1) {
    const state = createGame(createSeededRng(seed))
    if (predicate(state)) {
      return state
    }
  }
  throw new Error(`在前 ${maxSeed} 个种子中找不到符合条件的牌局：${description}`)
}

export function findGameWithRoles(
  expected: readonly [RoleId, RoleId, RoleId],
): RoleRevealState {
  return findGame((state) => {
    const actual = rolesOfPlayers(state)
    return actual.every((role, index) => role === expected[index])
  }, expected.join(','))
}

export function toVoting(
  state: RoleRevealState,
  rng: Rng = createSeededRng(1),
): VotingState {
  const night = expectPhase(beginNight(state, rng), 'night')
  const day = expectPhase(advanceNight(night, rng), 'day')
  return expectPhase(beginVoting(day), 'voting')
}

export function castBallots(
  state: GameState,
  ballots: readonly (readonly [number, number])[],
): GameState {
  return ballots.reduce<GameState>(
    (current, [voter, target]) => castVote(current, voter, target),
    state,
  )
}

/** 收集对象（包括嵌套数组与对象）里出现过的所有字段名。 */
export function collectKeys(value: unknown): string[] {
  const keys = new Set<string>()
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item)
      }
      return
    }
    if (node !== null && typeof node === 'object') {
      for (const [key, child] of Object.entries(node)) {
        keys.add(key)
        visit(child)
      }
    }
  }
  visit(value)
  return [...keys]
}
