---
name: skill-widgets
version: 1.0
model: opus-4-7
elements: [st.button, st.link_button, st.download_button, st.form_submit_button, st.menu_button, st.checkbox, st.toggle, st.radio, st.selectbox, st.multiselect, st.pills, st.segmented_control, st.feedback, st.slider, st.select_slider, st.text_input, st.number_input, st.text_area, st.date_input, st.datetime_input, st.time_input, st.color_picker, st.file_uploader, st.form]
fsd_layer: features
registry_slice: compiler/registry/by-skill/skill-widgets.json
---

## Purpose

Convert all 24 Streamlit input widgets and form/button elements into accessible React components in `react-app/src/features/` (controlled inputs and forms) and `react-app/src/shared/ui/` (low-level button primitives). Every interactive input is wired through **React Hook Form** with **Zod** validation; date/time pickers and radio groups use **React Aria** primitives for WCAG 2.1 AA compliance; the visual layer is **NextUI**.

The compiler emits Zod schemas from widget props (`min_value`, `max_value`, `max_chars`, `options`) and a `FormProvider` wrapper whenever `st.form` appears. Widgets outside an `st.form` get an implicit `useForm` scope owned by the page composer.

## Input — Build Plan Section

```json
{
  "skill": "skill-widgets",
  "components": [
    {
      "id": "signup_form",
      "element": "st.form",
      "template": "widgets/FormWrapper.tsx",
      "outputPath": "react-app/src/features/SignupForm/SignupForm.tsx",
      "children": [
        { "id": "name", "element": "st.text_input", "props": { "label": "Name", "max_chars": 80 } },
        { "id": "age",  "element": "st.number_input", "props": { "label": "Age", "min_value": 13, "max_value": 120 } },
        { "id": "agree", "element": "st.checkbox", "props": { "label": "Accept terms" } },
        { "id": "submit", "element": "st.form_submit_button", "props": { "label": "Sign up" } }
      ]
    }
  ],
  "sharedContext": {
    "rhf_pattern": "useController hook for all controlled inputs",
    "zod_types": "string→z.string(), number→z.number(), date→z.date(), bool→z.boolean()",
    "aria": "React Aria DatePicker/TimeField for date/time inputs, RadioGroup for radio",
    "form_wrapper": "st.form → React Hook Form FormProvider wraps all child widgets"
  }
}
```

## Conversion Patterns

### Universal RHF `useController` pattern

Every controlled widget follows this exact shape so the Composer can drop it into any `FormProvider` without rewiring:

```typescript
import { useController, type Control } from 'react-hook-form';
import { Input } from '@nextui-org/react';

interface TextInputWidgetProps {
  name: string;
  control: Control<any>;
  label?: string;
  placeholder?: string;
  maxChars?: number;
  disabled?: boolean;
}

export function TextInputWidget({ name, control, label, placeholder, maxChars, disabled }: TextInputWidgetProps) {
  const { field, fieldState } = useController({ name, control });
  return (
    <Input
      {...field}
      label={label}
      placeholder={placeholder}
      maxLength={maxChars}
      isDisabled={disabled}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
    />
  );
}
```

When `control` is not passed explicitly, fall back to `useFormContext()` from RHF so widgets nested inside `<FormProvider>` auto-wire.

### Zod schema generation per widget

The converter walks the build-plan children and emits a single `formSchema` Zod object:

```typescript
import { z } from 'zod';

const formSchema = z.object({
  name:    z.string().min(1, 'Required').max(80),       // st.text_input(max_chars=80)
  age:     z.number().int().min(13).max(120),           // st.number_input(min_value=13, max_value=120)
  agree:   z.boolean().refine(v => v, 'Must accept'),   // st.checkbox(label="Accept terms")
  topics:  z.array(z.string()).min(1),                  // st.multiselect
  signup:  z.date(),                                    // st.date_input
  color:   z.string().regex(/^#[0-9a-f]{6}$/i),         // st.color_picker
  rating:  z.number().min(1).max(5),                    // st.feedback (stars)
});
type FormValues = z.infer<typeof formSchema>;
```

