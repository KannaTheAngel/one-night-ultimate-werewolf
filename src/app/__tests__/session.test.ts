import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  GameRuleError,
  beginNight,
  createGame,
  createSeededRng,
  roleOfSeat,
  type NightState,
  type RoleId,
  type RoleRevealState,
} from '../../game/index.ts'
import {
  catchUpNight,
  createGameSession,
  durationForNightStep,
  startNightSchedule,
  type SessionSnapshot,
} from '../index.ts'
import { createFakeClock } from './fakeClock.ts'

function findSeedFor(predicate: (game: RoleRevealState) => boolean, label: string): number {
  for (let seed = 1; seed <= 5000; seed += 1) {
    const game = createGame(createSeededRng(seed))
    if (predicate(game)) return seed
  }
  throw new Error(`找不到满足条件的种子：${label}`)
}

const wolfWithTeammateSeed = findSeedFor(
  (game) => roleOfSeat(game, 1) === 'werewolf' && roleOfSeat(game, 2) === 'werewolf',
  '1、2 号都是狼人',
)
const loneWolfSeed = findSeedFor(
  (game) =>
    roleOfSeat(game, 1) === 'werewolf' &&
    roleOfSeat(game, 2) === 'villager' &&
    roleOfSeat(game, 3) === 'villager',
  '1 号独狼',
)
const villagerSeed = findSeedFor((game) => roleOfSeat(game, 1) === 'villager', '1 号是村民')

test('开始新局后查看身份，进入夜晚后由倒计时自动推进到天亮', () => {
  const clock = createFakeClock(1000)
  const session = createGameSession({ rng: createSeededRng(wolfWithTeammateSeed), clock })
  const snapshots: SessionSnapshot[] = []
  session.subscribe(() => snapshots.push(session.getScreen()))

  assert.deepEqual(session.getScreen(), { view: null, night: null })
  assert.equal(clock.pendingCount(), 0)

  session.startNewGame()
  const reveal = session.getScreen()
  assert.equal(reveal.view?.phase, 'roleReveal')
  assert.equal(reveal.view?.yourRole, 'werewolf')
  assert.equal(reveal.night, null)
  assert.equal(clock.pendingCount(), 0)

  session.beginNight()
  const night = session.getScreen()
  if (night.view?.phase !== 'night') throw new Error('期望夜晚视图')
  assert.deepEqual(night.view.night, {
    step: 1,
    totalSteps: 1,
    perspective: { kind: 'werewolf', otherWerewolves: [2] },
  })
  assert.deepEqual(night.night, { remainingMs: 8000, durationMs: 8000 })
  assert.equal(clock.pendingCount(), 1)
  assert.equal(snapshots.length, 2)

  clock.advance(7999)
  const beforeDeadline = session.getScreen()
  assert.equal(beforeDeadline.view?.phase, 'night')
  assert.deepEqual(beforeDeadline.night, { remainingMs: 1, durationMs: 8000 })
  assert.equal(snapshots.length, 2, '未到截止时间不会触发阶段变化')

  clock.advance(1)
  const day = session.getScreen()
  assert.equal(day.view?.phase, 'day')
  assert.equal(day.night, null)
  assert.equal(clock.pendingCount(), 0)
  assert.equal(snapshots.length, 3)

  session.dispose()
})

test('村民在夜晚只看到等待视角，同样由倒计时自动天亮', () => {
  const clock = createFakeClock(0)
  const session = createGameSession({ rng: createSeededRng(villagerSeed), clock })
  session.startNewGame()
  session.beginNight()

  const night = session.getScreen()
  if (night.view?.phase !== 'night') throw new Error('期望夜晚视图')
  assert.equal(night.view.yourRole, 'villager')
  assert.deepEqual(night.view.night.perspective, { kind: 'waiting' })
  assert.deepEqual(night.night, { remainingMs: 8000, durationMs: 8000 })

  clock.advance(7999)
  assert.equal(session.getScreen().view?.phase, 'night')
  clock.advance(1)
  assert.equal(session.getScreen().view?.phase, 'day')
  session.dispose()
})

test('单狼夜晚同样自动推进，倒计时不依赖玩家点击', () => {
  const clock = createFakeClock(0)
  const session = createGameSession({ rng: createSeededRng(loneWolfSeed), clock })
  session.startNewGame()
  session.beginNight()
  const night = session.getScreen()
  if (night.view?.phase !== 'night') throw new Error('期望夜晚视图')
  assert.deepEqual(night.view.night.perspective, { kind: 'werewolf', otherWerewolves: [] })
  assert.deepEqual(night.night, { remainingMs: 8000, durationMs: 8000 })
  clock.advance(8000)
  assert.equal(session.getScreen().view?.phase, 'day')
  session.dispose()
})

