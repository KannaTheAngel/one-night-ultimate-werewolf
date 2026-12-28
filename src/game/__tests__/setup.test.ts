import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  CARD_POOL,
  CARD_POOL_RECIPE,
  DECK_SLOTS,
  ROLE_DEFINITIONS,
  SEAT_IDS,
  createGame,
  createSeededRng,
  dealOnce,
  dealWithAtLeastOneWerewolf,
  hasWerewolfAmongPlayers,
  roleOfCard,
  roleOfSeat,
  shuffle,
  type Deal,
} from '../index.ts'

test('角色牌池：6 张牌，2 狼人 + 4 村民，每张牌 id 唯一', () => {
  assert.equal(CARD_POOL_RECIPE.length, 6)
  assert.equal(CARD_POOL.length, 6)
  assert.equal(CARD_POOL.filter((card) => card.role === 'werewolf').length, 2)
  assert.equal(CARD_POOL.filter((card) => card.role === 'villager').length, 4)
  assert.equal(new Set(CARD_POOL.map((card) => card.id)).size, 6)
  assert.deepEqual(DECK_SLOTS, ['A', 'B', 'C'])
  assert.equal(CARD_POOL.every((card) => roleOfCard(CARD_POOL, card.id) === card.role), true)
})

test('角色定义：狼人有夜间顺序，村民没有夜间行动', () => {
  assert.equal(typeof ROLE_DEFINITIONS.werewolf.nightOrder, 'number')
  assert.equal(ROLE_DEFINITIONS.werewolf.team, 'werewolf')
  assert.equal(ROLE_DEFINITIONS.villager.nightOrder, null)
  assert.equal(ROLE_DEFINITIONS.villager.team, 'village')
})

test('洗牌返回新数组，不改动原牌池，且牌一张不多一张不少', () => {
  const before = CARD_POOL.map((card) => card.id)
  const shuffled = shuffle(CARD_POOL, createSeededRng(42))
  assert.notEqual(shuffled, CARD_POOL)
  assert.deepEqual(CARD_POOL.map((card) => card.id), before)
  assert.equal(shuffled.length, CARD_POOL.length)
  assert.deepEqual(
    shuffled.map((card) => card.id).sort(),
    CARD_POOL.map((card) => card.id).sort(),
  )
})

test('发牌：3 名玩家 + A/B/C 牌堆恰好用完 6 张不同的牌', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const state = createGame(createSeededRng(seed))

    assert.equal(state.phase, 'roleReveal')
    assert.deepEqual(state.players.map((player) => player.seat), [1, 2, 3])
    assert.deepEqual(
      state.players.map((player) => player.controller),
      ['human', 'computer', 'computer'],
    )

    const dealtCardIds = [
      ...state.players.map((player) => player.cardId),
      state.deck.A,
      state.deck.B,
      state.deck.C,
    ]
    assert.equal(dealtCardIds.length, 6)
    assert.equal(new Set(dealtCardIds).size, 6, '同一张牌不能被重复发放')
    assert.deepEqual(
      [...dealtCardIds].sort(),
      CARD_POOL.map((card) => card.id).sort(),
      '全部 6 张牌都必须恰好出现一次',
    )

    const dealtRoles = dealtCardIds.map((cardId) => roleOfCard(CARD_POOL, cardId))
    assert.equal(dealtRoles.filter((role) => role === 'werewolf').length, 2)
    assert.equal(dealtRoles.filter((role) => role === 'villager').length, 4)

    const wolvesAmongPlayers = SEAT_IDS.filter(
      (seat) => roleOfSeat(state, seat) === 'werewolf',
    ).length
    assert.ok(wolvesAmongPlayers >= 1, `种子 ${seed} 发牌后场上应至少有一名狼人`)
  }
})

test('两只狼人都在牌堆时整副重洗，保证至少一名狼人在场', () => {
  let zeroWolfSample: { seed: number; deal: Deal } | null = null
  for (let seed = 1; seed <= 5000; seed += 1) {
    const deal = dealOnce(createSeededRng(seed))
    if (!hasWerewolfAmongPlayers(deal)) {
      zeroWolfSample = { seed, deal }
      break
    }
  }
  if (zeroWolfSample === null) {
    throw new Error('前 5000 个种子里应该能找到原始发牌为 0 狼在玩家席位的情况')
  }

  const deckRoles = DECK_SLOTS.map((slot) =>
    roleOfCard(CARD_POOL, zeroWolfSample.deal.deck[slot]),
  )
  assert.equal(
    deckRoles.filter((role) => role === 'werewolf').length,
    2,
    '原始发牌中两只狼人都应在牌堆 A/B/C',
  )

  // 用同一个种子重来：第一次发牌会被拒绝，后续随机数必须继续用于重洗。
  const baseRng = createSeededRng(zeroWolfSample.seed)
  let rngCalls = 0
  const countingRng = (): number => {
    rngCalls += 1
    return baseRng()
  }
  const redealt = dealWithAtLeastOneWerewolf(countingRng)
  assert.ok(hasWerewolfAmongPlayers(redealt))
  assert.ok(rngCalls > 5, `0 狼发牌应立即整副重洗，实际只调用了 ${rngCalls} 次随机数`)
  assert.notDeepEqual(
    redealt.players.map((player) => player.cardId),
    zeroWolfSample.deal.players.map((player) => player.cardId),
  )

  // createGame 使用同一过滤逻辑，不会把 0 狼局交给上层。
  const state = createGame(createSeededRng(zeroWolfSample.seed))
  assert.deepEqual(state.players, redealt.players)
  assert.deepEqual(state.deck, redealt.deck)
})

test('合法牌局里单狼在场与双狼在场都会出现，但不会出现 0 狼', () => {
  const counts: Record<number, number> = { 0: 0, 1: 0, 2: 0 }
  for (let seed = 1; seed <= 100; seed += 1) {
    const state = createGame(createSeededRng(seed))
    const wolvesAmongPlayers = SEAT_IDS.filter(
      (seat) => roleOfSeat(state, seat) === 'werewolf',
    ).length
    counts[wolvesAmongPlayers] += 1
  }
  assert.equal(counts[0], 0)
  assert.ok(counts[1] > 0)
  assert.ok(counts[2] > 0)
})

test('相同种子产生完全相同的牌局，不同种子可以产生不同牌局', () => {
  const first = createGame(createSeededRng(2024))
  const second = createGame(createSeededRng(2024))
  assert.deepEqual(first, second)

  const firstKey = JSON.stringify(first)
  let foundDifferent = false
  for (let seed = 1; seed <= 20; seed += 1) {
    if (JSON.stringify(createGame(createSeededRng(seed))) !== firstKey) {
      foundDifferent = true
      break
    }
  }
  assert.ok(foundDifferent)
})