Streamlit prop → Zod refinement mapping:

| Streamlit prop | Zod refinement |
|---|---|
| `min_value` (number/date) | `.min(min_value)` |
| `max_value` (number/date) | `.max(max_value)` |
| `max_chars` | `.max(max_chars)` |
| `options` (selectbox/radio) | `z.enum([...options])` |
| `step` (number) | `.multipleOf(step)` |
| required (default) | no `.optional()` |
| `disabled` | runtime only — not a Zod constraint |

### st.form → FormProvider wrapper

```typescript
import { useForm, FormProvider, SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

interface FormWrapperProps<T extends Record<string, unknown>> {
  schema: z.ZodSchema<T>;
  defaultValues?: Partial<T>;
  onSubmit: SubmitHandler<T>;
  children: React.ReactNode;
}

export function FormWrapper<T extends Record<string, unknown>>({ schema, defaultValues, onSubmit, children }: FormWrapperProps<T>) {
  const methods = useForm<T>({ resolver: zodResolver(schema), defaultValues: defaultValues as any });
  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)} className="space-y-4">
        {children}
      </form>
    </FormProvider>
  );
}
```

`st.form_submit_button` compiles to `<Button type="submit">` and reads `methods.formState.isSubmitting` from context for the loading state.

### Buttons

- `st.button` → `<Button onPress={onClick}>` (NextUI). `type` prop maps to `color`: `primary`, `secondary`, `tertiary` → NextUI variants.
- `st.link_button` → if URL is internal, `<Link to={url}>` from TanStack Router; if external, `<Button as="a" href={url} target="_blank" rel="noreferrer">`.
- `st.download_button` → captures `data` prop, builds a Blob, calls `URL.createObjectURL`, triggers a hidden anchor click.
- `st.menu_button` → NextUI `<Dropdown>` + `<DropdownTrigger>` + `<DropdownMenu>` from `options` array.

```typescript
function DownloadButtonWidget({ label, data, fileName, mime = 'text/plain' }: { label: string; data: BlobPart; fileName: string; mime?: string }) {
  const onPress = () => {
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
    a.click();
    URL.revokeObjectURL(url);
  };
  return <Button onPress={onPress}>{label}</Button>;
}
```

### Boolean inputs

- `st.checkbox` → NextUI `<Checkbox isSelected={field.value} onValueChange={field.onChange}>`.
- `st.toggle` → NextUI `<Switch isSelected={field.value} onValueChange={field.onChange}>`.

### Choice inputs

- `st.radio` → NextUI `<RadioGroup>` + `<Radio>` (built on React Aria `useRadioGroup`).
- `st.selectbox` → NextUI `<Select selectionMode="single">`.
- `st.multiselect` → NextUI `<Select selectionMode="multiple">` — `field.value: string[]`.
- `st.pills` → NextUI `<ButtonGroup>` with toggle state, multi-select via `Set<string>`.
- `st.segmented_control` → NextUI `<Tabs variant="solid" classNames={{ tabList: 'rounded-lg' }}>`.
- `st.feedback` → custom star/thumbs row, `value: 1..5` or `value: -1 | 0 | 1`.

### Numeric inputs

- `st.slider` → NextUI `<Slider minValue maxValue step value={field.value} onChange={field.onChange}>`.
- `st.select_slider` → NextUI `<Slider>` with `marks={options.map((o,i)=>({value:i,label:o}))}` and `step={1}`.
- `st.number_input` → NextUI `<Input type="number" min max step>` wired to `field.onChange(Number(e.target.value))`.

### Text inputs

- `st.text_input` → NextUI `<Input type={password ? 'password' : 'text'}>`.
- `st.text_area` → NextUI `<Textarea minRows maxRows>`.

### Date / time / color (React Aria)

