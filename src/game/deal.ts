import { shuffle, type Rng } from './random.ts'
import { CARD_POOL, DECK_SLOTS, type Card, type CardId, type DeckSlot } from './roles.ts'
import {
  HUMAN_SEAT,
  SEAT_IDS,
  roleOfCard,
  type PlayerState,
} from './state.ts'

export interface Deal {
  readonly cards: readonly Card[]
  readonly players: readonly PlayerState[]
  readonly deck: Readonly<Record<DeckSlot, CardId>>
}

/**
 * 只发一次牌：前 3 张依次给 1~3 号玩家，后 3 张依次作为牌堆 A/B/C。
 * 这里不做“至少一狼在场”的过滤，过滤由 dealWithAtLeastOneWerewolf 完成。
 */
export function dealOnce(rng: Rng): Deal {
  const shuffled = shuffle(CARD_POOL, rng)
  const expectedCards = SEAT_IDS.length + DECK_SLOTS.length
  if (shuffled.length !== expectedCards) {
    throw new Error(`角色牌池应有 ${expectedCards} 张牌，实际是 ${shuffled.length} 张`)
  }

  const players: PlayerState[] = SEAT_IDS.map((seat, index) => ({
    seat,
    controller: seat === HUMAN_SEAT ? 'human' : 'computer',
    cardId: shuffled[index].id,
  }))

  const deck: Record<DeckSlot, CardId> = {
    A: shuffled[3].id,
    B: shuffled[4].id,
    C: shuffled[5].id,
  }

  return { cards: CARD_POOL, players, deck }
}

export function hasWerewolfAmongPlayers(deal: Pick<Deal, 'cards' | 'players'>): boolean {
  return deal.players.some(
    (player) => roleOfCard(deal.cards, player.cardId) === 'werewolf',
  )
}

const MAX_DEAL_ATTEMPTS = 1000

/**
 * 洗牌直到至少一名狼人坐在玩家席位上。
 * 两只狼人都落在牌堆 A/B/C 时整副重洗，而不是只交换个别牌。
 */
export function dealWithAtLeastOneWerewolf(rng: Rng): Deal {
  for (let attempt = 0; attempt < MAX_DEAL_ATTEMPTS; attempt += 1) {
    const deal = dealOnce(rng)
    if (hasWerewolfAmongPlayers(deal)) {
      return deal
    }
  }
  throw new Error(`洗牌 ${MAX_DEAL_ATTEMPTS} 次仍未发出至少一名狼人`)
}
