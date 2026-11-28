<script lang="ts">
  import {
    Slider as UiSlider,
    SliderControl,
    SliderIndicator,
    SliderThumb,
    SliderTrack,
    SliderValue,
  } from '@ui-sdk/svelte/slider';
  import { FieldLabel } from '@ui-sdk/svelte/field';
  import Field from './Field.svelte';

  let {
    label,
    value = $bindable(50),
    min = 0,
    max = 100,
    step = 1,
    disabled = false,
    name,
  }: {
    label: string;
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    name?: string;
  } = $props();
</script>

<Field {name} {disabled}>
  <UiSlider bind:value {min} {max} {step}>
    <div data-slot="slider-head">
      <FieldLabel>{label}</FieldLabel>
      <SliderValue />
    </div>
    <SliderControl>
      <SliderTrack>
        <SliderIndicator />
        <SliderThumb />
      </SliderTrack>
    </SliderControl>
  </UiSlider>
</Field>
