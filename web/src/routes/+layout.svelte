<script lang="ts">
  import '#lib/styles/base.css';
  import '#lib/styles/fonts.css';
  import '#lib/styles/tokens.css';
  import '#lib/styles/components.css';
  import { Preferences } from '@ui-sdk/svelte/preferences';
  import Toaster from '#lib/components/Toaster.svelte';
  import { colorScheme } from '#lib/preferences.ts';

  let { children } = $props();
</script>

<!-- Global only: styles, the color scheme and the toast region. Each area brings its own chrome
     (the app shell in (app)/, the docs header in design/). -->
<Preferences preferences={[colorScheme]}>
  {@render children()}
  <Toaster />
</Preferences>
