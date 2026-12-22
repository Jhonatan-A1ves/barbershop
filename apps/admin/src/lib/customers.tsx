import { digits, maskCpf, maskDate, maskPhone, parseBirthDate, signupSchema } from '@barbershop/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { rpc, useAction } from '~/lib/api';
import { useAuth } from '~/lib/auth';
import { Button, Dialog, Input, Toggle } from '~/ui';

export type CustomerHit = {
  id: string;
  full_name: string;
  cpf_masked: string;
  phone_masked: string | null;
  phone_verified: boolean;
  status: string;
  balance: number;
  last_visit: string | null;
  visits: number;
  created_at: string;
  total: number;
};

const schema = signupSchema.omit({ terms: true }).extend({ verified: z.boolean() });

export function NewCustomerDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string, name: string) => void;
}) {
  const { can } = useAuth();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', cpf: '', phone: '', birth: '', verified: false },
  });
  const create = useAction(
    (v: { name: string; cpf: string; phone: string; birth: string; verified: boolean }) =>
      rpc<string>('create_customer', {
        p_name: v.name,
        p_cpf: digits(v.cpf),
        p_phone: digits(v.phone),
        p_birth_date: v.birth ? parseBirthDate(v.birth) : null,
        p_verified: v.verified,
      }),
    'Cliente cadastrado',
  );
  const close = () => (form.reset(), onClose());
  const field = (name: 'name' | 'cpf' | 'phone' | 'birth', label: string, mask?: (v: string) => string) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field: f, fieldState }) => (
        <Input
          label={label}
          {...f}
          inputMode={mask ? 'numeric' : undefined}
          onChange={(e) => f.onChange(mask ? mask(e.target.value) : e.target.value)}
          error={fieldState.error?.message}
        />
      )}
    />
  );
  return (
    <Dialog open={open} onClose={close} title="Novo cliente">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) =>
          void form.handleSubmit((v) => create.mutate(v, { onSuccess: (id) => (onCreated?.(id, v.name), close()) }))(e)
        }
      >
        {field('name', 'Nome completo')}
        {field('cpf', 'CPF', maskCpf)}
        {field('phone', 'Celular com WhatsApp', maskPhone)}
        {field('birth', 'Nascimento (opcional)', maskDate)}
        {can('customers.verify') ? (
          <Controller
            control={form.control}
            name="verified"
            render={({ field: f }) => (
              <Toggle
                label="Documento e telefone conferidos"
                hint="Libera o login pelo aplicativo agora."
                checked={f.value}
                onChange={f.onChange}
              />
            )}
          />
        ) : null}
        <Button type="submit" kind="primary" loading={create.isPending}>
          Cadastrar cliente
        </Button>
      </form>
    </Dialog>
  );
}
