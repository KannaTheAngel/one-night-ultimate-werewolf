import type { NightCountdownView, SessionSnapshot } from '../app/index.ts'
import type { DayPlayerView, NightPlayerView, RoleRevealView, SeatId } from '../game/index.ts'
import { renderScreen } from './layout.ts'
import { renderHiddenDeck } from './renderDeck.ts'
import { renderResult } from './renderResult.ts'
import { renderVoting } from './renderVoting.ts'
import { renderRoleCard } from './roleCard.ts'
import { ROLE_PRESENTATIONS } from './rolePresentation.ts'

/** 倒计时显示：向上取到 0.1 秒，避免提前显示 0.0。 */
export function formatCountdown(remainingMs: number): string {
  const clamped = Math.max(0, remainingMs)
  return (Math.ceil(clamped / 100) / 10).toFixed(1)
}

export function countdownRatio(night: NightCountdownView): number {
  if (night.durationMs <= 0) return 0
  return Math.max(0, Math.min(1, night.remainingMs / night.durationMs))
}

function renderNightTimer(night: NightCountdownView, quiet: boolean): string {
  const seconds = formatCountdown(night.remainingMs)
  const progress = countdownRatio(night).toFixed(3)
  return `<div class="night-timer${quiet ? ' night-timer--quiet' : ''}" data-night-timer style="--progress: ${progress}" role="timer" aria-label="剩余 ${seconds} 秒，时间到后自动继续">
      <div class="night-timer__head">
        <span class="night-timer__label">时间到后自动继续</span>
        <span class="night-timer__value"><span data-timer-seconds>${seconds}</span><small>秒</small></span>
      </div>
      <div class="night-timer__track" aria-hidden="true"><div class="night-timer__fill"></div></div>
    </div>`
}

function renderSeat(seat: SeatId, modifier: string, tag: string, ariaLabel: string): string {
  return `<div class="seat ${modifier}" aria-label="${ariaLabel}"><span class="seat__tag">${tag}</span><strong class="seat__number">${seat} 号</strong></div>`
}

function renderStart(): string {
  return renderScreen(
    'start',
    `
    <p class="eyebrow">H5 · 3 人局 · NIGHT 01</p>
    <div class="moon" aria-hidden="true"><span class="moon__body"></span></div>
    <h1 class="title">
      <span class="title__cn">一夜狼人</span>
      <span class="title__en" lang="en">One Night Ultimate Werewolf</span>
    </h1>
    <section class="status" aria-label="游戏简介">
      <p class="status__badge"><span class="status__dot" aria-hidden="true"></span>3 人局 · 1 位真人 + 2 位电脑</p>
      <p class="status__copy">记住你的身份，在夜晚观察线索，<br />白天讨论并投票放逐狼人。</p>
      <ul class="tags" aria-label="玩法要点">
        <li>6 张身份牌</li>
        <li>一夜定胜负</li>
        <li>自动倒计时</li>
      </ul>
    </section>
    <div class="actions">
      <button class="btn btn--primary" type="button" data-action="start">开始游戏</button>
    </div>`,
  )
}

function renderRoleReveal(view: RoleRevealView): string {
  const presentation = ROLE_PRESENTATIONS[view.yourRole]
  return renderScreen(
    'roleReveal',
    `
    <p class="eyebrow">你的身份 · 仅你可见</p>
    ${renderRoleCard(presentation)}
    <p class="hint">记住自己的身份牌，不要被其他玩家看到。</p>
    <div class="actions">
      <button class="btn btn--primary" type="button" data-action="beginNight">我记住了，天黑请闭眼</button>
    </div>`,
  )
}

function renderNightSeats(view: NightPlayerView): string {
  const perspective = view.night.perspective
  if (perspective.kind !== 'werewolf') return ''
  const teammates = new Set<SeatId>(perspective.otherWerewolves)
  const seats = view.players
    .map((player) => {
      if (player.isSelf) {
        return renderSeat(player.seat, 'seat--self', '你', `${player.seat} 号，你自己`)
      }
      if (teammates.has(player.seat)) {
        return renderSeat(player.seat, 'seat--teammate', '狼队友', `${player.seat} 号，狼队友`)
      }
      return renderSeat(player.seat, 'seat--unknown', '？', `${player.seat} 号，身份未知`)
    })
    .join('\n      ')
  return `<div class="seat-grid" aria-label="玩家座位">${seats}</div>`
}

