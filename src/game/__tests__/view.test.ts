import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  CARD_POOL,
  DECK_SLOTS,
  advanceNight,
  beginNight,
  beginVoting,
  castComputerVotes,
  castVote,
  createGame,
  createSeededRng,
  getPlayerView,
  roleOfCard,
  roleOfSeat,
  type GameState,
  type NightPlayerView,
  type PlayerView,
  type SeatId,
} from '../index.ts'
import {
  castBallots,
  collectKeys,
  expectPhase,
  expectRuleError,
  findGameWithRoles,
  toVoting,
} from './helpers.ts'

/** 固定 0.5 的随机源：用于让多个牌局生成相同的公开发言顺序，便于比较视图是否泄露其他信息。 */
const fixedRng = () => 0.5

const FORBIDDEN_NON_RESULT_KEYS = [
  'cardId',
  'cards',
  'deck',
  'nightSteps',
  'currentStepIndex',
  'ballots',
  'outcome',
  'tally',
  'topSeats',
  'role',
  'votesReceived',
  'seats',
  'winner',
  'reason',
]

function expectNightView(view: PlayerView): NightPlayerView {
  if (view.phase !== 'night') {
    throw new Error(`期望夜晚视图，实际是 ${view.phase}`)
  }
  return view
}

/** 结算前的个人视图不能出现暗牌、牌堆、他人角色、电脑投票或引擎内部字段。 */
function assertNonResultViewSafe(view: PlayerView, truth: GameState): void {
  assert.notEqual(view.phase, 'result')

  const keys = collectKeys(view)
  for (const key of FORBIDDEN_NON_RESULT_KEYS) {
    assert.equal(keys.includes(key), false, `结算前视图不应包含字段「${key}」`)
  }

  const serialized = JSON.stringify(view)
  for (const card of truth.cards) {
    assert.equal(
      serialized.includes(`"${card.id}"`),
      false,
      `结算前视图不应出现身份牌 id「${card.id}」`,
    )
  }
  if (view.yourRole === 'villager') {
    assert.equal(
      serialized.includes('werewolf'),
      false,
      '1 号是村民时，结算前视图不应透露狼人相关身份信息',
    )
  }
}

test('发牌视图：只知道自己角色和公开座位，2、3 号标明为电脑', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const view = getPlayerView(game, 1)
  assert.equal(view.phase, 'roleReveal')
  assert.equal(view.viewer, 1)
  assert.equal(view.yourRole, 'werewolf')
  assert.deepEqual(view.players, [
    { seat: 1, controller: 'human', isSelf: true },
    { seat: 2, controller: 'computer', isSelf: false },
    { seat: 3, controller: 'computer', isSelf: false },
  ])
  assert.deepEqual(Object.keys(view).sort(), ['phase', 'players', 'viewer', 'yourRole'])
  assertNonResultViewSafe(view, game)

  // 视图是通用的按查看者生成的：换成 2 号，只能看到 2 号自己的角色。
  const viewForSeat2 = getPlayerView(game, 2)
  assert.equal(viewForSeat2.viewer, 2)
  assert.equal(viewForSeat2.yourRole, 'villager')
  assert.deepEqual(viewForSeat2.players[1], { seat: 2, controller: 'computer', isSelf: true })
  assert.deepEqual(viewForSeat2.players[0], { seat: 1, controller: 'human', isSelf: false })
})

test('狼人视图：同时看得到所有狼人编号，看不到牌堆和完整角色表', () => {
  const game = findGameWithRoles(['werewolf', 'werewolf', 'villager'])
  const night = beginNight(game, fixedRng)
  const view = expectNightView(getPlayerView(night, 1))

  assert.deepEqual(view.night, {
    step: 1,
    totalSteps: 1,
    perspective: { kind: 'werewolf', otherWerewolves: [2] },
  })
  assertNonResultViewSafe(view, game)

  // 2 号狼人看到的是 1 号，不包含自己。
  const viewForSeat2 = expectNightView(getPlayerView(night, 2))
  assert.deepEqual(viewForSeat2.night.perspective, {
    kind: 'werewolf',
    otherWerewolves: [1],
  })

  // 3 号村民没有任何夜间私密信息。
  const villagerView = expectNightView(getPlayerView(night, 3))
  assert.deepEqual(villagerView.night, {
    step: 1,
    totalSteps: 1,
    perspective: { kind: 'waiting' },
  })
  assertNonResultViewSafe(villagerView, game)
})

test('单狼视图：双狼都在场但自己之外没有其他狼人时，只看到空队友列表', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const night = expectPhase(beginNight(game, fixedRng), 'night')
  const view = expectNightView(getPlayerView(night, 1))

  assert.deepEqual(view.night, {
    step: 1,
    totalSteps: 1,
    perspective: { kind: 'werewolf', otherWerewolves: [] },
  })
  assertNonResultViewSafe(view, game)
})

