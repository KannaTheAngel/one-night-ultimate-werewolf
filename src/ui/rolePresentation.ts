import type { RoleId } from '../game/index.ts'

export interface RolePresentation {
  readonly name: string
  readonly teamLabel: string
  readonly skill: string
  readonly tone: 'wolf' | 'village'
  /**
   * 角色牌美术资源路径。首版为 null，界面用“角色名 + 技能描述”的文字占位；
   * 之后美术生成好，把图片放进 public/ 并在这里填路径即可替换，无需改渲染逻辑。
   */
  readonly artUrl: string | null
}

export const ROLE_PRESENTATIONS: Readonly<Record<RoleId, RolePresentation>> = {
  werewolf: {
    name: '狼人',
    teamLabel: '狼人阵营',
    skill: '夜晚与狼队友互认；白天隐藏身份，引导投票放逐好人。',
    tone: 'wolf',
    artUrl: null,
  },
  villager: {
    name: '村民',
    teamLabel: '好人阵营',
    skill: '没有夜间行动；白天观察发言，找出并投票放逐狼人。',
    tone: 'village',
    artUrl: null,
  },
}
