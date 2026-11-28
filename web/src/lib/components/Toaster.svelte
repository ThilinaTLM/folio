<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Info from '@lucide/svelte/icons/info';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import X from '@lucide/svelte/icons/x';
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
      <Icon icon={CircleCheck} size="md" data-show="success" />
      <Icon icon={Info} size="md" data-show="info" />
      <Icon icon={TriangleAlert} size="md" data-show="warning" />
      <Icon icon={CircleAlert} size="md" data-show="error" />
      <Icon icon={LoaderCircle} size="md" data-show="loading" />
    </span>
    <div data-slot="toast-text">
      <ToastTitle />
      <ToastDescription />
    </div>
    <div data-slot="toast-actions">
      <ToastAction />
      <ToastClose aria-label="Dismiss"><Icon icon={X} size="sm" /></ToastClose>
    </div>
  </Toast>
</ToastRegion>
