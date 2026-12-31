import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  ROLE_DEFINITIONS,
  advanceNight,
  beginNight,
  beginVoting,
  buildNightSteps,
  createGame,
  createSeededRng,
  type NightStep,
} from '../index.ts'
import { expectPhase, expectRuleError, findGameWithRoles, toVoting } from './helpers.ts'

test('狼人角色声明自己的夜间顺序，夜间步骤来自角色定义', () => {
  const order = ROLE_DEFINITIONS.werewolf.nightOrder
  if (order === null) {
    throw new Error('首版狼人应该有夜间行动顺序')
  }
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const night = expectPhase(beginNight(game, createSeededRng(1)), 'night')
  assert.deepEqual(night.nightSteps, [{ role: 'werewolf', order }])
})

test('夜晚只生成一个狼人步骤：双狼不重复步骤，单狼在任何座位都触发同一个步骤', () => {
  const order = ROLE_DEFINITIONS.werewolf.nightOrder
  if (order === null) {
    throw new Error('首版狼人应该有夜间行动顺序')
  }
  const expectedSteps: NightStep[] = [{ role: 'werewolf', order }]

  const twoWolves = findGameWithRoles(['werewolf', 'werewolf', 'villager'])
  const wolfAtSeat1 = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const wolfAtSeat2 = findGameWithRoles(['villager', 'werewolf', 'villager'])
  const wolfAtSeat3 = findGameWithRoles(['villager', 'villager', 'werewolf'])

  for (const game of [twoWolves, wolfAtSeat1, wolfAtSeat2, wolfAtSeat3]) {
    const night = expectPhase(beginNight(game, createSeededRng(1)), 'night')
    assert.deepEqual(night.nightSteps, expectedSteps)
    assert.equal(night.currentStepIndex, 0)
  }

  // 纯函数入口同样只依据“角色是否在场”和角色定义的顺序，与座位无关。
  assert.deepEqual(buildNightSteps(twoWolves), expectedSteps)
  assert.deepEqual(buildNightSteps(wolfAtSeat3), expectedSteps)
})

test('推进夜晚：当前步骤结束即天亮，夜晚字段不会带到白天', () => {
  const game = findGameWithRoles(['werewolf', 'werewolf', 'villager'])
  const rng = createSeededRng(1)
  const night = expectPhase(beginNight(game, rng), 'night')
  assert.equal(night.currentStepIndex, 0)
  assert.equal(night.nightSteps.length, 1)

  const day = expectPhase(advanceNight(night, rng), 'day')
  assert.equal(day.phase, 'day')
  assert.equal('nightSteps' in day, false)
  assert.equal('currentStepIndex' in day, false)
})

test('夜晚阶段限制：查看身份时不能直接推进夜晚，进入夜晚后不能重复开始夜晚或直接投票', () => {
  const rng = createSeededRng(7)
  const game = createGame(rng)
  expectRuleError(() => advanceNight(game, rng), 'WRONG_PHASE')
  expectRuleError(() => beginVoting(game), 'WRONG_PHASE')

  const night = expectPhase(beginNight(game, rng), 'night')
  expectRuleError(() => beginNight(night, rng), 'WRONG_PHASE')
  expectRuleError(() => beginVoting(night), 'WRONG_PHASE')

  const nightAfterRestart = expectPhase(beginNight(game, rng), 'night')
  assert.deepEqual(nightAfterRestart, night)

  const day = expectPhase(advanceNight(night, rng), 'day')
  expectRuleError(() => beginNight(day, rng), 'WRONG_PHASE')
  expectRuleError(() => advanceNight(day, rng), 'WRONG_PHASE')

  const voting = toVoting(game)
  expectRuleError(() => beginNight(voting, rng), 'WRONG_PHASE')
  expectRuleError(() => beginVoting(voting), 'WRONG_PHASE')
})