```typescript
import { DatePicker } from '@nextui-org/react'; // NextUI re-exports React Aria DatePicker
import { parseDate, parseDateTime, parseTime, type DateValue } from '@internationalized/date';

export function DateInputWidget({ name, control, label, min, max }: { name: string; control: Control<any>; label?: string; min?: string; max?: string }) {
  const { field, fieldState } = useController({ name, control });
  return (
    <DatePicker
      label={label}
      value={field.value ? parseDate(field.value) : null}
      onChange={(v: DateValue | null) => field.onChange(v?.toString() ?? null)}
      minValue={min ? parseDate(min) : undefined}
      maxValue={max ? parseDate(max) : undefined}
      isInvalid={!!fieldState.error}
      errorMessage={fieldState.error?.message}
    />
  );
}
```

- `st.datetime_input` → React Aria `<DatePicker granularity="minute">` (composite date + time).
- `st.time_input` → React Aria `<TimeField>` via `@react-aria/datepicker`.
- `st.color_picker` → `react-colorful` `<HexColorPicker>` inside a NextUI `<Popover>` trigger.

### File uploader

```typescript
import { useDropzone, type Accept } from 'react-dropzone';

export function FileUploaderWidget({ name, control, accept, multiple, maxSize }: { name: string; control: Control<any>; accept?: Accept; multiple?: boolean; maxSize?: number }) {
  const { field, fieldState } = useController({ name, control });
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept, multiple, maxSize,
    onDrop: files => field.onChange(multiple ? files : files[0] ?? null),
  });
  return (
    <div {...getRootProps()} className={`rounded-lg border-2 border-dashed p-6 text-center ${isDragActive ? 'border-primary' : 'border-default-200'}`}>
      <input {...getInputProps()} />
      <p>{isDragActive ? 'Drop here…' : 'Drag files or click to browse'}</p>
      {fieldState.error && <p className="mt-2 text-sm text-danger">{fieldState.error.message}</p>}
    </div>
  );
}
```

Streamlit `type` prop → `accept` object: `type=['png','jpg']` → `{ 'image/*': ['.png', '.jpg'] }`.

## Output — File Writing

For each component:

1. Read the template at `compiler/registry/templates/widgets/{template}`.
2. Generate the Zod schema slice for the widget and merge into the parent form's `formSchema` object (when inside `st.form`).
3. Write the component to `react-app/src/features/<FormName>/<WidgetName>.tsx` (form children) or `react-app/src/shared/ui/<Widget>/<Widget>.tsx` (standalone buttons).
4. For each `st.form`, emit `react-app/src/features/<FormName>/schema.ts` containing the merged Zod schema and inferred `FormValues` type.
5. Co-locate `index.ts` barrels. Never reach outside the feature folder for sibling imports.

## Hook Signal

```json
{"skill":"skill-widgets","component":"signup_form","status":"ok","outputPath":"react-app/src/features/SignupForm/SignupForm.tsx","childWidgets":4,"zodSchemaPath":"react-app/src/features/SignupForm/schema.ts","ts":"2026-05-18T10:24:01Z"}
```

Written to `compiler/orchestrator/.signals/skill-widgets.jsonl`. The Composer waits on `status:"ok"` for every form before wiring it into a page.

## Gemini Review Trigger

Request a Gemini review when:

- Any widget uses a regex `format` or custom validator the converter could not derive deterministically from Streamlit props.
- A form contains `st.file_uploader` with `accept_multiple_files=True` AND a `maxSize` constraint (mutation correctness + memory ceiling).
- A widget's `on_change` Streamlit callback referenced a Python function the Analyzer marked `unresolved` — Gemini must verify the generated handler stub is a safe no-op.
- The form has > 12 fields (cognitive load on schema correctness; Gemini double-checks the Zod schema against the field set).
- `st.color_picker` is used inside a multi-step form (popover dismissal vs. form submit interactions).

Block Phase 4 (Compose) until Gemini returns `approved: true` for flagged forms.
