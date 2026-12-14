// One short message at a time at the bottom of the screen.
class Toast {
  text = $state<string | null>(null)
  private timer: ReturnType<typeof setTimeout> | undefined

  show(text: string, ms = 3500) {
    this.text = text
    clearTimeout(this.timer)
    this.timer = setTimeout(() => (this.text = null), ms)
  }
}

export const toast = new Toast()
