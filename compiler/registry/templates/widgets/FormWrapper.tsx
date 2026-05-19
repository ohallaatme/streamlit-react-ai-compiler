// compiler/registry/templates/widgets/FormWrapper.tsx
// Template for: st.form
// Skill: skill-widgets
// FSD Layer: features
// React Target: React Hook Form FormProvider wrapping all child widgets

import { FormProvider, useForm, type SubmitHandler, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';

export interface FormWrapperProps<TSchema extends z.ZodTypeAny> {
  schema: TSchema;
  defaultValues?: DefaultValues<z.infer<TSchema>>;
  onSubmit: SubmitHandler<z.infer<TSchema>>;
  clearOnSubmit?: boolean;
  enterToSubmit?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function FormWrapper<TSchema extends z.ZodTypeAny>({
  schema,
  defaultValues,
  onSubmit,
  clearOnSubmit = false,
  enterToSubmit = true,
  className,
  children,
}: FormWrapperProps<TSchema>) {
  type Values = z.infer<TSchema>;

  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: 'onBlur',
  });

  const handleSubmit: SubmitHandler<Values> = async (values) => {
    await onSubmit(values);
    if (clearOnSubmit) methods.reset(defaultValues);
  };

  return (
    <FormProvider {...methods}>
      <form
        onSubmit={methods.handleSubmit(handleSubmit)}
        onKeyDown={(e) => {
          if (!enterToSubmit && e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
            e.preventDefault();
          }
        }}
        className={className ?? 'space-y-4'}
        noValidate
      >
        {children}
      </form>
    </FormProvider>
  );
}
