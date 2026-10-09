import { useState } from "react";
import { Button, Card, EmptyState, ErrorBanner, Field, PageHeader, Select } from "@/components/ui";
import { useAuditoria } from "@/api/auditoria";
import { ErroDaApi } from "@/types/api";
import type { RegistroDeAuditoria } from "@/types/auditoria";

/**
 * Trilha de auditoria (spec 001, US-03): quem fez o quê, e quando.
 *
 * Só leitura — nem botão de editar, nem de apagar, nem de exportar:
 * - RN14: ninguém altera registro de auditoria, nem `admin`;
 * - exportação de dado pessoal precisa passar pelo backend, para ser ela
 *   mesma auditada (RN09). Não existe essa rota ainda.
 *
 * RN08: para conteúdo psicossocial o backend devolve `detalhes: null`, e a
 * tela mostra só que houve a ação. Ela não tenta buscar o conteúdo por
 * outro caminho.
 */

const TAMANHO = 50;

/** Entidades que geram auditoria hoje (services/auditoria.py). */
const ENTIDADES: Record<string, string> = {
  usuario: "Usuário",
  usuario_papel: "Papel de usuário",
  organizacao: "Organização",
  projeto: "Projeto",
  ciclo: "Ciclo",
  dia_atividade: "Grade de dias",
};

const ACOES: Record<string, string> = {
  criar: "Criou",
  atualizar: "Alterou",
  ativar: "Reativou",
  desativar: "Desativou",
  renovar: "Renovou",
  definir_grade: "Definiu a grade",
  conceder_papel: "Concedeu papel",
  revogar_papel: "Revogou papel",
  revogar_acesso: "Revogou acesso",
  reativar_acesso: "Devolveu acesso",
};

export default function AuditoriaPage() {
  const [pagina, setPagina] = useState(1);
  const [entidade, setEntidade] = useState("");
  const { data, isPending, isFetching, error, refetch } = useAuditoria({
    pagina,
    tamanho: TAMANHO,
    entidade: entidade || undefined,
  });

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Auditoria" />
        <ErrorBanner
          message={
            semPermissao
              ? "Só a administração e a coordenação consultam a trilha de auditoria."
              : "Não foi possível carregar a trilha de auditoria."
          }
          onRetry={semPermissao ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  const registros = data?.itens ?? [];
  const totalDePaginas = data ? Math.max(1, Math.ceil(data.total / TAMANHO)) : 1;

  return (
    <div className="ds-page">
      <PageHeader
        title="Auditoria"
        subtitle={
          data ? `${data.total} registros · do mais recente para o mais antigo` : "Carregando…"
        }
      />

      <div className="ds-toolbar">
        <Field label="Tipo de registro">
          {(campos) => (
            <Select
              {...campos}
              value={entidade}
              onChange={(e) => {
                setEntidade(e.target.value);
                setPagina(1);
              }}
            >
              <option value="">Todos</option>
              {Object.entries(ENTIDADES).map(([codigo, nome]) => (
                <option key={codigo} value={codigo}>
                  {nome}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <Card>
        {isPending ? (
          <div className="ds-empty">
            <p className="ds-body ds-text-secondary">Carregando…</p>
          </div>
        ) : registros.length === 0 ? (
          <EmptyState title="Nenhum registro encontrado." />
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table" aria-busy={isFetching}>
              <thead>
                <tr>
                  <th scope="col">Quando</th>
                  <th scope="col">Quem</th>
                  <th scope="col">O quê</th>
                  <th scope="col">Registro</th>
                  <th scope="col">Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {registros.map((r) => (
                  <tr key={r.id}>
                    <td>{formatarMomento(r.ocorridoEm)}</td>
                    <td>{r.usuarioNome ?? "Sistema"}</td>
                    <td>{ACOES[r.acao] ?? r.acao}</td>
                    <td>
                      {ENTIDADES[r.entidade] ?? r.entidade} #{r.entidadeId}
                    </td>
                    <td>
                      <Detalhes registro={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {data && data.total > TAMANHO && (
        <nav className="ds-page__actions" aria-label="Paginação">
          <Button
            variant="secundario"
            small
            disabled={pagina <= 1 || isFetching}
            onClick={() => setPagina((p) => p - 1)}
          >
            Anterior
          </Button>
          <span className="ds-compact ds-text-secondary">
            Página {pagina} de {totalDePaginas}
          </span>
          <Button
            variant="secundario"
            small
            disabled={pagina >= totalDePaginas || isFetching}
            onClick={() => setPagina((p) => p + 1)}
          >
            Próxima
          </Button>
        </nav>
      )}
    </div>
  );
}

/**
 * `{campo: {antes, depois}}` vira "campo: antes → depois"; o resto vira
 * "campo: valor". `null` (inclusive o de entidade confidencial) vira "—".
 */
function Detalhes({ registro }: { registro: RegistroDeAuditoria }) {
  if (!registro.detalhes) return <span className="ds-text-secondary">—</span>;
  return (
    <ul className="ds-lista-detalhes">
      {Object.entries(registro.detalhes).map(([campo, valor]) => (
        <li key={campo}>
          <span className="ds-text-secondary">{campo}:</span> {descrever(valor)}
        </li>
      ))}
    </ul>
  );
}

function descrever(valor: unknown): string {
  if (ehAntesEDepois(valor)) return `${emTexto(valor.antes)} → ${emTexto(valor.depois)}`;
  return emTexto(valor);
}

function ehAntesEDepois(valor: unknown): valor is { antes: unknown; depois: unknown } {
  return typeof valor === "object" && valor !== null && "antes" in valor && "depois" in valor;
}

function emTexto(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "vazio";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (typeof valor === "string" || typeof valor === "number") return String(valor);
  return JSON.stringify(valor);
}

/** A API manda UTC; quem lê está em Porto Alegre (PADROES §2). */
function formatarMomento(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
}
