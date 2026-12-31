import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  DECK_SLOTS,
  ROLE_DEFINITIONS,
  SEAT_IDS,
  advanceNight,
  beginNight,
  beginVoting,
  castComputerVotes,
  castVote,
  createGame,
  createSeededRng,
  getPlayerView,
  getVoteTargets,
  randomInt,
  roleOfCard,
  roleOfSeat,
  type GameState,
  type SeatId,
} from '../index.ts'
import { expectPhase } from './helpers.ts'

test('自动连玩多局：阶段顺序、计票、胜负与公开底牌始终自洽，再来一局会重新洗牌', () => {
  const rng = createSeededRng(2026)
  const seenReasons = new Set<string>()
  const seenWinners = new Set<string>()
  let previousDealKey: string | null = null
  let replaysDiffered = false

  for (let gameIndex = 0; gameIndex < 80; gameIndex += 1) {
    const game = createGame(rng)
    const dealKey = JSON.stringify({ players: game.players, deck: game.deck })
    if (previousDealKey !== null && dealKey !== previousDealKey) {
      replaysDiffered = true
    }
    previousDealKey = dealKey

    // 每局都重新完整使用 6 张牌，且至少一狼在场。
    const dealtCardIds = [
      ...game.players.map((player) => player.cardId),
      game.deck.A,
      game.deck.B,
      game.deck.C,
    ]
    assert.equal(new Set(dealtCardIds).size, 6)
    const wolvesAmongPlayers = SEAT_IDS.filter(
      (seat) => roleOfSeat(game, seat) === 'werewolf',
    ).length
    assert.ok(wolvesAmongPlayers >= 1)

    const night = expectPhase(beginNight(game, rng), 'night')
    assert.equal(night.nightSteps.length, 1)
    assert.equal(night.nightSteps[0].role, 'werewolf')

    const day = expectPhase(advanceNight(night, rng), 'day')
    const voting = expectPhase(beginVoting(day), 'voting')

    // 玩家 1 随机选一个合法候选人；电脑也各自随机投票。
    const humanTargets = getVoteTargets(1)
    const humanTarget = humanTargets[randomInt(rng, humanTargets.length)]
    const afterHuman = castVote(voting, 1, humanTarget)
    const finished: GameState = castComputerVotes(afterHuman, rng)
    const result = expectPhase(finished, 'result')
    const { outcome } = result

    // 三票齐全、没有自投、没有改票。
    assert.equal(outcome.ballots.length, 3)
    assert.deepEqual(
      outcome.ballots.map((ballot) => ballot.voter),
      [1, 2, 3],
    )
    for (const ballot of outcome.ballots) {
      assert.notEqual(ballot.voter, ballot.target)
    }
    assert.deepEqual(outcome.ballots[0], { voter: 1, target: humanTarget })

    // 票数与最高票者按公开规则重算，结果与票数一致。
    const expectedTally: Record<SeatId, number> = { 1: 0, 2: 0, 3: 0 }
    for (const ballot of outcome.ballots) {
      expectedTally[ballot.target] += 1
    }
    assert.deepEqual(outcome.tally, expectedTally)
    const maxVotes = Math.max(...SEAT_IDS.map((seat) => expectedTally[seat]))
    const expectedTopSeats = SEAT_IDS.filter((seat) => expectedTally[seat] === maxVotes)
    assert.deepEqual(outcome.topSeats, expectedTopSeats)

    if (expectedTopSeats.length > 1) {
      assert.equal(outcome.winner, 'werewolf')
      assert.equal(outcome.reason, 'tie')
    } else {
      const topRole = roleOfSeat(result, expectedTopSeats[0])
      if (ROLE_DEFINITIONS[topRole].team === 'werewolf') {
        assert.equal(outcome.winner, 'village')
        assert.equal(outcome.reason, 'werewolf-eliminated')
      } else {
        assert.equal(outcome.winner, 'werewolf')
        assert.equal(outcome.reason, 'villager-eliminated')
      }
    }
    seenReasons.add(outcome.reason)
    seenWinners.add(outcome.winner)

    // 结算视图与引擎真相一致：各人角色、底牌全部公开。
    const view = getPlayerView(result, 1)
    if (view.phase !== 'result') throw new Error('期望结算视图')
    for (const seatView of view.result.seats) {
      assert.equal(seatView.role, roleOfSeat(result, seatView.seat))
      assert.equal(seatView.votesReceived, outcome.tally[seatView.seat])
    }
    assert.deepEqual(
      view.result.deck,
      DECK_SLOTS.map((slot) => ({
        slot,
        role: roleOfCard(result.cards, result.deck[slot]),
      })),
    )
    assert.equal(
      [...view.result.seats.map((seatView) => seatView.role), ...view.result.deck.map((card) => card.role)]
        .filter((role) => role === 'werewolf').length,
      2,
    )
  }

  assert.equal(seenReasons.has('werewolf-eliminated'), true)
  assert.equal(seenReasons.has('villager-eliminated'), true)
  assert.equal(seenReasons.has('tie'), true)
  assert.equal(seenWinners.has('village'), true)
  assert.equal(seenWinners.has('werewolf'), true)
  assert.equal(replaysDiffered, true, '连续再来一局应产生不同的洗牌结果')
})
