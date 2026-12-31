import {
  GameRuleError,
  HUMAN_SEAT,
  beginNight as engineBeginNight,
  beginVoting as engineBeginVoting,
  castComputerVotes,
  castVote,
  createGame,
  getPlayerView,
  type GameState,
  type PlayerView,
  type Rng,
  type RoleId,
} from '../game/index.ts'
import {
  catchUpNight,
  currentNightStep,
  durationForNightStep,
  startNightSchedule,
  systemClock,
  type Clock,
  type NightStepDurations,
} from './nightClock.ts'

/** 给界面渲染倒计时用的公开信息：只有时长与剩余时间，不含行动角色等隐藏内容。 */
export interface NightCountdownView {
  readonly remainingMs: number
  readonly durationMs: number
}

export interface SessionSnapshot {
  /** null 表示还没开始新的一局（开始页）。 */
  readonly view: PlayerView | null
  /** 只有夜晚阶段才提供倒计时。 */
  readonly night: NightCountdownView | null
}

export interface GameSession {
  /** 只暴露 1 号玩家的个人视图与倒计时，不暴露完整牌局真相。 */
  getScreen(): SessionSnapshot
  /** 状态或阶段发生变化时通知（倒计时读秒不会触发通知）。 */
  subscribe(listener: () => void): () => void
  startNewGame(): void
  /** 结束查看身份进入夜晚；夜晚由倒计时自动推进，不需要玩家点击。 */
  beginNight(): void
  /** 白天讨论结束进入投票；电脑玩家立即在合法候选人中随机完成投票，界面只能看到票数。 */
  beginVoting(): void
  /** 1 号玩家提交一票；收齐所有票后自动进入结算，不能改票。 */
  castHumanVote(target: number): void
  /** 页面切回前台等时钟恢复场景下调用，按流逝时间补齐夜晚进度。 */
  syncNightClock(): void
  dispose(): void
}

export interface GameSessionOptions {
  readonly rng: Rng
  readonly clock?: Clock
  readonly nightDurations?: NightStepDurations
}

export function createGameSession(options: GameSessionOptions): GameSession {
  const clock = options.clock ?? systemClock
  const durationOverrides = options.nightDurations
  const durationOf = (role: RoleId): number => durationForNightStep(role, durationOverrides)
  const listeners = new Set<() => void>()

  let state: GameState | null = null
  let stepEndsAt: number | null = null
  let timerHandle: unknown = null
  let disposed = false

  function clearTimer(): void {
    if (timerHandle !== null) {
      clock.clearTimeout(timerHandle)
      timerHandle = null
    }
  }

  function emit(): void {
    for (const listener of [...listeners]) {
      listener()
    }
  }

  function armTimer(): void {
    clearTimer()
    if (disposed || state === null || state.phase !== 'night' || stepEndsAt === null) {
      return
    }
    const delayMs = Math.max(0, stepEndsAt - clock.now())
    timerHandle = clock.setTimeout(() => {
      timerHandle = null
      reconcileNight(true)
    }, delayMs)
  }

  function reconcileNight(notify: boolean): void {
    if (disposed || state === null || state.phase !== 'night' || stepEndsAt === null) {
      clearTimer()
      return
    }
    const previousState = state
    const next = catchUpNight({ state, stepEndsAt }, clock.now(), durationOf, options.rng)
    state = next.state
    stepEndsAt = next.stepEndsAt
    armTimer()
    if (notify && state !== previousState) {
      emit()
    }
  }

  function assertActive(): void {
    if (disposed) {
      throw new Error('牌局会话已释放')
    }
  }

  function requireState(): GameState {
    if (state === null) {
      throw new GameRuleError('WRONG_PHASE', '请先开始一局游戏')
    }
    return state
  }

  function startNewGame(): void {
    assertActive()
    clearTimer()
    stepEndsAt = null
    state = createGame(options.rng)
    emit()
  }

  function beginNight(): void {
    assertActive()
    const next = engineBeginNight(requireState(), options.rng)
    clearTimer()
    if (next.phase === 'night') {
      const schedule = startNightSchedule(next, clock.now(), durationOf)
      state = schedule.state
      stepEndsAt = schedule.stepEndsAt
      armTimer()
    } else {
      state = next
      stepEndsAt = null
    }
    emit()
  }

  function beginVoting(): void {
    assertActive()
    const voting = engineBeginVoting(requireState())
    clearTimer()
    stepEndsAt = null
    // 电脑玩家先完成随机投票；个人视图只公开已投票人数，不公开具体选择。
    state = castComputerVotes(voting, options.rng)
    emit()
  }

  function castHumanVote(target: number): void {
    assertActive()
    state = castVote(requireState(), HUMAN_SEAT, target)
    emit()
  }

  function syncNightClock(): void {
    if (disposed) return
    reconcileNight(true)
  }

  function getScreen(): SessionSnapshot {
    if (state === null || disposed) {
      return { view: null, night: null }
    }
    const view = getPlayerView(state, HUMAN_SEAT)
    if (state.phase !== 'night' || stepEndsAt === null) {
      return { view, night: null }
    }
    const durationMs = durationOf(currentNightStep(state).role)
    const remainingMs = Math.max(0, Math.min(durationMs, stepEndsAt - clock.now()))
    return { view, night: { remainingMs, durationMs } }
  }

  function subscribe(listener: () => void): () => void {
    if (disposed) return () => {}
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function dispose(): void {
    if (disposed) return
    disposed = true
    clearTimer()
    listeners.clear()
    state = null
    stepEndsAt = null
  }

  return {
    getScreen,
    subscribe,
    startNewGame,
    beginNight,
    beginVoting,
    castHumanVote,
    syncNightClock,
    dispose,
  }
}
