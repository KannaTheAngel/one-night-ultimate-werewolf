import {
  advanceNight,
  type GameState,
  type NightState,
  type NightStep,
  type Rng,
  type RoleId,
} from '../game/index.ts'

/** 定时器与当前时间的抽象，便于测试时注入假时钟。 */
export interface Clock {
  now(): number
  setTimeout(callback: () => void, delayMs: number): unknown
  clearTimeout(handle: unknown): void
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
}

/** 每个有夜间行动的角色在本局夜间占用的时长（毫秒）。 */
export type NightStepDurations = Readonly<Partial<Record<RoleId, number>>>

/** 首版只有狼人需要睁眼，给 8 秒记住队友座位。 */
export const DEFAULT_NIGHT_STEP_DURATIONS_MS: NightStepDurations = {
  werewolf: 8000,
}

/** 未来新增角色若还没单独配置时长时使用的兜底值。 */
export const FALLBACK_NIGHT_STEP_DURATION_MS = 8000

export function durationForNightStep(role: RoleId, overrides?: NightStepDurations): number {
  const duration = overrides?.[role] ?? DEFAULT_NIGHT_STEP_DURATIONS_MS[role] ?? FALLBACK_NIGHT_STEP_DURATION_MS
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError(`角色 ${role} 的夜间时长必须是正数，实际是 ${duration}`)
  }
  return duration
}

export function currentNightStep(state: NightState): NightStep {
  const step = state.nightSteps[state.currentStepIndex]
  if (!step) {
    throw new Error('当前夜晚没有可执行的步骤')
  }
  return step
}

export interface NightSchedule {
  readonly state: GameState
  /** 当前夜间步骤的结束时刻（与 clock.now() 同一时间基准）；不在夜晚时为 null。 */
  readonly stepEndsAt: number | null
}

/** 进入夜晚时，从第一个步骤开始计时。 */
export function startNightSchedule(
  state: GameState,
  now: number,
  durationOf: (role: RoleId) => number,
): NightSchedule {
  if (state.phase !== 'night') {
    return { state, stepEndsAt: null }
  }
  return {
    state,
    stepEndsAt: now + durationOf(currentNightStep(state).role),
  }
}

/**
 * 按当前时刻补齐已经结束的夜间步骤：
 * - 未到截止时刻：原样返回；
 * - 到点：调用 advanceNight，必要时连续跳过多个步骤，直到仍有剩余时间的步骤或天亮。
 * 这样即使页面被切到后台、定时器被延迟触发，也能直接落到正确的步骤。
 */
export function catchUpNight(
  schedule: NightSchedule,
  now: number,
  durationOf: (role: RoleId) => number,
  rng: Rng,
): NightSchedule {
  let state = schedule.state
  let stepEndsAt = schedule.stepEndsAt
  while (state.phase === 'night' && stepEndsAt !== null && now >= stepEndsAt) {
    state = advanceNight(state, rng)
    if (state.phase !== 'night') {
      stepEndsAt = null
      break
    }
    stepEndsAt += durationOf(currentNightStep(state).role)
  }
  return { state, stepEndsAt }
}
