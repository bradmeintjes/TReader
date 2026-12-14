// Long press (500 ms without moving) on touch, or a context-menu click.
// Suppresses the click that follows a long press.
export function longpress(node: HTMLElement, handler: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let fired = false
  let x = 0
  let y = 0
  const cancel = () => clearTimeout(timer)
  const down = (e: PointerEvent) => {
    fired = false
    x = e.clientX
    y = e.clientY
    cancel()
    timer = setTimeout(() => {
      fired = true
      handler()
    }, 500)
  }
  const move = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel()
  }
  const click = (e: MouseEvent) => {
    if (fired) {
      e.preventDefault()
      e.stopImmediatePropagation()
      fired = false
    }
  }
  const context = (e: Event) => {
    e.preventDefault()
    if (!fired) {
      cancel()
      fired = true
      handler()
    }
  }
  node.addEventListener('pointerdown', down)
  node.addEventListener('pointermove', move)
  node.addEventListener('pointerup', cancel)
  node.addEventListener('pointercancel', cancel)
  node.addEventListener('click', click, true)
  node.addEventListener('contextmenu', context)
  return {
    destroy() {
      cancel()
      node.removeEventListener('pointerdown', down)
      node.removeEventListener('pointermove', move)
      node.removeEventListener('pointerup', cancel)
      node.removeEventListener('pointercancel', cancel)
      node.removeEventListener('click', click, true)
      node.removeEventListener('contextmenu', context)
    },
  }
}
