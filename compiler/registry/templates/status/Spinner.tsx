// Template for: st.spinner
// Skill: skill-status
// FSD Layer: widgets
// React Target: NextUI Spinner wrapping children with loading overlay
// isLoading is wired to TanStack Query isFetching or Zustand loading flag

import React from 'react';
import { Spinner } from '@nextui-org/react';

interface SpinnerWrapperProps {
  // TODO: label from st.spinner(text) first positional argument
  label?: string;
  // TODO: isLoading wired by compiler to query.isFetching or store loading flag
  isLoading: boolean;
  children?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

export function SpinnerWrapper({
  label,
  isLoading,
  children,
  size = 'md',
}: SpinnerWrapperProps) {
  // Without children: standalone spinner (e.g., page-level loading)
  if (!children) {
    if (!isLoading) return null;
    return (
      <div className="flex items-center justify-center py-8">
        <Spinner label={label} color="primary" size={size} />
      </div>
    );
  }

  // With children: overlay spinner while content dims
  return (
    <div className="relative">
      <div className={isLoading ? 'opacity-40 pointer-events-none' : ''}>
        {children}
      </div>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner label={label} color="primary" size={size} />
        </div>
      )}
    </div>
  );
}