test('多个夜间步骤按顺序各自倒计时，全部结束才进入白天', () => {
  const base = createGame(createSeededRng(1))
  const firstNight = beginNight(base)
  if (firstNight.phase !== 'night') throw new Error('期望夜晚状态')
  const multiStepNight: NightState = {
    ...firstNight,
    nightSteps: [
      { role: 'werewolf', order: 10 },
      { role: 'werewolf', order: 20 },
    ],
    currentStepIndex: 0,
  }
  const durations = { werewolf: 5000 }
  const durationOf = (role: RoleId): number => durationForNightStep(role, durations)

  let schedule = startNightSchedule(multiStepNight, 1000, durationOf)
  assert.equal(schedule.stepEndsAt, 6000)

  schedule = catchUpNight(schedule, 5999, durationOf)
  assert.equal(schedule.state.phase, 'night')
  assert.equal(schedule.stepEndsAt, 6000)

  schedule = catchUpNight(schedule, 6000, durationOf)
  if (schedule.state.phase !== 'night') throw new Error('期望仍在夜晚')
  assert.equal(schedule.state.currentStepIndex, 1)
  assert.equal(schedule.stepEndsAt, 11000)

  schedule = catchUpNight(schedule, 10999, durationOf)
  assert.equal(schedule.state.phase, 'night')
  assert.equal(schedule.stepEndsAt, 11000)

  schedule = catchUpNight(schedule, 11000, durationOf)
  assert.equal(schedule.state.phase, 'day')
  assert.equal(schedule.stepEndsAt, null)

  schedule = catchUpNight(schedule, 100000, durationOf)
  assert.equal(schedule.state.phase, 'day')
  assert.equal(schedule.stepEndsAt, null)

  // 页面被切后台很久后再回来：直接跳过已经结束的所有步骤。
  const late = catchUpNight(startNightSchedule(multiStepNight, 1000, durationOf), 100000, durationOf)
  assert.equal(late.state.phase, 'day')
  assert.equal(late.stepEndsAt, null)
})

test('夜间时长可以按会话配置，倒计时与自动推进都使用配置值', () => {
  const clock = createFakeClock(500)
  const session = createGameSession({
    rng: createSeededRng(wolfWithTeammateSeed),
    clock,
    nightDurations: { werewolf: 3000 },
  })
  session.startNewGame()
  session.beginNight()
  assert.deepEqual(session.getScreen().night, { remainingMs: 3000, durationMs: 3000 })

  clock.advance(2999)
  assert.equal(session.getScreen().view?.phase, 'night')
  clock.advance(1)
  const day = session.getScreen()
  assert.equal(day.view?.phase, 'day')
  assert.equal(day.night, null)
  assert.equal(clock.pendingCount(), 0)
  session.dispose()
})

test('重新开始与释放会话都会清掉旧计时器，旧倒计时不会推进新牌局', () => {
  const clock = createFakeClock(0)
  const session = createGameSession({ rng: createSeededRng(wolfWithTeammateSeed), clock })
  let listenerCalls = 0
  session.subscribe(() => {
    listenerCalls += 1
  })

  session.startNewGame()
  session.beginNight()
  assert.equal(clock.pendingCount(), 1)

  session.startNewGame()
  assert.equal(clock.pendingCount(), 0)
  const afterRestart = session.getScreen()
  assert.equal(afterRestart.view?.phase, 'roleReveal')
  assert.equal(afterRestart.night, null)
  clock.advance(60000)
  assert.equal(session.getScreen().view?.phase, 'roleReveal')
  assert.equal(session.getScreen().night, null)
  assert.equal(clock.pendingCount(), 0)

  session.beginNight()
  assert.equal(clock.pendingCount(), 1)
  const callsBeforeDispose = listenerCalls
  session.dispose()
  assert.equal(clock.pendingCount(), 0)
  clock.advance(60000)
  assert.equal(listenerCalls, callsBeforeDispose)
  assert.deepEqual(session.getScreen(), { view: null, night: null })
})

test('页面切后台后恢复：按流逝时间补齐夜晚进度并清除计时器', () => {
  const clock = createFakeClock(0)
  const session = createGameSession({ rng: createSeededRng(wolfWithTeammateSeed), clock })
  const phases: string[] = []
  session.subscribe(() => {
    const view = session.getScreen().view
    phases.push(view ? view.phase : 'idle')
  })

  session.startNewGame()
  session.beginNight()
  clock.jump(20000)

  const beforeSync = session.getScreen()
  assert.equal(beforeSync.view?.phase, 'night')
  assert.deepEqual(beforeSync.night, { remainingMs: 0, durationMs: 8000 })

  session.syncNightClock()
  const afterSync = session.getScreen()
  assert.equal(afterSync.view?.phase, 'day')
  assert.equal(afterSync.night, null)
  assert.equal(clock.pendingCount(), 0)
  assert.deepEqual(phases, ['roleReveal', 'night', 'day'])
  session.dispose()
})

test('夜晚只能从查看身份进入：未开局或阶段不符时抛出规则错误', () => {
  const session = createGameSession({ rng: createSeededRng(1), clock: createFakeClock(0) })
  assert.throws(
    () => session.beginNight(),
    (error: unknown) => error instanceof GameRuleError && error.code === 'WRONG_PHASE',
  )

  session.startNewGame()
  session.beginNight()
  assert.throws(
    () => session.beginNight(),
    (error: unknown) => error instanceof GameRuleError && error.code === 'WRONG_PHASE',
  )

  session.dispose()
  assert.throws(() => session.startNewGame(), /已释放/)
})

test('会话快照只包含个人视图与倒计时，不携带牌 ID、底牌或他人角色', () => {
  const clock = createFakeClock(0)
  const session = createGameSession({ rng: createSeededRng(villagerSeed), clock })
  session.startNewGame()

  const reveal = session.getScreen()
  assert.deepEqual(Object.keys(reveal).sort(), ['night', 'view'])
  assert.equal(JSON.stringify(reveal).includes('card-'), false)

  session.beginNight()
  const night = session.getScreen()
  assert.deepEqual(Object.keys(night.night ?? {}).sort(), ['durationMs', 'remainingMs'])
  const nightText = JSON.stringify(night)
  for (let index = 1; index <= 6; index += 1) {
    assert.equal(nightText.includes(`card-${index}`), false)
  }
  assert.equal(nightText.includes('werewolf'), false)
  assert.equal(nightText.includes('"deck"'), false)

  clock.advance(8000)
  const day = session.getScreen()
  const dayText = JSON.stringify(day)
  assert.equal(dayText.includes('card-'), false)
  assert.equal(dayText.includes('werewolf'), false)
  session.dispose()
})
