import type { Clock } from '../nightClock.ts'

export interface FakeClock extends Clock {
  /** 推进时间，并按到期时刻依次触发所有到期的定时器（包括回调里新安排的）。 */
  advance(ms: number): void
  /** 只推进时钟读数、不触发定时器，用来模拟后台节流或锁屏。 */
  jump(ms: number): void
  pendingCount(): number
}

export function createFakeClock(start = 0): FakeClock {
  let now = start
  let nextId = 1
  const timers = new Map<number, { at: number; callback: () => void }>()

  return {
    now: () => now,
    setTimeout(callback, delayMs) {
      const id = nextId
      nextId += 1
      timers.set(id, { at: now + Math.max(0, delayMs), callback })
      return id
    },
    clearTimeout(handle) {
      timers.delete(handle as number)
    },
    advance(ms) {
      const target = now + ms
      for (;;) {
        let nextTimerId: number | null = null
        let nextAt = Number.POSITIVE_INFINITY
        for (const [id, timer] of timers) {
          if (timer.at <= target && (timer.at < nextAt || (timer.at === nextAt && id < nextTimerId!))) {
            nextAt = timer.at
            nextTimerId = id
          }
        }
        if (nextTimerId === null) break
        const timer = timers.get(nextTimerId)!
        timers.delete(nextTimerId)
        now = nextAt
        timer.callback()
      }
      now = target
    },
    jump(ms) {
      now += ms
    },
    pendingCount: () => timers.size,
  }
}