test('村民视图：夜晚只看到等待，进入白天后也没有额外私密信息', () => {
  const game = findGameWithRoles(['villager', 'werewolf', 'villager'])
  const night = expectPhase(beginNight(game, fixedRng), 'night')
  const nightView = expectNightView(getPlayerView(night, 1))
  assert.deepEqual(nightView.night, {
    step: 1,
    totalSteps: 1,
    perspective: { kind: 'waiting' },
  })
  assertNonResultViewSafe(nightView, game)

  const day = expectPhase(advanceNight(night, fixedRng), 'day')
  const dayView = getPlayerView(day, 1)
  assert.equal(dayView.phase, 'day')
  assertNonResultViewSafe(dayView, game)
})

test('遍历多个种子：1 号在发牌、夜晚、白天的视图都只包含其有权知道的信息', () => {
  const seen = { villager: 0, loneWolf: 0, wolfWithTeammate: 0 }

  for (let seed = 1; seed <= 80; seed += 1) {
    const game = createGame(createSeededRng(seed))
    const roleView = getPlayerView(game, 1)
    assert.equal(roleView.yourRole, roleOfSeat(game, 1))
    assertNonResultViewSafe(roleView, game)

    const nightState = expectPhase(beginNight(game, fixedRng), 'night')
    const nightView = expectNightView(getPlayerView(nightState, 1))
    assert.equal(nightView.night.step, 1)
    assert.equal(nightView.night.totalSteps, 1)
    assertNonResultViewSafe(nightView, game)

    if (roleView.yourRole === 'werewolf') {
      if (nightView.night.perspective.kind !== 'werewolf') {
        throw new Error('1 号是狼人时，狼人步骤应看到狼人视角')
      }
      const otherWerewolves = nightView.night.perspective.otherWerewolves
      const expected: SeatId[] = ([2, 3] as const).filter(
        (seat) => roleOfSeat(game, seat) === 'werewolf',
      )
      assert.deepEqual(otherWerewolves, expected)
      assert.equal(otherWerewolves.includes(1), false)
      if (otherWerewolves.length === 0) {
        seen.loneWolf += 1
      } else {
        seen.wolfWithTeammate += 1
      }
    } else {
      seen.villager += 1
      assert.deepEqual(nightView.night.perspective, { kind: 'waiting' })
    }

    const dayView = getPlayerView(advanceNight(nightState, fixedRng), 1)
    assert.equal(dayView.phase, 'day')
    assertNonResultViewSafe(dayView, game)
  }

  assert.ok(seen.villager > 0)
  assert.ok(seen.loneWolf > 0)
  assert.ok(seen.wolfWithTeammate > 0)
})

test('1 号是村民时，不同的电脑身份与底牌布局产生的结算前视图完全相同', () => {
  const snapshots: string[] = []

  for (let seed = 1; seed <= 120 && snapshots.length < 30; seed += 1) {
    const game = createGame(createSeededRng(seed))
    if (roleOfSeat(game, 1) !== 'villager') continue

    const night = expectPhase(beginNight(game, fixedRng), 'night')
    const day = expectPhase(advanceNight(night, fixedRng), 'day')
    const voting = expectPhase(beginVoting(day), 'voting')
    snapshots.push(
      JSON.stringify([
        getPlayerView(game, 1),
        getPlayerView(night, 1),
        getPlayerView(day, 1),
        getPlayerView(voting, 1),
      ]),
    )
  }

  assert.ok(snapshots.length >= 20, '应该能收集到足够多的“1 号是村民”的牌局')
  for (const snapshot of snapshots) {
    assert.equal(snapshot, snapshots[0])
  }
})

test('1 号是单狼时，不同的底牌位置与牌面不会改变结算前视图', () => {
  const snapshots = new Set<string>()
  let samples = 0

  for (let seed = 1; seed <= 200; seed += 1) {
    const game = createGame(createSeededRng(seed))
    if (roleOfSeat(game, 1) !== 'werewolf') continue
    if (roleOfSeat(game, 2) !== 'villager' || roleOfSeat(game, 3) !== 'villager') continue

    const night = expectPhase(beginNight(game, fixedRng), 'night')
    const day = expectPhase(advanceNight(night, fixedRng), 'day')
    const voting = expectPhase(beginVoting(day), 'voting')
    const nightView = expectNightView(getPlayerView(night, 1))
    assert.deepEqual(nightView.night.perspective, {
      kind: 'werewolf',
      otherWerewolves: [],
    })

    snapshots.add(
      JSON.stringify([
        getPlayerView(game, 1),
        nightView,
        getPlayerView(day, 1),
        getPlayerView(voting, 1),
      ]),
    )
    samples += 1
  }

  assert.ok(samples >= 10, '应该能收集到足够多的“1 号是单狼”的牌局')
  assert.equal(snapshots.size, 1, '单狼在不同底牌布局下看到的结算前视图应该完全一致')
})

