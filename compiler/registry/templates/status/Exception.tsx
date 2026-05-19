// Template for: st.exception
// Skill: skill-status
// FSD Layer: widgets
// React Target: Formatted error card (always persistent) + React Error Boundary
// st.exception always renders persistently — never as a Sonner toast.

import React from 'react';
import { Card, CardBody, Accordion, AccordionItem, Chip } from '@nextui-org/react';

// --- ExceptionCard ---
// Renders a caught Error object as a formatted, collapsible card.

interface ExceptionCardProps {
  // TODO: error from st.exception(e) argument — compiler resolves the variable
  error: Error | unknown;
  // TODO: title overrides the error name when st.exception is used with a custom label
  title?: string;
}

function normalise(e: unknown): { name: string; message: string; stack?: string } {
  if (e instanceof Error) return { name: e.name, message: e.message, stack: e.stack };
  return { name: 'Exception', message: String(e) };
}

export function ExceptionCard({ error, title }: ExceptionCardProps) {
  const { name, message, stack } = normalise(error);
  const displayName = title ?? name;

  return (
    <Card className="border border-danger-200 bg-danger-50 dark:bg-danger-900/20 my-2">
      <CardBody className="gap-2">
        <div className="flex items-center gap-2">
          <Chip color="danger" variant="flat" size="sm">{displayName}</Chip>
          <p className="font-mono text-sm text-danger-700 dark:text-danger-300">
            {message}
          </p>
        </div>
        {stack && (
          <Accordion className="px-0">
            <AccordionItem key="traceback" title={<span className="text-xs text-default-500">Traceback</span>}>
              <pre className="font-mono text-xs whitespace-pre-wrap text-default-600 leading-relaxed">
                {stack}
              </pre>
            </AccordionItem>
          </Accordion>
        )}
      </CardBody>
    </Card>
  );
}

// --- ExceptionBoundary ---
// Class component that catches render-time errors and displays ExceptionCard.
// Wrap any subtree that may throw with <ExceptionBoundary>.

interface BoundaryState { hasError: boolean; error: unknown }

export class ExceptionBoundary extends React.Component<
  { children: React.ReactNode; fallbackTitle?: string },
  BoundaryState
> {
  constructor(props: ExceptionBoundary['props']) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    // TODO: send to error reporting service (e.g., Sentry) when configured
    console.error('[ExceptionBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <ExceptionCard
          error={this.state.error}
          title={this.props.fallbackTitle}
        />
      );
    }
    return this.props.children;
  }
}
