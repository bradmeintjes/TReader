import { mount } from 'svelte'
import './style.css'
import App from './App.svelte'
import { applyTheme, initialPalette, initialTheme } from './lib/theme'

// Paint the right background before Svelte mounts, to avoid a flash.
applyTheme(initialTheme(), initialPalette())

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
