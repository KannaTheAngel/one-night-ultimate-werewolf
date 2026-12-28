import { ROLE_DEFINITIONS, type RoleId } from './roles.ts'
import { roleOfSeat, type GameSnapshot, type NightStep } from './state.ts'

/**
 * 根据当前持牌角色生成夜间步骤：
 * - 每个有夜间行动的角色只出现一次（多个狼人共用同一个步骤）；
 * - 严格按角色定义里的 nightOrder 排序，与座位顺序无关。
 */
export function buildNightSteps(snapshot: Pick<GameSnapshot, 'cards' | 'players'>): NightStep[] {
  const presentRoles = new Set<RoleId>()
  for (const player of snapshot.players) {
    presentRoles.add(roleOfSeat(snapshot, player.seat))
  }

  const steps: NightStep[] = []
  for (const role of presentRoles) {
    const order = ROLE_DEFINITIONS[role].nightOrder
    if (order !== null) {
      steps.push({ role, order })
    }
  }
  steps.sort((a, b) => a.order - b.order)
  return steps
}
