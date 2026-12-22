import { format } from '@barbershop/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { imageUrl, upload, type Row } from '~/lib/api';
import { Button, Input, Select, Textarea, Toggle } from '.';

export type FieldDef = {
  name: string;
  label: string;
  type?: 'text' | 'money' | 'int' | 'select' | 'textarea' | 'toggle' | 'image' | 'datetime';
  required?: boolean;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  hint?: string;
  half?: boolean;
  disabled?: boolean;
};
const schemaFor = (f: FieldDef) => {
  switch (f.type) {
    case 'toggle':
      return z.boolean();
    case 'money':
      return z.string().refine((v) => format.parseMoney(v) !== null, 'Informe um valor como 45,00.');
    case 'int':
      return z
        .string()
        .refine(
          (v) => /^\d+$/.test(v) && Number(v) >= (f.min ?? 0) && Number(v) <= (f.max ?? 1_000_000),
          `Informe um número inteiro${f.min ? ` a partir de ${f.min}` : ''}.`,
        );
    default:
      return f.required
        ? z
            .string()
            .trim()
            .min(f.type === 'select' ? 1 : 2, f.type === 'select' ? 'Escolha uma opção.' : 'Preencha este campo.')
        : z.string();
  }
};
const toForm = (f: FieldDef, v: unknown) =>
  f.type === 'toggle'
    ? Boolean(v)
    : v === null || v === undefined
      ? ''
      : f.type === 'money'
        ? (Number(v) / 100).toFixed(2).replace('.', ',')
        : String(v);
const fromForm = (f: FieldDef, v: unknown) =>
  f.type === 'toggle'
    ? v
    : f.type === 'money'
      ? format.parseMoney(v as string)
      : f.type === 'int'
        ? Number(v)
        : typeof v === 'string' && v.trim() === ''
          ? f.type === 'textarea'
            ? ''
            : null
          : (v as string).trim();

/** Formulário gerado a partir da descrição dos campos, com validação Zod e conversão de valores. */
export function EntityForm({
  fields,
  initial,
  onSubmit,
  loading,
  action = 'Salvar',
}: {
  fields: FieldDef[];
  initial: Row;
  onSubmit: (values: Row) => void;
  loading: boolean;
  action?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const form = useForm<Row>({
    resolver: zodResolver(z.object(Object.fromEntries(fields.map((f) => [f.name, schemaFor(f)])))),
    defaultValues: Object.fromEntries(fields.map((f) => [f.name, toForm(f, initial[f.name])])),
  });
  const submit = form.handleSubmit((v) =>
    onSubmit(Object.fromEntries(fields.filter((f) => !f.disabled).map((f) => [f.name, fromForm(f, v[f.name])]))),
  );
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid grid-cols-2 gap-4">
      {fields.map((f) => (
        <div key={f.name} className={f.half ? 'col-span-2 sm:col-span-1' : 'col-span-2'}>
          <Controller
            control={form.control}
            name={f.name}
            render={({ field, fieldState: { error } }) => {
              const common = {
                label:
                  f.label + (f.required || f.type === 'toggle' || f.type === 'money' || f.type === 'int' ? '' : ' (opcional)'),
                hint: f.hint,
                error: error?.message,
                disabled: f.disabled,
              };
              const input = { ...field, value: field.value as string };
              if (f.type === 'toggle')
                return (
                  <Toggle
                    label={f.label}
                    hint={f.hint}
                    checked={field.value as boolean}
                    onChange={field.onChange}
                    disabled={f.disabled}
                  />
                );
              if (f.type === 'textarea') return <Textarea {...common} {...input} />;
              if (f.type === 'select')
                return (
                  <Select {...common} {...input}>
                    <option value="">{f.required ? 'Escolha' : 'Nenhum'}</option>
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                );
              if (f.type === 'image')
                return (
                  <div className="flex items-end gap-4">
                    {field.value ? (
                      <img
                        src={imageUrl(field.value as string)}
                        alt="Imagem atual"
                        className="size-16 rounded-[10px] object-cover"
                      />
                    ) : null}
                    <Input
                      label={common.label}
                      hint="JPG, PNG ou WebP de até 3 MB."
                      error={error?.message}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="flex-1"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploading(true);
                        upload('catalog', file)
                          .then(field.onChange, (err: Error) => form.setError(f.name, { message: err.message }))
                          .finally(() => setUploading(false));
                      }}
                    />
                  </div>
                );
              return (
                <Input
                  {...common}
                  {...input}
                  type={f.type === 'datetime' ? 'datetime-local' : 'text'}
                  inputMode={f.type === 'money' ? 'decimal' : f.type === 'int' ? 'numeric' : undefined}
                />
              );
            }}
          />
        </div>
      ))}
      <Button type="submit" kind="primary" loading={loading || uploading} className="col-span-2 mt-2">
        {action}
      </Button>
    </form>
  );
}
