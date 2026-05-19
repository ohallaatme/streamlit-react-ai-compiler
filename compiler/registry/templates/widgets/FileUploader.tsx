// compiler/registry/templates/widgets/FileUploader.tsx
// Template for: st.file_uploader
// Skill: skill-widgets
// FSD Layer: features
// React Target: react-dropzone + RHF useController

import { useDropzone, type Accept } from 'react-dropzone';
import { useController, type Control } from 'react-hook-form';

export interface FileUploaderProps {
  name: string;
  control?: Control<any>;
  label?: string;
  accept?: Accept;
  multiple?: boolean;
  maxSize?: number; // bytes
  helpText?: string;
  disabled?: boolean;
}

export function FileUploader({
  name,
  control,
  label,
  accept,
  multiple = false,
  maxSize,
  helpText,
  disabled,
}: FileUploaderProps) {
  const { field, fieldState } = useController({
    name,
    control,
    defaultValue: multiple ? [] : null,
  });

  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({
    accept,
    multiple,
    maxSize,
    disabled,
    onDrop: (files) => field.onChange(multiple ? files : (files[0] ?? null)),
  });

  const filesLabel = multiple
    ? Array.isArray(field.value) && field.value.length > 0
      ? `${field.value.length} file(s) selected`
      : null
    : field.value
      ? (field.value as File).name
      : null;

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-sm">{label}</span>}
      <div
        {...getRootProps()}
        className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
          isDragActive ? 'border-primary bg-primary/5' : 'border-default-200'
        } ${disabled ? 'opacity-50' : 'cursor-pointer hover:bg-default-50'}`}
      >
        <input {...getInputProps()} name={field.name} ref={field.ref} />
        <p className="text-sm">
          {isDragActive ? 'Drop files here…' : 'Drag files here or click to browse'}
        </p>
        {filesLabel && (
          <p className="mt-2 text-xs text-default-500">{filesLabel}</p>
        )}
      </div>
      {helpText && !fieldState.error && fileRejections.length === 0 && (
        <span className="text-xs text-default-500">{helpText}</span>
      )}
      {fileRejections.length > 0 && (
        <span className="text-xs text-danger">
          {fileRejections[0].errors[0]?.message}
        </span>
      )}
      {fieldState.error && (
        <span className="text-xs text-danger">{fieldState.error.message}</span>
      )}
    </div>
  );
}
