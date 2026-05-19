// compiler/registry/templates/widgets/FeedbackRating.tsx
// Template for: st.feedback
// Skill: skill-widgets
// FSD Layer: features
// React Target: Custom star/thumbs rating + RHF useController

import { useController, type Control } from 'react-hook-form';
import { StarIcon as StarOutline, HandThumbUpIcon as ThumbUpOutline, HandThumbDownIcon as ThumbDownOutline } from '@heroicons/react/24/outline';
import { StarIcon as StarSolid, HandThumbUpIcon as ThumbUpSolid, HandThumbDownIcon as ThumbDownSolid } from '@heroicons/react/24/solid';

export type FeedbackVariant = 'stars' | 'faces' | 'thumbs';

export interface FeedbackRatingProps {
  name: string;
  control?: Control<any>;
  label?: string;
  variant?: FeedbackVariant;
  helpText?: string;
  disabled?: boolean;
  defaultValue?: number | null;
}

export function FeedbackRating({
  name,
  control,
  label,
  variant = 'stars',
  helpText,
  disabled,
  defaultValue = null,
}: FeedbackRatingProps) {
  const { field, fieldState } = useController({ name, control, defaultValue });
  const value: number | null = field.value ?? null;

  if (variant === 'thumbs') {
    return (
      <div className="flex flex-col gap-1">
        {label && <span className="text-sm">{label}</span>}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => field.onChange(value === 1 ? null : 1)}
            aria-label="Thumbs up"
          >
            {value === 1 ? <ThumbUpSolid className="h-6 w-6 text-success" /> : <ThumbUpOutline className="h-6 w-6" />}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => field.onChange(value === 0 ? null : 0)}
            aria-label="Thumbs down"
          >
            {value === 0 ? <ThumbDownSolid className="h-6 w-6 text-danger" /> : <ThumbDownOutline className="h-6 w-6" />}
          </button>
        </div>
        {fieldState.error && <span className="text-xs text-danger">{fieldState.error.message}</span>}
      </div>
    );
  }

  // stars (1..5) — faces variant reuses same indices with emoji map (TODO)
  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-sm">{label}</span>}
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => field.onChange(value === n ? null : n)}
            aria-label={`${n} star${n === 1 ? '' : 's'}`}
          >
            {value != null && n <= value
              ? <StarSolid className="h-6 w-6 text-warning" />
              : <StarOutline className="h-6 w-6" />}
          </button>
        ))}
      </div>
      {helpText && !fieldState.error && <span className="text-xs text-default-500">{helpText}</span>}
      {fieldState.error && <span className="text-xs text-danger">{fieldState.error.message}</span>}
    </div>
  );
}
