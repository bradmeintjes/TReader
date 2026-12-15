// Screen navigation with a stack, plus overlays (sheets, menus) that Back closes first.
export type Screen =
  | { name: 'library' }
  | { name: 'downloads' }
  | { name: 'settings' }
  | { name: 'reader'; bookId: string }
  | { name: 'series'; series: string }
  | { name: 'edit'; bookId: string }
  | { name: 'stats' }

class Nav {
  stack = $state<Screen[]>([{ name: 'library' }])
  private overlays: Array<() => void> = []

  get current(): Screen {
    return this.stack[this.stack.length - 1]
  }

  go(screen: Screen) {
    this.overlays = []
    this.stack.push(screen)
  }

  /** Replace the whole stack, e.g. after restore. */
  reset(screen: Screen = { name: 'library' }) {
    this.overlays = []
    this.stack = [screen]
  }

  /** Register an overlay. Returns a function that unregisters it. */
  pushOverlay(close: () => void): () => void {
    this.overlays.push(close)
    return () => {
      this.overlays = this.overlays.filter((c) => c !== close)
    }
  }

  /** Handle Back. Returns false when there is nothing left to go back to. */
  back(): boolean {
    const close = this.overlays.pop()
    if (close) {
      close()
      return true
    }
    if (this.stack.length > 1) {
      this.stack.pop()
      return true
    }
    return false
  }
}

export const nav = new Nav()
