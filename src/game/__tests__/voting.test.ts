import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  advanceNight,
  beginNight,
  beginVoting,
  castComputerVotes,
  castVote,
  createGame,
  createSeededRng,
  getVoteTargets,
  type GameState,
} from '../index.ts'
import {
  castBallots,
  expectPhase,
  expectRuleError,
  findGameWithRoles,
  toVoting,
} from './helpers.ts'

test('狼人得最高票：好人胜利', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const voting = toVoting(game)

  const afterTwo = expectPhase(castBallots(voting, [[1, 2], [2, 1]]), 'voting')
  assert.deepEqual(afterTwo.ballots, [
    { voter: 1, target: 2 },
    { voter: 2, target: 1 },
  ])

  const result = expectPhase(castVote(afterTwo, 3, 1), 'result')
  assert.deepEqual(result.outcome.tally, { 1: 2, 2: 1, 3: 0 })
  assert.deepEqual(result.outcome.topSeats, [1])
  assert.equal(result.outcome.winner, 'village')
  assert.equal(result.outcome.reason, 'werewolf-eliminated')
  assert.deepEqual(result.outcome.ballots, [
    { voter: 1, target: 2 },
    { voter: 2, target: 1 },
    { voter: 3, target: 1 },
  ])
})

test('村民得最高票：狼人胜利', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const voting = toVoting(game)

  const result = expectPhase(castBallots(voting, [[1, 2], [2, 3], [3, 2]]), 'result')
  assert.deepEqual(result.outcome.tally, { 1: 0, 2: 2, 3: 1 })
  assert.deepEqual(result.outcome.topSeats, [2])
  assert.equal(result.outcome.winner, 'werewolf')
  assert.equal(result.outcome.reason, 'villager-eliminated')
})

test('最高票平票：即使狼人也在最高票里，仍由狼人胜利', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const voting = toVoting(game)

  const result = expectPhase(castBallots(voting, [[1, 2], [2, 3], [3, 1]]), 'result')
  assert.deepEqual(result.outcome.tally, { 1: 1, 2: 1, 3: 1 })
  assert.deepEqual(result.outcome.topSeats, [1, 2, 3])
  assert.equal(result.outcome.winner, 'werewolf')
  assert.equal(result.outcome.reason, 'tie')
})

test('双狼在场时同样按最高票者的角色判定胜负（狼人可以投队友）', () => {
  const game = findGameWithRoles(['werewolf', 'werewolf', 'villager'])

  // 2 号狼人投给 1 号狼人，3 号村民也投 1 号：1 号狼人最高票，好人胜利。
  const goodWin = expectPhase(
    castBallots(toVoting(game), [[1, 3], [2, 1], [3, 1]]),
    'result',
  )
  assert.deepEqual(goodWin.outcome.tally, { 1: 2, 2: 0, 3: 1 })
  assert.deepEqual(goodWin.outcome.topSeats, [1])
  assert.equal(goodWin.outcome.winner, 'village')
  assert.equal(goodWin.outcome.reason, 'werewolf-eliminated')

  // 两只狼人都投 3 号，3 号村民最高票，狼人胜利。
  const wolfWin = expectPhase(
    castBallots(toVoting(game), [[1, 3], [2, 3], [3, 1]]),
    'result',
  )
  assert.deepEqual(wolfWin.outcome.tally, { 1: 1, 2: 0, 3: 2 })
  assert.deepEqual(wolfWin.outcome.topSeats, [3])
  assert.equal(wolfWin.outcome.winner, 'werewolf')
  assert.equal(wolfWin.outcome.reason, 'villager-eliminated')
})

test('投票只接受合法操作：不能提前投、自投、投不存在的人、重复投或改票', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])

  expectRuleError(() => castVote(game, 1, 2), 'WRONG_PHASE')

  const rng = createSeededRng(1)
  const night = beginNight(game, rng)
  expectRuleError(() => castVote(night, 1, 2), 'WRONG_PHASE')

  const day = advanceNight(night, rng)
  expectRuleError(() => castVote(day, 1, 2), 'WRONG_PHASE')

  const voting = expectPhase(beginVoting(day), 'voting')
  expectRuleError(() => castVote(voting, 1, 1), 'SELF_VOTE')
  expectRuleError(() => castVote(voting, 1, 0), 'INVALID_VOTE_TARGET')
  expectRuleError(() => castVote(voting, 1, 4), 'INVALID_VOTE_TARGET')
  expectRuleError(() => castVote(voting, 0, 1), 'INVALID_SEAT')
  expectRuleError(() => castVote(voting, 4, 1), 'INVALID_SEAT')

  const afterOne = expectPhase(castVote(voting, 1, 2), 'voting')
  expectRuleError(() => castVote(afterOne, 1, 3), 'ALREADY_VOTED')
  expectRuleError(() => castVote(afterOne, 1, 2), 'ALREADY_VOTED')

  // 被拒绝的操作没有污染原状态。
  assert.deepEqual(voting.ballots, [])
  assert.deepEqual(afterOne.ballots, [{ voter: 1, target: 2 }])

  const result = castBallots(afterOne, [[2, 1], [3, 1]])
  expectPhase(result, 'result')
  expectRuleError(() => castVote(result, 1, 2), 'WRONG_PHASE')
  expectRuleError(() => castVote(result, 2, 3), 'WRONG_PHASE')
})

