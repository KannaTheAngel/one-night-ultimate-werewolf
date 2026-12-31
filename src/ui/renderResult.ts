import { ROLE_DEFINITIONS, type ResultPlayerView, type SeatId } from '../game/index.ts'
import { renderScreen } from './layout.ts'
import { renderRevealedDeck } from './renderDeck.ts'
import { ROLE_PRESENTATIONS } from './rolePresentation.ts'

function reasonCopy(view: ResultPlayerView): string {
  const { reason, topSeats } = view.result
  const topText = topSeats.map((seat) => `${seat} 号`).join('、')
  switch (reason) {
    case 'werewolf-eliminated':
      return `最高票的 ${topText}是狼人，已被放逐。好人阵营获胜。`
    case 'villager-eliminated':
      return `最高票的 ${topText}是村民，狼人隐藏到了最后。狼人阵营获胜。`
    case 'tie':
      return `${topText}出现平票，无人被放逐。狼人阵营获胜。`
  }
}

function renderSeatReveal(view: ResultPlayerView): string {
  const topSeats = new Set<SeatId>(view.result.topSeats)
  return view.result.seats
    .map((revealed) => {
      const presentation = ROLE_PRESENTATIONS[revealed.role]
      const top = topSeats.has(revealed.seat)
      const who = revealed.controller === 'human' ? '你' : '电脑'
      const badge = top ? '<span class="reveal-card__badge">最高票</span>' : ''
      return `<article class="reveal-card reveal-card--seat reveal-card--${presentation.tone}${top ? ' reveal-card--top' : ''}" aria-label="${revealed.seat} 号，${who}，${presentation.name}，${revealed.votesReceived} 票${top ? '，最高票' : ''}">
        ${badge}
        <div class="reveal-card__head">
          <span class="reveal-card__seat">${revealed.seat} 号</span>
          <span class="reveal-card__who">${who}</span>
        </div>
        <strong class="reveal-card__role">${presentation.name}</strong>
        <span class="reveal-card__votes">${revealed.votesReceived} 票</span>
      </article>`
    })
    .join('\n      ')
}

function renderBallots(view: ResultPlayerView): string {
  const ballots = [...view.result.ballots].sort((a, b) => a.voter - b.voter)
  return ballots
    .map((ballot) => {
      const isSelf = ballot.voter === view.viewer
      const voter = `${ballot.voter} 号${isSelf ? '（你）' : ''}`
      return `<li class="ballot${isSelf ? ' ballot--self' : ''}" aria-label="${ballot.voter} 号投给 ${ballot.target} 号">
        <span class="ballot__voter">${voter}</span>
        <span class="ballot__arrow" aria-hidden="true">→</span>
        <span class="ballot__target">${ballot.target} 号</span>
      </li>`
    })
    .join('\n      ')
}

/** 结算页：从查看者自己的身份出发展示个人胜负，再公开所有角色、选票与底牌。 */
export function renderResult(view: ResultPlayerView): string {
  const viewerTeam = ROLE_DEFINITIONS[view.yourRole].team
  const viewerWon = viewerTeam === view.result.winner
  const bannerClass = viewerWon ? 'result-banner--win' : 'result-banner--lose'
  const personalTitle = viewerWon ? '胜利' : '失败'
  const objectiveTitle = view.result.winner === 'village' ? '好人胜利' : '狼人胜利'

  return renderScreen(
    'result',
    `
    <p class="eyebrow">结算 · 真相揭晓</p>
    <section class="result-banner ${bannerClass}" aria-label="个人结果：${personalTitle}，${objectiveTitle}">
      <h1 class="result-banner__title">${personalTitle}</h1>
      <p class="result-banner__outcome">${objectiveTitle}</p>
      <p class="result-banner__reason">${reasonCopy(view)}</p>
    </section>
    <section class="result-section" aria-label="各人身份与得票">
      <h2 class="section-title">身份与得票</h2>
      <div class="reveal-grid">
      ${renderSeatReveal(view)}
      </div>
    </section>
    <section class="result-section" aria-label="投票明细">
      <h2 class="section-title">投票明细</h2>
      <ul class="ballot-list">
      ${renderBallots(view)}
      </ul>
    </section>
    <section class="result-section" aria-label="底牌">
      <h2 class="section-title">底牌 A / B / C</h2>
      ${renderRevealedDeck(view.result.deck)}
    </section>
    <div class="actions">
      <button class="btn btn--primary" type="button" data-action="restart">再来一局</button>
    </div>`,
  )
}
