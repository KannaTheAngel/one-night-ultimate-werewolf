import type { SeatId, VotingPlayerView } from '../game/index.ts'
import { renderScreen } from './layout.ts'
import { renderHiddenDeck } from './renderDeck.ts'

function tagFor(isSelf: boolean, controller: 'human' | 'computer'): string {
  if (isSelf) return '你'
  return controller === 'computer' ? '电脑' : '玩家'
}

function renderVoteProgress(votedCount: number, totalVoters: number): string {
  const dots = Array.from({ length: totalVoters }, (_, index) => {
    const done = index < votedCount
    return `<span class="vote-dot${done ? ' vote-dot--done' : ''}"></span>`
  }).join('')
  return `<div class="vote-progress" aria-label="已投票 ${votedCount} / ${totalVoters} 人">
      <span class="vote-progress__label">投票进度</span>
      <span class="vote-progress__dots" aria-hidden="true">${dots}</span>
      <span class="vote-progress__count">${votedCount} / ${totalVoters}</span>
    </div>`
}

/** 投票页：只展示候选人（不含自己）与已投票人数，不泄露任何人的选择。 */
export function renderVoting(view: VotingPlayerView, selectedVote: SeatId | null): string {
  const { voting } = view
  const progress = renderVoteProgress(voting.votedCount, voting.totalVoters)

  if (voting.hasVoted) {
    const target = voting.yourVote === null ? '' : `${voting.yourVote} 号`
    return renderScreen(
      'voting',
      `
    <p class="eyebrow">白天 · 投票</p>
    <h1 class="screen-title">已投票</h1>
    <p class="screen-copy">${target ? `你已投给 ${target}，` : ''}正在等待其他玩家完成投票…</p>
    ${progress}`,
    )
  }

  const candidates = new Set<SeatId>(voting.candidates)
  const activeSelection = selectedVote !== null && candidates.has(selectedVote) ? selectedVote : null
  const seats = view.players
    .map((player) => {
      const tag = tagFor(player.isSelf, player.controller)
      if (!candidates.has(player.seat)) {
        return `<div class="seat seat--locked" aria-label="${player.seat} 号，${tag}，不能投给自己">
        <span class="seat__tag">${tag}</span>
        <strong class="seat__number">${player.seat} 号</strong>
        <span class="seat__note">不能投自己</span>
      </div>`
      }
      const selected = activeSelection === player.seat
      return `<button class="seat seat--vote-option${selected ? ' seat--selected' : ''}" type="button" data-action="selectVote" data-seat="${player.seat}" aria-pressed="${selected}" aria-label="${player.seat} 号，${tag}，${selected ? '已选择' : '点击选择'}">
        <span class="seat__tag">${tag}</span>
        <strong class="seat__number">${player.seat} 号</strong>
        <span class="seat__note">${selected ? '已选择' : '选择'}</span>
      </button>`
    })
    .join('\n      ')

  const confirmDisabled = activeSelection === null
  return renderScreen(
    'voting',
    `
    <p class="eyebrow">白天 · 投票</p>
    <h1 class="screen-title">请投票</h1>
    <p class="screen-copy">选择你要放逐的玩家。每人一票，确认后不可更改。</p>
    ${progress}
    <div class="seat-grid" aria-label="选择投票对象">${seats}</div>
    ${renderHiddenDeck()}
    <div class="actions">
      <button class="btn btn--primary" type="button" data-action="confirmVote"${confirmDisabled ? ' disabled' : ''}>确认投票</button>
      <p class="hint">选中一名候选人后确认；不能投给自己，也不能改票。</p>
    </div>`,
  )
}
