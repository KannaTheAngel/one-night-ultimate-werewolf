import { DECK_SLOTS, type RevealedDeckCard } from '../game/index.ts'
import { ROLE_PRESENTATIONS } from './rolePresentation.ts'

/** 游戏进行中的牌堆底牌：只展示 A/B/C 三个位置，内容保持未公开。 */
export function renderHiddenDeck(): string {
  const cards = DECK_SLOTS.map(
    (slot) => `<div class="seat seat--deck" aria-label="底牌 ${slot}，未公开">
        <span class="seat__tag">底牌 ${slot}</span>
        <strong class="seat__number">？</strong>
        <span class="seat__note">未公开</span>
      </div>`,
  ).join('\n      ')
  return `<section class="deck-section" aria-label="牌堆底牌">
      <h2 class="section-title">牌堆底牌 · A / B / C</h2>
      <div class="seat-grid" aria-label="三张未公开的底牌">${cards}</div>
    </section>`
}

/** 结算时揭示的底牌：与玩家揭示卡一致的卡片样式。 */
export function renderRevealedDeck(deck: readonly RevealedDeckCard[]): string {
  const cards = deck
    .map((card) => {
      const presentation = ROLE_PRESENTATIONS[card.role]
      return `<article class="reveal-card reveal-card--deck reveal-card--${presentation.tone}" aria-label="底牌 ${card.slot}，${presentation.name}">
        <div class="reveal-card__head">
          <span class="reveal-card__seat">${card.slot}</span>
          <span class="reveal-card__who">底牌</span>
        </div>
        <strong class="reveal-card__role">${presentation.name}</strong>
      </article>`
    })
    .join('\n      ')
  return `<div class="reveal-grid deck-reveal-grid">${cards}</div>`
}
