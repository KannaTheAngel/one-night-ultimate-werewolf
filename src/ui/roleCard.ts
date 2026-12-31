import { escapeHtml } from './html.ts'
import type { RolePresentation } from './rolePresentation.ts'

/** 角色牌：有美术资源时显示图片，否则显示角色名文字占位和技能描述。 */
export function renderRoleCard(presentation: RolePresentation): string {
  const art = presentation.artUrl
    ? `<img class="role-card__art-img" src="${escapeHtml(presentation.artUrl)}" alt="${escapeHtml(presentation.name)} 角色牌" />`
    : `<span class="role-card__art-name" aria-hidden="true">${escapeHtml(presentation.name)}</span>`

  return `<article class="role-card role-card--${presentation.tone}" data-role-tone="${presentation.tone}">
  <div class="role-card__art role-card__art--${presentation.tone}">${art}</div>
  <div class="role-card__body">
    <div class="role-card__heading">
      <h1 class="role-card__name">${escapeHtml(presentation.name)}</h1>
      <span class="role-card__team">${escapeHtml(presentation.teamLabel)}</span>
    </div>
    <p class="role-card__skill">${escapeHtml(presentation.skill)}</p>
  </div>
</article>`
}
