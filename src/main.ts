import { mount } from 'svelte'
import './style.css'
import App from './App.svelte'
import { applyTheme, initialTheme } from './lib/theme'

// Paint the right background before Svelte mounts, to avoid a flash.
applyTheme(initialTheme())

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
