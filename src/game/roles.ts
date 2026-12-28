export type RoleId = 'werewolf' | 'villager'

/** 阵营：好人（村民阵营）或狼人阵营。 */
export type Team = 'village' | 'werewolf'

export interface RoleDefinition {
  readonly id: RoleId
  readonly name: string
  readonly team: Team
  /** 夜间行动顺序，数字越小越早；没有夜间行动的角色为 null。 */
  readonly nightOrder: number | null
}

export const ROLE_DEFINITIONS: Readonly<Record<RoleId, RoleDefinition>> = {
  werewolf: {
    id: 'werewolf',
    name: '狼人',
    team: 'werewolf',
    nightOrder: 10,
  },
  villager: {
    id: 'villager',
    name: '村民',
    team: 'village',
    nightOrder: null,
  },
}

/** 角色牌池配方：6 张牌 = 2 张狼人 + 4 张村民。 */
export const CARD_POOL_RECIPE: readonly RoleId[] = [
  'werewolf',
  'werewolf',
  'villager',
  'villager',
  'villager',
  'villager',
]

export type CardId = string

export interface Card {
  readonly id: CardId
  readonly role: RoleId
}

/**
 * 整副身份牌。每张牌的身份固定，玩家只是当前的持牌人。
 * 牌堆 A/B/C 上的牌也来自这副牌，而不是额外的牌。
 */
export const CARD_POOL: readonly Card[] = CARD_POOL_RECIPE.map((role, index) => ({
  id: `card-${index + 1}`,
  role,
}))

export type DeckSlot = 'A' | 'B' | 'C'

export const DECK_SLOTS: readonly DeckSlot[] = ['A', 'B', 'C']
