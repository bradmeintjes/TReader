<script lang="ts">
  import type { Snippet } from 'svelte'
  import { onMount } from 'svelte'
  import { fade, fly } from 'svelte/transition'
  import { nav } from '../lib/nav.svelte'

  let {
    label,
    onclose,
    children,
    floating = false,
    scrim = true,
  }: {
    label: string
    onclose: () => void
    children: Snippet
    /** A card with a gap around it (the reader's settings), rather than edge to edge. */
    floating?: boolean
    /** Dim what's behind. Off where the page behind is a live preview. */
    scrim?: boolean
  } = $props()

  onMount(() => {
    // Not passive: a drag must stop the page behind from scrolling.
    sheet.addEventListener('touchstart', touchstart, { passive: true })
    sheet.addEventListener('touchmove', touchmove, { passive: false })
    sheet.addEventListener('touchend', touchend)
    sheet.addEventListener('touchcancel', touchend)
    return nav.pushOverlay(() => onclose())
  })

  // Only a tap that starts on the scrim closes the sheet. The finger that long-pressed a
  // book to open this sheet lifts over the scrim, and that must not close it again.
  let pressed = false
  const closeFromScrim = (e: MouseEvent) => {
    if (pressed || e.detail === 0) onclose()
    pressed = false
  }

  // Drag down to close: from the handle, or from anywhere on the sheet while its content is
  // scrolled to the top. A short drag springs back; a long or quick one closes.
  let sheet: HTMLDivElement
  let offset = $state(0)
  let dragging = $state(false)
  let startY = 0
  let startX = 0
  let lastY = 0
  let lastT = 0
  let speed = 0
  let tracking = false
  let fromHandle = false
  let suppressClick = false

  const ignore = (t: EventTarget | null) =>
    !!(t as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]')

  function touchstart(e: TouchEvent) {
    if (e.touches.length !== 1) return
    const t = e.touches[0]
    fromHandle = !!(e.target as Element).closest('.grab')
    tracking = fromHandle || (sheet.scrollTop <= 0 && !ignore(e.target))
    startY = lastY = t.clientY
    startX = t.clientX
    lastT = e.timeStamp
    speed = 0
  }

  function touchmove(e: TouchEvent) {
    if (!tracking) return
    const t = e.touches[0]
    const dy = t.clientY - startY
    if (!dragging) {
      if (Math.abs(dy) < 8 && !fromHandle) return
      // Up, or sideways, is the content's (scrolling, sliders); down is ours.
      if (dy <= 0 || Math.abs(t.clientX - startX) > Math.abs(dy)) {
        if (!fromHandle) tracking = false
        return
      }
      dragging = true
    }
    e.preventDefault()
    const dt = Math.max(1, e.timeStamp - lastT)
    speed = (t.clientY - lastY) / dt
    lastY = t.clientY
    lastT = e.timeStamp
    offset = Math.max(0, dy)
  }

  function touchend() {
    tracking = false
    if (!dragging) return
    dragging = false
    suppressClick = true
    setTimeout(() => (suppressClick = false), 350)
    const height = sheet.getBoundingClientRect().height
    if (offset > Math.min(120, height * 0.3) || speed > 0.5) onclose()
    else offset = 0
  }

  // A drag that started on a button must not also press it.
  function clickCapture(e: MouseEvent) {
    if (suppressClick) {
      e.stopPropagation()
      e.preventDefault()
    }
  }
</script>

<button
  class="scrim"
  class:clear={!scrim}
  aria-label="Close"
  onpointerdown={() => (pressed = true)}
  onclick={closeFromScrim}
  transition:fade={{ duration: 150 }}
  onoutrostart={(e) => (e.currentTarget.style.pointerEvents = 'none')}
  onintrostart={(e) => (e.currentTarget.style.pointerEvents = '')}></button>
<div
  class="sheet"
  class:floating
  class:dragging
  role="dialog"
  aria-label={label}
  bind:this={sheet}
  style:transform={offset ? `translateY(${offset}px)` : null}
  onclickcapture={clickCapture}
  transition:fly={{ y: 300, duration: 200 }}
  onoutrostart={(e) => (e.currentTarget.style.pointerEvents = 'none')}
  onintrostart={(e) => (e.currentTarget.style.pointerEvents = '')}>
  <div class="grab" data-testid="sheet-handle" aria-hidden="true"><span class="handle"></span></div>
  {@render children()}
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    border: none;
    padding: 0;
    background: rgba(0, 0, 0, 0.35);
    z-index: 20;
  }
  .scrim.clear {
    background: transparent;
  }
  .sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 21;
    border-radius: 22px 22px 0 0;
    background: var(--ui-surface);
    color: var(--ui-text);
    padding: 10px 12px calc(20px + var(--safe-bottom));
    display: flex;
    flex-direction: column;
    box-shadow: 0 -8px 30px rgba(0, 0, 0, 0.2);
    max-height: 90%;
    overflow-y: auto;
    overscroll-behavior: contain;
    transition: transform 0.2s ease-out;
  }
  .sheet.dragging {
    transition: none;
  }
  .sheet.floating {
    left: calc(8px + var(--safe-left));
    right: calc(8px + var(--safe-right));
    bottom: calc(8px + var(--safe-bottom));
    max-width: 560px;
    max-height: min(600px, 78vh);
    margin: 0 auto;
    border-radius: 18px;
    padding: 6px 16px 16px;
    box-shadow: 0 8px 36px rgba(0, 0, 0, 0.25);
  }
  /* A tall, easy target above the content, with the small bar in it. */
  .grab {
    align-self: stretch;
    height: 30px;
    margin: -10px -12px 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    touch-action: none;
  }
  .floating .grab {
    margin: -6px -16px 4px;
  }
  .handle {
    width: 36px;
    height: 4px;
    border-radius: 2px;
    background: var(--ui-line);
  }
</style>
