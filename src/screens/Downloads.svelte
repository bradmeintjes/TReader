<script lang="ts">
  import ScreenHeader from '../components/ScreenHeader.svelte'
</script>

<div class="screen downloads">
  <ScreenHeader title="Downloads" />
  <p class="empty muted">Nothing downloading.</p>
</div>

<style>
  .downloads {
    gap: 12px;
  }
  .empty {
    margin: 40px 0 0;
    text-align: center;
    font-size: 14px;
  }
</style>
