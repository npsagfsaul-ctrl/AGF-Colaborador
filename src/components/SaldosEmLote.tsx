'use client';

import { Fragment, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { salvarSaldosEmLote } from '@/actions/horas';
import { formatarHoras, parseHoras } from '@/lib/horas';
import { dataBR, hojeISO } from '@/lib/datas';
import { copiarTexto } from '@/lib/copiar';
import BaixarExcel from './BaixarExcel';

export interface LinhaColaborador {
  id: string;
  nome: string;
  setor: string;
  saldoMinutos: number;
}

export interface GrupoSetor {
  setor: string;
  colaboradores: LinhaColaborador[];
}

/**
 * A lista do fechamento: digita os saldos de todo mundo de cima para baixo e
 * salva uma vez só.
 *
 * Uma data no topo para todos, porque o fechamento é de uma data só. Linha
 * deixada em branco não é mexida — assim dá para fazer metade hoje e metade
 * amanhã sem zerar ninguém.
 */
export default function SaldosEmLote({ grupos }: { grupos: GrupoSetor[] }) {
  const router = useRouter();
  const [data, setData] = useState(hojeISO());
  const [valores, setValores] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvos, setSalvos] = useState<number | null>(null);

  const [setor, setSetor] = useState('');

  const todos = grupos.flatMap((g) => g.colaboradores);
  const setores = [...new Set(todos.map((c) => c.setor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // O filtro só esconde linhas: o que já foi digitado em outro setor continua e é salvo junto.
  const visiveis = grupos
    .map((g) => ({ ...g, colaboradores: g.colaboradores.filter((c) => !setor || c.setor === setor) }))
    .filter((g) => g.colaboradores.length > 0);
  const [copiado, setCopiado] = useState(false);

  /** A lista do setor para colar no grupo do time, com o saldo de hoje. */
  async function copiarLista() {
    const linhas = visiveis.flatMap((g) => g.colaboradores).map((c) => `${c.nome}: ${formatarHoras(c.saldoMinutos, true)}`);
    const texto = [`*Banco de horas – ${setor}*`, `Atualizado em ${dataBR(hojeISO())}`, '', ...linhas].join('\n');
    if (!(await copiarTexto(texto))) return setErro('Não consegui copiar. Tente de novo.');
    setErro(null);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  const preenchidos = Object.entries(valores).filter(([, v]) => v.trim() !== '');
  const invalidos = preenchidos.filter(([, v]) => parseHoras(v) === null).length;

  async function salvarTudo() {
    setErro(null);
    setSalvos(null);
    setSalvando(true);
    const entradas = preenchidos.map(([id, texto]) => ({
      id,
      nome: todos.find((c) => c.id === id)?.nome ?? '',
      texto,
    }));
    const r = await salvarSaldosEmLote(data, entradas);
    setSalvando(false);
    if (r.erro) return setErro(r.erro);
    setValores({});
    setSalvos(r.quantidade ?? 0);
    router.refresh();
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="form-group" style={{ marginBottom: 0, flex: '0 1 170px' }}>
          <label className="form-label" htmlFor="dataFechamento">Data do fechamento</label>
          <input
            id="dataFechamento"
            type="date"
            className="form-input"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </div>

        {setores.length > 0 && (
          <div className="form-group" style={{ marginBottom: 0, flex: '0 1 200px' }}>
            <label className="form-label" htmlFor="filtroSetor">Setor</label>
            <select id="filtroSetor" className="form-input" value={setor} onChange={(e) => setSetor(e.target.value)}>
              <option value="">Todos</option>
              {setores.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          disabled={salvando || preenchidos.length === 0 || invalidos > 0}
          onClick={salvarTudo}
        >
          {salvando ? 'Salvando…' : `Salvar ${preenchidos.length || ''}`.trim()}
        </button>

        {/* Mandar ao time só depois de salvar: senão vai o saldo antigo. */}
        {setor && (
          preenchidos.length > 0 ? (
            <span className="text-muted" style={{ fontSize: '0.8125rem', alignSelf: 'center' }}>
              Salve para copiar a lista do setor
            </span>
          ) : (
            <div style={{ display: 'flex', gap: 8, alignSelf: 'center' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={copiarLista}>
                {copiado ? 'Lista copiada' : 'Copiar lista'}
              </button>
              <BaixarExcel tela="horas" setor={setor} rotulo="Excel do setor" />
            </div>
          )
        )}

        {invalidos > 0 && (
          <span style={{ color: 'var(--danger)', fontSize: '0.8125rem' }}>
            {invalidos} saldo(s) mal escrito(s) — use 03:14 ou -03:14
          </span>
        )}
        {salvos !== null && (
          <span style={{ color: 'var(--success)', fontSize: '0.8125rem' }}>
            {salvos} saldo(s) guardado(s).
          </span>
        )}
      </div>

      {erro && <div className="alert alert-danger" style={{ marginBottom: 16 }}>{erro}</div>}

      <div className="card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Colaborador</th>
                <th style={{ textAlign: 'right' }}>Saldo hoje</th>
                <th style={{ textAlign: 'left' }}>Novo saldo</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visiveis.map((g) => (
                <Fragment key={g.setor || 'sem-setor'}>
                  {visiveis.length > 1 && <tr>
                    <td
                      colSpan={4}
                      style={{
                        background: 'var(--surface-2)',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {g.setor || 'Sem setor'}
                    </td>
                  </tr>}

                  {g.colaboradores.map((c) => {
                    const valor = valores[c.id] ?? '';
                    const digitado = valor.trim() === '' ? null : parseHoras(valor);
                    const ruim = valor.trim() !== '' && digitado === null;
                    const deve = c.saldoMinutos < 0;

                    /**
                     * O que foi digitado já sai colorido, na mesma regra do
                     * saldo atual: esquecer o sinal de menos é o erro fácil de
                     * cometer aqui, e ele vira verde onde devia ser vermelho.
                     * Lado a lado, a cor trocada salta aos olhos.
                     */
                    const corDigitada =
                      digitado === null ? undefined
                        : digitado < 0 ? 'var(--danger)'
                        : digitado > 0 ? 'var(--success)'
                        : 'var(--text-muted)';
                    return (
                      <tr key={c.id}>
                        <td style={{ fontWeight: 600 }}>{c.nome}</td>
                        <td style={{
                          textAlign: 'right',
                          fontFamily: 'monospace',
                          fontWeight: 700,
                          color: c.saldoMinutos === 0 ? 'var(--text-muted)' : deve ? 'var(--danger)' : 'var(--success)',
                        }}>
                          {formatarHoras(c.saldoMinutos, true)}
                        </td>
                        <td>
                          <input
                            className="form-input"
                            value={valor}
                            onChange={(e) => setValores((v) => ({ ...v, [c.id]: e.target.value }))}
                            placeholder="-03:14"
                            aria-label={`Novo saldo de ${c.nome}`}
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              width: 110,
                              color: corDigitada,
                              borderColor: ruim ? 'var(--danger)' : undefined,
                            }}
                          />
                          {digitado !== null && digitado > 0 && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                              a receber
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Link href={`/horas/${c.id}`} className="btn btn-outline btn-sm">Abrir</Link>
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
