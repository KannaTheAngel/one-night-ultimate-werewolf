import type { NightCountdownView } from '../app/index.ts'
import { countdownRatio, formatCountdown } from './renderApp.ts'

/** 只更新倒计时区域，不重绘整页，避免按钮焦点和动画被反复打断。 */
export function updateNightTimer(root: ParentNode, night: NightCountdownView | null): void {
  const timer = root.querySelector<HTMLElement>('[data-night-timer]')
  if (!timer || !night) return

  const seconds = formatCountdown(night.remainingMs)
  timer.style.setProperty('--progress', countdownRatio(night).toFixed(3))
  const value = timer.querySelector<HTMLElement>('[data-timer-seconds]')
  if (value) value.textContent = seconds
  timer.setAttribute('aria-label', `剩余 ${seconds} 秒，时间到后自动继续`)
}
