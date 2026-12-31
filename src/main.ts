import './style.css'
import { createGameSession, type SessionSnapshot } from './app/index.ts'
import { createSeededRng } from './game/index.ts'
import { renderApp } from './ui/renderApp.ts'
import { updateNightTimer } from './ui/updateNightTimer.ts'

const stageElement = document.querySelector<HTMLElement>('#stage')
if (!stageElement) {
  throw new Error('找不到 #stage 容器')
}
const stage: HTMLElement = stageElement

const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0
const session = createGameSession({ rng: createSeededRng(seed) })

function paint(snapshot: SessionSnapshot): void {
  stage.innerHTML = renderApp(snapshot)
  updateNightTimer(stage, snapshot.night)
}

function render(): void {
  paint(session.getScreen())
}

stage.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('[data-action]')
  if (!button || button.disabled) return
  switch (button.dataset.action) {
    case 'start':
      session.startNewGame()
      break
    case 'beginNight':
      session.beginNight()
      break
  }
})

session.subscribe(render)

const ticker = window.setInterval(() => {
  updateNightTimer(stage, session.getScreen().night)
}, 100)

function handleVisibilityChange(): void {
  if (document.hidden) return
  session.syncNightClock()
  updateNightTimer(stage, session.getScreen().night)
}

document.addEventListener('visibilitychange', handleVisibilityChange)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.clearInterval(ticker)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    session.dispose()
  })
}

render()
