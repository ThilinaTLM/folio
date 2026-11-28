import AlignLeft from '@lucide/svelte/icons/align-left';
import Calendar from '@lucide/svelte/icons/calendar';
import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
import CircleDot from '@lucide/svelte/icons/circle-dot';
import Hash from '@lucide/svelte/icons/hash';
import Mail from '@lucide/svelte/icons/mail';
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
import SquareCheck from '@lucide/svelte/icons/square-check';
import Star from '@lucide/svelte/icons/star';
import ToggleLeft from '@lucide/svelte/icons/toggle-left';
import Type from '@lucide/svelte/icons/type';
import type { IconComponent } from '#lib/components/index.ts';
import type { QuestionType } from './schema.ts';

export const TYPE_ICON: Record<QuestionType, IconComponent> = {
  short_text: Type,
  long_text: AlignLeft,
  email: Mail,
  number: Hash,
  date: Calendar,
  single_choice: CircleDot,
  multi_choice: SquareCheck,
  dropdown: ChevronsUpDown,
  rating: Star,
  scale: SlidersHorizontal,
  yes_no: ToggleLeft,
};