test('合法候选人：每位玩家只能投给除自己以外的在场玩家', () => {
  assert.deepEqual(getVoteTargets(1), [2, 3])
  assert.deepEqual(getVoteTargets(2), [1, 3])
  assert.deepEqual(getVoteTargets(3), [1, 2])
})

test('电脑玩家只在合法候选人中随机投票，并且走同一套投票规则', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const voting = toVoting(game)
  const afterHuman = expectPhase(castVote(voting, 1, 2), 'voting')

  for (let seed = 1; seed <= 40; seed += 1) {
    const result = expectPhase(
      castComputerVotes(afterHuman, createSeededRng(seed)),
      'result',
    )
    const { ballots } = result.outcome
    assert.equal(ballots.length, 3)
    assert.deepEqual(
      ballots.filter((ballot) => ballot.voter === 1),
      [{ voter: 1, target: 2 }],
      '电脑投票不能改动玩家已经提交的票',
    )

    for (const ballot of ballots) {
      assert.notEqual(ballot.voter, ballot.target)
      assert.ok([1, 2, 3].includes(ballot.voter))
      assert.ok([1, 2, 3].includes(ballot.target))
    }
    assert.deepEqual(
      ballots.filter((ballot) => ballot.voter !== 1).map((ballot) => ballot.voter),
      [2, 3],
    )

    // 同一个种子下，电脑的随机投票可复现。
    const again = expectPhase(
      castComputerVotes(afterHuman, createSeededRng(seed)),
      'result',
    )
    assert.deepEqual(again.outcome.ballots, ballots)
  }
})

test('电脑可以先投票；人还没投时保持投票阶段，人投完才结算', () => {
  const game = findGameWithRoles(['villager', 'werewolf', 'villager'])
  const voting = toVoting(game)

  const afterComputers = expectPhase(
    castComputerVotes(voting, createSeededRng(7)),
    'voting',
  )
  assert.equal(afterComputers.ballots.length, 2)
  assert.ok(afterComputers.ballots.every((ballot) => ballot.voter !== 1))

  // 重复调用不会让电脑投第二票。
  const again = expectPhase(
    castComputerVotes(afterComputers, createSeededRng(8)),
    'voting',
  )
  assert.deepEqual(again.ballots, afterComputers.ballots)

  const result = expectPhase(castVote(afterComputers, 1, 2), 'result')
  assert.equal(result.outcome.ballots.length, 3)
  assert.equal(new Set(result.outcome.ballots.map((ballot) => ballot.voter)).size, 3)
})

test('电脑投票只在投票阶段可用', () => {
  const rng = createSeededRng(3)
  const game = createGame(rng)
  expectRuleError(() => castComputerVotes(game, createSeededRng(1)), 'WRONG_PHASE')

  const night = beginNight(game, rng)
  expectRuleError(() => castComputerVotes(night, createSeededRng(1)), 'WRONG_PHASE')

  const day = advanceNight(night, rng)
  expectRuleError(() => castComputerVotes(day, createSeededRng(1)), 'WRONG_PHASE')

  const voting = beginVoting(day)
  const result = castBallots(voting, [[1, 2], [2, 3], [3, 1]])
  expectPhase(result, 'result')
  expectRuleError(() => castComputerVotes(result, createSeededRng(1)), 'WRONG_PHASE')
})

test('阶段保护：开始投票和推进夜晚都不能跨阶段调用', () => {
  const rng = createSeededRng(11)
  const game = createGame(rng)
  const night = expectPhase(beginNight(game, rng), 'night')
  const day = expectPhase(advanceNight(night, rng), 'day')
  const voting = expectPhase(beginVoting(day), 'voting')

  expectRuleError(() => beginNight(voting, rng), 'WRONG_PHASE')
  expectRuleError(() => advanceNight(day, rng), 'WRONG_PHASE')
  expectRuleError(() => beginVoting(night), 'WRONG_PHASE')

  const result: GameState = castBallots(voting, [[1, 2], [2, 1], [3, 1]])
  expectRuleError(() => beginNight(result, rng), 'WRONG_PHASE')
  expectRuleError(() => advanceNight(result, rng), 'WRONG_PHASE')
  expectRuleError(() => beginVoting(result), 'WRONG_PHASE')
})
