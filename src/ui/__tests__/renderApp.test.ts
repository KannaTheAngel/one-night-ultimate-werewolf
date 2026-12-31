import { strict as assert } from 'node:assert'
import test from 'node:test'
import type { SessionSnapshot } from '../../app/index.ts'
import {
  advanceNight,
  beginNight,
  createGame,
  createSeededRng,
  getPlayerView,
  roleOfSeat,
  type GameState,
  type RoleId,
  type RoleRevealState,
} from '../../game/index.ts'
import { countdownRatio, formatCountdown, renderApp } from '../renderApp.ts'
import { renderRoleCard } from '../roleCard.ts'
import { ROLE_PRESENTATIONS } from '../rolePresentation.ts'

function findGameWithRoles(roles: readonly [RoleId, RoleId, RoleId]): RoleRevealState {
  for (let seed = 1; seed <= 5000; seed += 1) {
    const game = createGame(createSeededRng(seed))
    if (roles.every((role, index) => roleOfSeat(game, (index + 1) as 1 | 2 | 3) === role)) {
      return game
    }
  }
  throw new Error(`找不到角色为 ${roles.join(',')} 的牌局`)
}

function snapshotOf(state: GameState, night: SessionSnapshot['night'] = null): SessionSnapshot {
  return { view: getPlayerView(state, 1), night }
}

function countMatches(text: string, needle: string): number {
  return text.split(needle).length - 1
}

function hasCardId(text: string): boolean {
  return /card-\d/.test(text) || text.includes('"cardId"')
}

test('开始页：显示开始按钮，没有夜晚倒计时和身份信息', () => {
  const html = renderApp({ view: null, night: null })
  assert.match(html, /data-phase="start"/)
  assert.match(html, /data-action="start"/)
  assert.match(html, />开始游戏</)
  assert.equal(html.includes('data-action="beginNight"'), false)
  assert.equal(html.includes('data-night-timer'), false)
  assert.equal(hasCardId(html), false)
})

test('查看身份：狼人牌只显示自己的角色名与技能文字，并保留美术占位', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const html = renderApp(snapshotOf(game))
  assert.match(html, /data-phase="roleReveal"/)
  assert.match(html, /data-role-tone="wolf"/)
  assert.match(html, /class="role-card__art-name"[^>]*>狼人</)
  assert.match(html, /class="role-card__name">狼人</)
  assert.match(html, /夜晚与狼队友互认/)
  assert.match(html, /data-action="beginNight"/)
  assert.equal(html.includes('<img'), false)
  assert.equal(html.includes('data-role-tone="village"'), false)
  assert.equal(html.includes('没有夜间行动'), false)
  assert.equal(html.includes('村民'), false)
  assert.equal(hasCardId(html), false)
})

test('查看身份：村民牌只显示村民自己的文案，不出现狼人阵营标识', () => {
  const game = findGameWithRoles(['villager', 'werewolf', 'villager'])
  const html = renderApp(snapshotOf(game))
  assert.match(html, /data-phase="roleReveal"/)
  assert.match(html, /data-role-tone="village"/)
  assert.match(html, /class="role-card__art-name"[^>]*>村民</)
  assert.match(html, /没有夜间行动/)
  assert.match(html, /data-action="beginNight"/)
  assert.equal(html.includes('data-role-tone="wolf"'), false)
  assert.equal(html.includes('狼队友'), false)
  assert.equal(html.includes('狼人阵营'), false)
  assert.equal(hasCardId(html), false)
})

test('角色牌占位：artUrl 为空显示文字占位，填入资源路径后替换为图片', () => {
  const presentation = ROLE_PRESENTATIONS.werewolf
  const placeholder = renderRoleCard(presentation)
  assert.match(placeholder, /role-card__art-name/)
  assert.equal(placeholder.includes('<img'), false)

  const withArt = renderRoleCard({ ...presentation, artUrl: '/art/roles/werewolf.webp' })
  assert.match(
    withArt,
    /<img class="role-card__art-img" src="\/art\/roles\/werewolf\.webp" alt="狼人 角色牌" \/>/,
  )
  assert.equal(withArt.includes('role-card__art-name'), false)
  assert.match(withArt, /夜晚与狼队友互认/)
})