function renderNightResult(otherWerewolves: readonly SeatId[]): string {
  if (otherWerewolves.length === 0) {
    return `<p class="night-result night-result--lone">没有其他狼队友，本局你是独狼。</p>`
  }
  const seats = otherWerewolves.map((seat) => `${seat} 号`).join('、')
  return `<p class="night-result">你的狼队友：${seats}</p>`
}

function renderNight(view: NightPlayerView, night: NightCountdownView | null): string {
  const perspective = view.night.perspective
  const scene = `第 ${view.night.step} / ${view.night.totalSteps} 幕`
  const timer = night ? renderNightTimer(night, perspective.kind === 'waiting') : ''

  if (perspective.kind === 'waiting') {
    return renderScreen(
      'night',
      `
    <p class="eyebrow">夜晚 · ${scene}</p>
    <div class="wait-orb" aria-hidden="true"></div>
    <h1 class="screen-title">天黑请闭眼</h1>
    <p class="screen-copy">夜晚进行中，请保持安静，等待天亮。</p>
    ${timer}`,
    )
  }

  return renderScreen(
    'night',
    `
    <p class="eyebrow">夜晚 · ${scene}</p>
    <h1 class="screen-title">狼人请睁眼</h1>
    <p class="screen-copy">记住狼队友的座位，天亮后不要暴露身份。</p>
    ${renderNightSeats(view)}
    ${renderNightResult(perspective.otherWerewolves)}
    ${timer}`,
  )
}

function renderDay(view: DayPlayerView): string {
  const seats = view.players
    .map((player) => {
      const tag = player.isSelf ? '你' : player.controller === 'computer' ? '电脑' : '玩家'
      return renderSeat(
        player.seat,
        player.isSelf ? 'seat--self' : 'seat--computer',
        tag,
        `${player.seat} 号，${tag}`,
      )
    })
    .join('\n      ')

  const directionLabel = view.speech.direction === 'clockwise' ? '顺时针' : '逆时针'
  const speechOrder = view.speech.order.map((seat) => `${seat} 号`).join(' → ')

  return renderScreen(
    'day',
    `
    <p class="eyebrow">白天 · 讨论</p>
    <div class="dawn" aria-hidden="true"></div>
    <h1 class="screen-title">天亮了</h1>
    <p class="screen-copy">夜晚已经结束。和玩家们讨论昨晚的线索，准备投票。</p>
    <div class="speech-banner" aria-label="发言顺序">
      <p class="speech-banner__headline">从 ${view.speech.startSeat} 号开始${directionLabel}发言</p>
      <p class="speech-banner__order">发言顺序：${speechOrder}</p>
    </div>
    <div class="seat-grid" aria-label="在场玩家">${seats}</div>
    ${renderHiddenDeck()}
    <div class="actions">
      <button class="btn btn--primary" type="button" data-action="beginVoting">进入投票</button>
      <p class="hint">每人一票，不能投给自己，也不能改票。</p>
    </div>`,
  )
}

/**
 * 把会话快照渲染成页面 HTML；只使用 PlayerView 与倒计时，不接触完整牌局真相。
 * selectedVote 是投票页当前选中的候选人（纯界面状态，不进入游戏状态）。
 */
export function renderApp(snapshot: SessionSnapshot, selectedVote: SeatId | null = null): string {
  const { view, night } = snapshot
  if (view === null) return renderStart()
  switch (view.phase) {
    case 'roleReveal':
      return renderRoleReveal(view)
    case 'night':
      return renderNight(view, night)
    case 'day':
      return renderDay(view)
    case 'voting':
      return renderVoting(view, selectedVote)
    case 'result':
      return renderResult(view)
  }
}
