const FOOTER = `<footer class="footer">
    <p class="footer__name">One Night Ultimate Werewolf</p>
    <p class="footer__meta">H5 · 第三步 · 01</p>
  </footer>`

export function renderScreen(phase: string, main: string): string {
  return `<section class="screen screen--${phase}" data-phase="${phase}">
  <div class="screen__main">${main}
  </div>
  ${FOOTER}
</section>`
}
