import { randomInt, type Rng } from './random.ts'
import { SEAT_IDS, type DaySpeech, type SeatId, type SpeakingDirection } from './state.ts'

/**
 * 随机选出发言起始座位与方向：
 * - 顺时针按座位号递增（1 → 2 → 3 → 1）；
 * - 逆时针按座位号递减（1 → 3 → 2 → 1）。
 */
export function buildDaySpeech(rng: Rng): DaySpeech {
  const startSeat = SEAT_IDS[randomInt(rng, SEAT_IDS.length)]
  const direction: SpeakingDirection = randomInt(rng, 2) === 0 ? 'clockwise' : 'counterclockwise'
  const startIndex = SEAT_IDS.indexOf(startSeat)
  const step = direction === 'clockwise' ? 1 : -1
  const order: SeatId[] = []
  for (let offset = 0; offset < SEAT_IDS.length; offset += 1) {
    const index = (startIndex + step * offset + SEAT_IDS.length) % SEAT_IDS.length
    order.push(SEAT_IDS[index])
  }
  return { startSeat, direction, order }
}