test('夜晚狼人视角：高亮正确队友座位，带倒计时且没有任何按钮', () => {
  for (const roles of [
    ['werewolf', 'werewolf', 'villager'],
    ['werewolf', 'villager', 'werewolf'],
  ] as const) {
    const game = findGameWithRoles(roles)
    const night = beginNight(game)
    const html = renderApp(snapshotOf(night, { remainingMs: 6000, durationMs: 8000 }))
    const teammateSeat = roles[1] === 'werewolf' ? 2 : 3
    const unknownSeat = teammateSeat === 2 ? 3 : 2

    assert.match(html, /data-phase="night"/)
    assert.match(html, /狼人请睁眼/)
    assert.match(html, new RegExp(`你的狼队友：${teammateSeat} 号`))
    assert.equal(countMatches(html, 'seat--self'), 1)
    assert.equal(countMatches(html, 'seat--teammate'), 1)
    assert.equal(countMatches(html, 'seat--unknown'), 1)
    assert.ok(html.includes(`class="seat seat--teammate" aria-label="${teammateSeat} 号，狼队友"`))
    assert.ok(html.includes(`class="seat seat--unknown" aria-label="${unknownSeat} 号，身份未知"`))
    assert.ok(html.includes('class="seat seat--self" aria-label="1 号，你自己"'))

    assert.match(html, /data-night-timer/)
    assert.match(html, /--progress:\s*0\.750/)
    assert.match(html, /data-timer-seconds>6\.0</)
    assert.match(html, /剩余 6\.0 秒/)
    assert.equal(html.includes('<button'), false, '夜晚界面不应出现任何按钮')
    assert.equal(html.includes('data-action'), false)
    assert.equal(html.includes('村民'), false, '不应泄露其他玩家身份')
    assert.equal(hasCardId(html), false)
  }
})

test('夜晚独狼视角：提示没有其他狼队友，不点亮任何队友座位', () => {
  const game = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const night = beginNight(game)
  const html = renderApp(snapshotOf(night, { remainingMs: 8000, durationMs: 8000 }))
  assert.match(html, /night-result--lone/)
  assert.match(html, /没有其他狼队友/)
  assert.equal(countMatches(html, 'seat--teammate'), 0)
  assert.equal(countMatches(html, 'seat--self'), 1)
  assert.equal(countMatches(html, 'seat--unknown'), 2)
  assert.equal(html.includes('<button'), false)
  assert.equal(html.includes('你的狼队友：'), false)
  assert.equal(html.includes('村民'), false)
})

test('夜晚村民视角：只显示闭眼等待与通用倒计时，不出现角色或座位信息', () => {
  const game = findGameWithRoles(['villager', 'werewolf', 'villager'])
  const night = beginNight(game)
  const html = renderApp(snapshotOf(night, { remainingMs: 4000, durationMs: 8000 }))
  assert.match(html, /data-phase="night"/)
  assert.match(html, /天黑请闭眼/)
  assert.match(html, /night-timer--quiet/)
  assert.match(html, /--progress:\s*0\.500/)
  assert.match(html, /data-timer-seconds>4\.0</)
  assert.equal(html.includes('<button'), false)
  assert.equal(html.includes('data-action'), false)
  assert.equal(html.includes('class="seat'), false)
  assert.equal(html.includes('狼人'), false)
  assert.equal(html.includes('狼队友'), false)
  assert.equal(hasCardId(html), false)
})

test('天亮页：只公开座位，投票按钮为禁用占位，且不随真人角色变化', () => {
  const wolfGame = findGameWithRoles(['werewolf', 'villager', 'villager'])
  const villagerGame = findGameWithRoles(['villager', 'werewolf', 'villager'])
  const wolfDay = advanceNight(beginNight(wolfGame))
  const villagerDay = advanceNight(beginNight(villagerGame))
  const html = renderApp(snapshotOf(wolfDay))

  assert.match(html, /data-phase="day"/)
  assert.match(html, /天亮了/)
  assert.equal(countMatches(html, 'seat--self'), 1)
  assert.equal(countMatches(html, 'seat--computer'), 2)
  assert.equal(countMatches(html, 'seat--teammate'), 0)
  assert.equal(countMatches(html, 'seat--unknown'), 0)
  assert.match(html, /<button class="btn btn--primary" type="button" disabled>进入投票（下一步开放）<\/button>/)
  assert.match(html, /第三步接入/)
  assert.equal(html.includes('data-action'), false)
  assert.equal(html.includes('data-night-timer'), false)
  assert.equal(html.includes('role-card'), false)
  assert.equal(html.includes('狼队友'), false)
  assert.equal(html.includes('村民'), false)

  const villagerHtml = renderApp(snapshotOf(villagerDay))
  assert.equal(villagerHtml, html, '白天界面只能依赖公开座位，不能因 1 号真实身份不同而变化')
})

test('倒计时显示：向上取到 0.1 秒，比例限制在 0~1 之间', () => {
  assert.equal(formatCountdown(8000), '8.0')
  assert.equal(formatCountdown(7500), '7.5')
  assert.equal(formatCountdown(7401), '7.5')
  assert.equal(formatCountdown(7400), '7.4')
  assert.equal(formatCountdown(1), '0.1')
  assert.equal(formatCountdown(0), '0.0')
  assert.equal(formatCountdown(-100), '0.0')

  assert.equal(countdownRatio({ remainingMs: 6000, durationMs: 8000 }), 0.75)
  assert.equal(countdownRatio({ remainingMs: -1, durationMs: 8000 }), 0)
  assert.equal(countdownRatio({ remainingMs: 9000, durationMs: 8000 }), 1)
  assert.equal(countdownRatio({ remainingMs: 100, durationMs: 0 }), 0)
})
