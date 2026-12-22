import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { problemaSenha, SENHA_MINIMO } from '@/lib/seguranca';
import { store } from '@/store';
import { Botao, Campo, Entrada, Selecao } from '@/components/ui';
import { codigoDe, empresasLembradas, lembrarEmpresa, loginDe, RE_CODIGO, RE_LOGIN } from '@/lib/identificadores';

export function TelaMarca({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-marca p-4">
      <div className="w-full max-w-md rounded-card bg-white p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="text-3xl font-bold text-primary">Gestor</div>
          <p className="text-sm text-texto-sec">Estratégia, KPIs e planos num só lugar</p>
        </div>
        {children}
        {store.modo === 'local' && (
          <p className="mt-6 rounded-lg bg-lavanda px-3 py-2 text-center text-xs text-primary">
            Modo demonstração: os dados ficam só neste navegador.
          </p>
        )}
      </div>
    </div>
  );
}

export function Login() {
  const lembradas = empresasLembradas();
  const [empresa, setEmpresa] = useState(lembradas[0]?.codigo ?? '');
  const [outra, setOutra] = useState(!lembradas.length);
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navegar = useNavigate();
  const inatividade = (useLocation().state as { motivo?: string } | null)?.motivo === 'inatividade';

  const entrar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setEnviando(true);
    try {
      await store.entrar({ empresa, usuario, senha });
      const [emp] = await store.listar('empresas');
      if (emp) lembrarEmpresa({ codigo: emp.codigo, nome: emp.nome });
      navegar('/');
    } catch (err) { setErro((err as Error).message); }
    finally { setEnviando(false); }
  };

  return (
    <TelaMarca>
      <form onSubmit={entrar} className="space-y-4">
        {inatividade && <p className="rounded-lg bg-lavanda px-3 py-2 text-sm text-primary">Por segurança, sua sessão foi encerrada após um tempo sem uso.</p>}
        <Campo rotulo="Empresa">
          {!outra ? (
            <Selecao value={empresa} onChange={(e) => { if (e.target.value === '__outra') { setOutra(true); setEmpresa(''); } else setEmpresa(e.target.value); }}>
              {lembradas.map((l) => <option key={l.codigo} value={l.codigo}>{l.nome} ({l.codigo})</option>)}
              <option value="__outra">Outra empresa…</option>
            </Selecao>
          ) : (
            <Entrada required autoFocus autoComplete="organization" placeholder="Código da empresa (ex.: minha-empresa)" value={empresa}
              onChange={(e) => setEmpresa(e.target.value.toLowerCase().replace(/\s+/g, '-'))} />
          )}
        </Campo>
        {outra && lembradas.length > 0 && (
          <button type="button" className="-mt-2 text-xs text-primary hover:underline" onClick={() => { setOutra(false); setEmpresa(lembradas[0].codigo); }}>Escolher uma empresa salva</button>
        )}
        <Campo rotulo="Usuário"><Entrada required autoComplete="username" placeholder="Seu usuário ou e-mail" value={usuario} onChange={(e) => setUsuario(e.target.value)} /></Campo>
        <Campo rotulo="Senha"><Entrada type="password" required autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        {erro && <p className="text-sm text-farol-vermelho">{erro}</p>}
        <Botao type="submit" disabled={enviando || !empresa} className="w-full justify-center">{enviando ? 'Entrando…' : 'Entrar'}</Botao>
        <div className="flex justify-between text-sm">
          <Link to="/esqueci-senha" className="text-primary hover:underline">Esqueci minha senha</Link>
          <Link to="/criar-conta" className="font-medium text-roxo hover:underline">Cadastrar empresa</Link>
        </div>
        <p className="text-center text-xs text-texto-sec">O código da empresa é informado pelo administrador. Os dados de cada empresa ficam isolados.</p>
      </form>
    </TelaMarca>
  );
}

