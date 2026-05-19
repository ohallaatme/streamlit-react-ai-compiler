// compiler/registry/templates/data/MetricCard.tsx
// Template for: st.metric
// Skill: skill-data
// FSD Layer: widgets
// React Target: Custom KPI card + Framer Motion count-up animation

import { motion, useMotionValue, useTransform, animate } from 'framer-motion';
import { useEffect } from 'react';
import { ArrowUpIcon, ArrowDownIcon } from '@heroicons/react/24/solid';

export interface MetricCardProps {
  label: string;
  value: string | number;
  delta?: string | number;
  deltaColor?: 'normal' | 'inverse' | 'off';
  helpText?: string;
  border?: boolean;
}

export function MetricCard({
  label,
  value,
  delta,
  deltaColor = 'normal',
  helpText,
  border = true,
}: MetricCardProps) {
  const count = useMotionValue(0);
  const rounded = useTransform(count, (v) =>
    typeof value === 'number' ? Math.round(v).toLocaleString() : value,
  );

  useEffect(() => {
    if (typeof value === 'number') {
      const controls = animate(count, value, { duration: 0.8, ease: 'easeOut' });
      return () => controls.stop();
    }
  }, [value, count]);

  const isPositive =
    typeof delta === 'number'
      ? delta >= 0
      : typeof delta === 'string'
        ? delta.trim().startsWith('+') || (!delta.startsWith('-') && delta.length > 0)
        : false;

  const deltaClass =
    deltaColor === 'off'
      ? 'text-default-500'
      : deltaColor === 'inverse'
        ? isPositive
          ? 'text-danger'
          : 'text-success'
        : isPositive
          ? 'text-success'
          : 'text-danger';

  return (
    <div
      className={`rounded-xl bg-content1 p-4 shadow-sm ${border ? 'border border-default-200' : ''}`}
      title={helpText}
    >
      <div className="text-sm text-default-500">{label}</div>
      <motion.div className="mt-1 text-3xl font-semibold tabular-nums">
        {rounded}
      </motion.div>
      {delta != null && (
        <div className={`mt-1 flex items-center gap-1 text-sm ${deltaClass}`}>
          {isPositive ? (
            <ArrowUpIcon className="h-4 w-4" />
          ) : (
            <ArrowDownIcon className="h-4 w-4" />
          )}
          <span>{delta}</span>
        </div>
      )}
    </div>
  );
}
