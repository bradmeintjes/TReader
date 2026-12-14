<script lang="ts">
  import { Capacitor } from '@capacitor/core'

  const version = __APP_VERSION__
  const platform = Capacitor.getPlatform()
</script>

<main>
  <h1>TReader</h1>
  <p class="sub">Placeholder build. The reader comes later.</p>
  <dl>
    <dt>Version</dt>
    <dd>{version}</dd>
    <dt>Platform</dt>
    <dd>{platform}</dd>
  </dl>
</main>