export function CriarConta() {
  const [f, setF] = useState({ empresa: '', codigo: '', nome: '', login: '', email: '', senha: '' });
  const [editou, setEditou] = useState({ codigo: false, login: false });
  const [erro, setErro] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const navegar = useNavigate();
  const criar = async (e: FormEvent) => {
    e.preventDefault(); setErro('');
    if (!RE_CODIGO.test(f.codigo)) return setErro('Código da empresa: de 3 a 30 letras minúsculas, números ou hífen.');
    if (!RE_LOGIN.test(f.login)) return setErro('Usuário: letras minúsculas, números, ponto, hífen ou sublinhado.');
    const problema = problemaSenha(f.senha, f.email);
    if (problema) return setErro(problema);
    try {
      const r = await store.criarConta(f);
      lembrarEmpresa({ codigo: f.codigo, nome: f.empresa });
      if (r === 'confirmar_email') setConfirmar(true); else navegar('/primeiros-passos');
    } catch (err) { setErro((err as Error).message); }
  };
  if (confirmar) {
    return (
      <TelaMarca>
        <p className="text-center text-sm">Enviamos um link de confirmação para <b>{f.email}</b>. Abra o e-mail e clique no link para começar a usar o Gestor.</p>
        <p className="mt-3 text-center text-sm">Para entrar depois: empresa <b>{f.codigo}</b>, usuário <b>{f.login}</b>.</p>
        <p className="mt-4 text-center text-sm"><Link to="/login" className="text-primary hover:underline">Voltar ao login</Link></p>
      </TelaMarca>
    );
  }
  return (
    <TelaMarca>
      <form onSubmit={criar} className="space-y-4">
        <h2 className="text-lg font-semibold">Cadastrar empresa</h2>
        <Campo rotulo="Nome da empresa" obrigatorio>
          <Entrada required maxLength={200} value={f.empresa} onChange={(e) => setF({ ...f, empresa: e.target.value, codigo: editou.codigo ? f.codigo : codigoDe(e.target.value) })} />
        </Campo>
        <Campo rotulo="Código da empresa (usado no login)" obrigatorio>
          <Entrada required maxLength={30} value={f.codigo} onChange={(e) => { setEditou({ ...editou, codigo: true }); setF({ ...f, codigo: codigoDe(e.target.value) || e.target.value.toLowerCase() }); }} />
        </Campo>
        <Campo rotulo="Seu nome" obrigatorio>
          <Entrada required maxLength={200} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value, login: editou.login ? f.login : loginDe(e.target.value) })} />
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Usuário" obrigatorio>
            <Entrada required maxLength={40} value={f.login} onChange={(e) => { setEditou({ ...editou, login: true }); setF({ ...f, login: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') }); }} />
          </Campo>
          <Campo rotulo="E-mail" obrigatorio><Entrada type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Campo>
        </div>
        <Campo rotulo="Senha" obrigatorio><Entrada type="password" required autoComplete="new-password" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} placeholder={`Mínimo de ${SENHA_MINIMO} caracteres`} /></Campo>
        <p className="-mt-2 text-xs text-texto-sec">Use letras maiúsculas, minúsculas e números. Você será o Administrador da empresa.</p>
        {erro && <p className="text-sm text-farol-vermelho">{erro}</p>}
        <Botao type="submit" className="w-full justify-center">Cadastrar empresa</Botao>
        <p className="text-center text-sm"><Link to="/login" className="text-primary hover:underline">Já tenho conta</Link></p>
      </form>
    </TelaMarca>
  );
}

export function EsqueciSenha() {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  return (
    <TelaMarca>
      {enviado ? (
        <p className="text-center text-sm">Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.</p>
      ) : (
        <form onSubmit={async (e) => { e.preventDefault(); await store.esqueciSenha(email).catch(() => {}); setEnviado(true); }} className="space-y-4">
          <Campo rotulo="E-mail"><Entrada type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
          <Botao type="submit" className="w-full justify-center">Enviar link</Botao>
        </form>
      )}
      <p className="mt-4 text-center text-sm"><Link to="/login" className="text-primary hover:underline">Voltar ao login</Link></p>
    </TelaMarca>
  );
}

/** Usada pelo link de "Esqueci minha senha" e pelo primeiro acesso de um convidado. */
export function DefinirSenha({ token }: { token?: string }) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const navegar = useNavigate();
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const problema = problemaSenha(senha);
    if (problema) return setErro(problema);
    try {
      await store.trocarSenha(senha);
      if (token) await store.rpc('aceitar_convite', { p_token: token });
      navegar('/');
    } catch (err) { setErro((err as Error).message); }
  };
  return (
    <TelaMarca>
      <form onSubmit={salvar} className="space-y-4">
        <h2 className="text-lg font-semibold">{token ? 'Bem-vindo! Defina sua senha' : 'Crie uma nova senha'}</h2>
        <Campo rotulo="Nova senha"><Entrada type="password" required autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        <p className="-mt-2 text-xs text-texto-sec">Mínimo de {SENHA_MINIMO} caracteres, com maiúsculas, minúsculas e números.</p>
        {erro && <p className="text-sm text-farol-vermelho">{erro}</p>}
        <Botao type="submit" className="w-full justify-center">Salvar e entrar</Botao>
      </form>
    </TelaMarca>
  );
}
