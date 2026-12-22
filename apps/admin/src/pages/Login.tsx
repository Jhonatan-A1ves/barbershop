import { useState, type FormEvent, type ReactNode } from 'react';
import { Mark } from '~/Mark';
import { isConfigured, supabase } from '~/lib/api';
import { Button, Input } from '~/ui';

const Frame = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
    <div aria-hidden className="relative hidden overflow-hidden border-r bg-surface lg:block">
      {/* O pente em escala de vitrine: dez dentes, dez cortes. */}
      <div className="absolute inset-x-[12%] top-0 flex h-[62%] gap-[1.6%]">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className="flex-1 rounded-b-[14px]"
            style={{ background: i < 7 ? 'var(--c-gold)' : 'var(--c-elevated)' }}
          />
        ))}
      </div>
      <p className="absolute bottom-12 left-[12%] max-w-sm text-4xl leading-[1.1] font-extrabold tracking-tight">
        Dez cortes pagos, o próximo é por conta da casa.
      </p>
    </div>
    <div className="grid place-items-center px-5 py-10">
      <div className="w-full max-w-sm">
        <Mark className="mb-8 h-7" />
        <h1 className="text-[26px] font-extrabold tracking-tight">{title}</h1>
        <p className="mt-1 mb-6 text-muted">{text}</p>
        {children}
      </div>
    </div>
  </main>
);

export function Login({ denied }: { denied: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(undefined);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error)
      setMessage(
        error.code === 'invalid_credentials'
          ? 'E-mail ou senha incorretos.'
          : 'Não foi possível entrar. Verifique a conexão e tente de novo.',
      );
    setBusy(false);
  };
  const reset = async () => {
    if (!email.includes('@')) return setMessage('Digite seu e-mail acima para receber o link.');
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/definir-senha` });
    setMessage('Se houver uma conta com este e-mail, o link chega em instantes.');
  };
  if (denied)
    return (
      <Frame title="Acesso não liberado" text="Esta conta não pertence à equipe ou foi desativada. Fale com um administrador.">
        <Button onClick={() => void supabase.auth.signOut()}>Entrar com outra conta</Button>
      </Frame>
    );
  return (
    <Frame title="Painel da equipe" text="Entre com o e-mail cadastrado pelo administrador.">
      {!isConfigured ? <p className="mb-4 text-warn">O painel ainda não está ligado ao servidor. Rode npm run setup.</p> : null}
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <Input
          label="E-mail"
          type="email"
          autoComplete="username"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label="Senha"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {message ? (
          <p role="alert" className="text-warn">
            {message}
          </p>
        ) : null}
        <Button type="submit" kind="primary" loading={busy}>
          Entrar
        </Button>
        <Button kind="ghost" onClick={() => void reset()}>
          Esqueci minha senha
        </Button>
      </form>
    </Frame>
  );
}

export function SetPassword() {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const strong = password.length >= 10 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMessage('O link expirou ou já foi usado. Peça um novo ao administrador.');
    location.assign('/');
  };
  return (
    <Frame title="Crie sua senha" text="Ela será usada para entrar no painel.">
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <Input
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Ao menos 10 caracteres, com maiúscula, minúscula e número."
        />
        {message ? (
          <p role="alert" className="text-bad">
            {message}
          </p>
        ) : null}
        <Button type="submit" kind="primary" loading={busy} disabled={!strong}>
          Salvar e entrar
        </Button>
      </form>
    </Frame>
  );
}
