import { textureUrl } from './assets'
import { lagosViews, viewSlug } from './weather'

export function closeOnBackdrop(dialog: HTMLDialogElement) {
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const b = dialog.getBoundingClientRect()
    if (e.clientX < b.left || e.clientY < b.top || e.clientX > b.right || e.clientY > b.bottom) dialog.close()
  }
}

// File viewers can sandbox history. The selected view still works there.
export function rememberView(city: number, area: number) {
  const hash = '#' + viewSlug(city, area)
  if (location.hash !== hash) {
    try {
      history.replaceState(history.state, '', hash)
    } catch {
      /* History is optional. */
    }
  }
}

export class Places {
  readonly panel = document.querySelector<HTMLDialogElement>('#views')!
  private bar = document.querySelector<HTMLElement>('#neighborhood')!
  private label = this.bar.querySelector('span')!
  private trigger = this.bar.querySelector<HTMLButtonElement>('#choose-view')!
  private tiles = document.querySelector<HTMLElement>('#gallery')!
  private index = 0
  constructor(choose: (i: number) => void, click: () => void) {
    this.trigger.onclick = () => {
      if (this.panel.open) return
      click()
      if (!this.tiles.childElementCount) {
        // Load the day photographs only when the contact sheet is opened.
        lagosViews.forEach(({ id, name, detail }, index) => {
          const tile = document.createElement('button')
          const image = new Image()
          image.alt = ''
          image.draggable = false
          image.fetchPriority = 'low'
          image.src = textureUrl(id + '-thumb')
          const title = document.createElement('strong')
          title.textContent = name
          const subtitle = document.createElement('small')
          subtitle.textContent = detail
          tile.append(image, title, subtitle)
          tile.onclick = () => {
            this.panel.close()
            choose(index)
          }
          this.tiles.append(tile)
        })
      }
      Array.from(this.tiles.children).forEach((tile, i) =>
        tile.setAttribute('aria-pressed', String(i === this.index)),
      )
      this.panel.showModal()
      const current = this.tiles.children[this.index] as HTMLButtonElement
      current.focus({ preventScroll: true })
      current.scrollIntoView({ block: 'nearest' })
    }
    this.bar.querySelector<HTMLButtonElement>('#prev-view')!.onclick = () =>
      choose((this.index + lagosViews.length - 1) % lagosViews.length)
    this.bar.querySelector<HTMLButtonElement>('#next-view')!.onclick = () =>
      choose((this.index + 1) % lagosViews.length)
    document.querySelector<HTMLButtonElement>('#close-views')!.onclick = () => this.panel.close()
    closeOnBackdrop(this.panel)
  }
  update(city: number, area: number) {
    this.index = area
    this.bar.hidden = city !== 0
    this.label.textContent = lagosViews[area].name
    this.trigger.setAttribute('aria-label', lagosViews[area].name + ', choose a Lagos view')
  }
  open() {
    this.trigger.click()
  }
}
