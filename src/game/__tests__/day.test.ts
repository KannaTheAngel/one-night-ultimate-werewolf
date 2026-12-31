import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  SEAT_IDS,
  advanceNight,
  beginNight,
  buildDaySpeech,
  createGame,
  createSeededRng,
  getPlayerView,
  type DaySpeech,
  type Rng,
  type SeatId,
} from '../index.ts'
import { expectPhase, findGameWithRoles } from './helpers.ts'

function sequenceRng(values: readonly number[]): Rng {
  let index = 0
  return () => {
    const value = values[index % values.length]
    index += 1
    return value
  }
}

test('白天发言顺序：按随机起点与方向生成完整座位顺序', () => {
  assert.deepEqual(buildDaySpeech(sequenceRng([0, 0])), {
    startSeat: 1,
    direction: 'clockwise',
    order: [1, 2, 3],
  } satisfies DaySpeech)
  assert.deepEqual(buildDaySpeech(sequenceRng([0.4, 0.2])), {
    startSeat: 2,
    direction: 'clockwise',
    order: [2, 3, 1],
  } satisfies DaySpeech)
  assert.deepEqual(buildDaySpeech(sequenceRng([0.4, 0.9])), {
    startSeat: 2,
    direction: 'counterclockwise',
    order: [2, 1, 3],
  } satisfies DaySpeech)
  assert.deepEqual(buildDaySpeech(sequenceRng([0.7, 0.9])), {
    startSeat: 3,
    direction: 'counterclockwise',
    order: [3, 2, 1],
  } satisfies DaySpeech)
  assert.deepEqual(buildDaySpeech(sequenceRng([0.99, 0.2])), {
    startSeat: 3,
    direction: 'clockwise',
    order: [3, 1, 2],
  } satisfies DaySpeech)
})

test('进入白天时随机生成发言顺序，并作为公开信息进入个人视图副本', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const night = expectPhase(beginNight(game, createSeededRng(1)), 'night')
  const day = expectPhase(advanceNight(night, sequenceRng([0.4, 0.9])), 'day')
  assert.deepEqual(day.speech, {
    startSeat: 2,
    direction: 'counterclockwise',
    order: [2, 1, 3],
  })

  const view = getPlayerView(day, 1)
  if (view.phase !== 'day') throw new Error('期望白天视图')
  assert.deepEqual(view.speech, day.speech)

  // 视图是独立副本：修改视图不会污染引擎状态。
  const mutableOrder = view.speech.order as SeatId[]
  mutableOrder.push(1)
  assert.deepEqual(day.speech.order, [2, 1, 3])
})

test('不同牌局随机得到不同起点和方向，顺序始终是 3 个座位的合法排列', () => {
  const startSeats = new Set<SeatId>()
  const directions = new Set<DaySpeech['direction']>()

  for (let seed = 1; seed <= 120; seed += 1) {
    const rng = createSeededRng(seed)
    const game = createGame(rng)
    const night = expectPhase(beginNight(game, rng), 'night')
    const day = expectPhase(advanceNight(night, rng), 'day')
    const { speech } = day

    assert.ok(SEAT_IDS.includes(speech.startSeat))
    assert.equal(speech.order.length, 3)
    assert.equal(new Set(speech.order).size, 3)
    assert.equal(speech.order[0], speech.startSeat)

    const startIndex = SEAT_IDS.indexOf(speech.startSeat)
    const step = speech.direction === 'clockwise' ? 1 : -1
    const expectedOrder = Array.from({ length: 3 }, (_, offset) => {
      const index = (startIndex + step * offset + SEAT_IDS.length) % SEAT_IDS.length
      return SEAT_IDS[index]
    })
    assert.deepEqual(speech.order, expectedOrder)

    startSeats.add(speech.startSeat)
    directions.add(speech.direction)
  }

  assert.equal(startSeats.size, 3, '三个座位都应有机会成为发言起点')
  assert.equal(directions.size, 2, '顺时针与逆时针都应有机会出现')
})
