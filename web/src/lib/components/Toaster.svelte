<script lang="ts">
  import { Alert, Close, Info, Loader, Success, Warning } from '#lib/icons/index.ts';
  import {
    Toast,
    ToastAction,
    ToastClose,
    ToastDescription,
    ToastRegion,
    ToastTitle,
  } from '@ui-sdk/svelte/toast';
  import Icon from './Icon.svelte';
</script>

<!-- Mount once in the root layout. Fire toasts with `toast()` from '@ui-sdk/svelte/toast'.
  Action button: `toast('Moved to trash', { action: { label: 'Undo', onAction: () => undo() } })` (or `href` for a link). -->
<ToastRegion>
  <Toast>
    <span data-slot="toast-icon" aria-hidden="true">
      <Icon icon={Success} size="md" data-show="success" />
      <Icon icon={Info} size="md" data-show="info" />
      <Icon icon={Warning} size="md" data-show="warning" />
      <Icon icon={Alert} size="md" data-show="error" />
      <Icon icon={Loader} size="md" data-show="loading" />
    </span>
    <div data-slot="toast-text">
      <ToastTitle />
      <ToastDescription />
    </div>
    <div data-slot="toast-actions">
      <ToastAction />
      <ToastClose aria-label="Dismiss"><Icon icon={Close} size="sm" /></ToastClose>
    </div>
  </Toast>
</ToastRegion>