test('投票视图：只显示候选人和已投票人数，不暴露电脑的具体选择', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const voting = toVoting(game)

  const initialView = getPlayerView(voting, 1)
  if (initialView.phase !== 'voting') throw new Error('期望投票视图')
  assert.deepEqual(initialView.voting, {
    candidates: [2, 3],
    hasVoted: false,
    yourVote: null,
    votedCount: 0,
    totalVoters: 3,
  })
  assertNonResultViewSafe(initialView, game)

  // 电脑先投完两票、人还没投：只看到已投 2 票，不知道具体投给了谁。
  const afterComputers = expectPhase(
    castComputerVotes(voting, createSeededRng(21)),
    'voting',
  )
  const beforeHuman = getPlayerView(afterComputers, 1)
  if (beforeHuman.phase !== 'voting') throw new Error('期望投票视图')
  assert.deepEqual(beforeHuman.voting, {
    candidates: [2, 3],
    hasVoted: false,
    yourVote: null,
    votedCount: 2,
    totalVoters: 3,
  })
  assertNonResultViewSafe(beforeHuman, afterComputers)

  // 人投完票后立即进入结算，电脑票才公开。
  const resultState = expectPhase(castVote(afterComputers, 1, 3), 'result')
  const resultView = getPlayerView(resultState, 1)
  assert.equal(resultView.phase, 'result')

  // 人先投、电脑后投的路径同理。
  const humanFirst = expectPhase(castVote(voting, 1, 2), 'voting')
  const afterHumanView = getPlayerView(humanFirst, 1)
  if (afterHumanView.phase !== 'voting') throw new Error('期望投票视图')
  assert.deepEqual(afterHumanView.voting, {
    candidates: [2, 3],
    hasVoted: true,
    yourVote: 2,
    votedCount: 1,
    totalVoters: 3,
  })
  assertNonResultViewSafe(afterHumanView, humanFirst)

  const finished = expectPhase(
    castComputerVotes(humanFirst, createSeededRng(123)),
    'result',
  )
  const finishedView = getPlayerView(finished, 1)
  assert.equal(finishedView.phase, 'result')
})

test('结算视图：公开所有票、各人角色、最高票者、胜负与 A/B/C 底牌', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const voting = toVoting(game)
  const afterHuman = castVote(voting, 1, 2)
  const resultState = expectPhase(
    castComputerVotes(afterHuman, createSeededRng(123)),
    'result',
  )
  const view = getPlayerView(resultState, 1)
  if (view.phase !== 'result') throw new Error('期望结算视图')

  const { outcome } = resultState
  assert.equal(view.result.winner, outcome.winner)
  assert.equal(view.result.reason, outcome.reason)
  assert.deepEqual(view.result.ballots, outcome.ballots)
  assert.deepEqual(view.result.topSeats, outcome.topSeats)
  assert.equal(view.result.ballots.length, 3)

  assert.deepEqual(
    view.result.seats,
    ([1, 2, 3] as const).map((seat) => ({
      seat,
      controller: seat === 1 ? 'human' : 'computer',
      role: roleOfSeat(resultState, seat),
      votesReceived: outcome.tally[seat],
    })),
  )

  const expectedDeck = DECK_SLOTS.map((slot) => ({
    slot,
    role: roleOfCard(resultState.cards, resultState.deck[slot]),
  }))
  assert.deepEqual(view.result.deck, expectedDeck)
  assert.equal(view.result.deck.length, 3)

  // 结算公开 6 张牌的全部角色：3 个座位 + 3 个底牌仍然是 2 狼 4 民。
  const revealedRoles = [
    ...view.result.seats.map((revealed) => revealed.role),
    ...view.result.deck.map((card) => card.role),
  ]
  assert.equal(revealedRoles.filter((role) => role === 'werewolf').length, 2)
  assert.equal(revealedRoles.filter((role) => role === 'villager').length, 4)
})

test('结算视图是独立副本，修改它不会改动引擎里的真相', () => {
  const game = findGameWithRoles(['werewolf', 'werewolf', 'villager'])
  const resultState = expectPhase(
    castBallots(toVoting(game), [[1, 3], [2, 1], [3, 1]]),
    'result',
  )
  const before = JSON.stringify(resultState)
  const view = getPlayerView(resultState, 1)
  if (view.phase !== 'result') throw new Error('期望结算视图')

  const mutableBallots = view.result.ballots as Array<{ voter: SeatId; target: SeatId }>
  mutableBallots.push({ voter: 1, target: 2 })
  const mutableTopSeats = view.result.topSeats as SeatId[]
  mutableTopSeats.push(3)
  const mutableSeat = view.result.seats[0] as { role: string }
  mutableSeat.role = 'villager'
  const mutableDeck = view.result.deck as Array<{ slot: string; role: string }>
  mutableDeck[0].role = 'werewolf'

  assert.equal(JSON.stringify(resultState), before)
})

test('查看不存在的座位会抛出规则错误', () => {
  const game = createGame(createSeededRng(5))
  expectRuleError(() => getPlayerView(game, 0), 'INVALID_SEAT')
  expectRuleError(() => getPlayerView(game, 4), 'INVALID_SEAT')
})

test('视图使用的身份牌都来自固定牌池', () => {
  const poolIds = new Set(CARD_POOL.map((card) => card.id))
  const game = createGame(createSeededRng(99))
  for (const player of game.players) {
    assert.ok(poolIds.has(player.cardId))
  }
  for (const slot of DECK_SLOTS) {
    assert.ok(poolIds.has(game.deck[slot]))
  }
})
