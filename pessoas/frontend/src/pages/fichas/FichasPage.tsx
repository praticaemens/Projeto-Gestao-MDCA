import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  DataTable,
  ErrorBanner,
  LinkButton,
  PageHeader,
  Tag,
  type Coluna,
} from "@/components/ui";
import { useCriancas } from "@/api/criancas";
import { useFichas } from "@/api/fichas";
import { useProjetos } from "@/api/projetos";
import { useUsuarios } from "@/api/usuarios";
import { useSessao } from "@/auth/useSessao";
import { ErroDaApi } from "@/types/api";
import { formatarData } from "@/types/formatar";
import type { Ficha } from "@/types/ficha";
import { FichaEmLeitura } from "./FichaEmLeitura";
import { FormularioDeFicha } from "./FormularioDeFicha";
import { modelosDisponiveis } from "./disponiveis";
import { modeloPorChave, type ModeloDeFicha } from "./modelos";

type Visao = { tipo: "lista" } | { tipo: "ver"; id: number } | { tipo: "nova"; chave: string };

const ROTULO_DO_ALVO = { projeto: "Projeto", crianca: "Criança", pessoa: "Pessoa" } as const;

export default function FichasPage() {
  const { usuario } = useSessao();
  const permissoes = usuario?.permissoes;
  const [params, setParams] = useSearchParams();
  const criancaParam = Number(params.get("crianca"));
  const criancaFiltro = Number.isInteger(criancaParam) && criancaParam > 0 ? criancaParam : undefined;
  const idDoParametro = (nome: string) => {
    const n = Number(params.get(nome));
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  const projetoFiltro = idDoParametro("projeto");
  const pessoaFiltro = idDoParametro("pessoa");

  // `?novo=<modelo>` abre o formulário direto e `?ver=<id>` abre uma ficha: é como o perfil da
  // criança, da pessoa e a página do projeto levam para cá.
  //
  // O que vem da URL é conferido contra `disponiveis` antes de virar formulário
  // (ver abaixo, em `visao.tipo === "nova"`). NÃO dá para confiar no backend
  // aqui: `POST /fichas` exige só `preencher_fichas` — admin, coordenação,
  // educador e psicólogo — e `services/fichas.py::criar` não checa `atender`
  // para os modelos psicossociais. Sem a conferência na tela,
  // `/fichas?novo=evolucao&projeto=N` deixava um educador gravar uma Ficha de
  // Evolução, que depois nem a coordenação consegue ler (RN08 no `listar`).
  const [visao, setVisao] = useState<Visao>(() => {
    const modelo = modeloPorChave(params.get("novo") ?? "");
    if (modelo) return { tipo: "nova", chave: modelo.chave };
    const ver = idDoParametro("ver");
    return ver ? { tipo: "ver", id: ver } : { tipo: "lista" };
  });
  const fichas = useFichas();
  const criancas = useCriancas();
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const verEquipe = permissoes?.verEquipe === true;
  const pessoas = useUsuarios({ pagina: 1, tamanho: 100 }, verEquipe);

  // Quem pode preencher o quê. Só decide o que oferecer: o backend confere de novo.
  const disponiveis = modelosDisponiveis(permissoes);

  const nomeDaCrianca = useMemo(() => new Map((criancas.data ?? []).map((c) => [c.id, c.nome])), [criancas.data]);
  const nomeDoProjeto = useMemo(() => new Map((projetos.data?.itens ?? []).map((p) => [p.id, p.nome])), [projetos.data]);
  const nomeDaPessoa = useMemo(() => new Map((pessoas.data?.itens ?? []).map((u) => [u.id, u.nome])), [pessoas.data]);

  if (fichas.error) {
    const semPermissao = fichas.error instanceof ErroDaApi && fichas.error.semPermissao;
    return (
      <div className="ds-page">
        <PageHeader title="Fichas" />
        <ErrorBanner
          message={
            semPermissao
              ? "Você não tem acesso a estas fichas. Cada ficha só é lida por quem a preencheu e pelos papéis autorizados."
              : "Não foi possível carregar as fichas."
          }
          onRetry={semPermissao ? undefined : () => void fichas.refetch()}
        />
      </div>
    );
  }

  const todas = fichas.data ?? [];

  function dono(f: Ficha, modelo?: ModeloDeFicha): string {
    if (modelo?.alvo === "projeto" || (f.projetoId !== null && f.alvos.length === 0)) {
      return f.projetoId !== null ? (nomeDoProjeto.get(f.projetoId) ?? `Projeto ${f.projetoId}`) : "—";
    }
    const nomes = f.alvos.map((id) => (modelo?.alvo === "crianca" ? nomeDaCrianca.get(id) : nomeDaPessoa.get(id)));
    if (nomes.every((n) => n)) return nomes.join(", ");
    return `${f.alvos.length} ${modelo?.alvo === "crianca" ? "criança(s)" : "pessoa(s)"}`;
  }

  // Filtro por criança: só vale para modelo de alvo criança — id de pessoa e id de criança são numeração diferente.
  // O mesmo vale para pessoa: cada alvo tem a sua numeração.
  const visiveis = todas.filter((f) => {
    const alvo = modeloPorChave(f.modelo)?.alvo;
    if (criancaFiltro && !(alvo === "crianca" && f.alvos.includes(criancaFiltro))) return false;
    if (pessoaFiltro && !(alvo === "pessoa" && f.alvos.includes(pessoaFiltro))) return false;
    if (projetoFiltro && f.projetoId !== projetoFiltro) return false;
    return true;
  });
  const rotuloDoFiltro = criancaFiltro
    ? `Filtrando por ${nomeDaCrianca.get(criancaFiltro) ?? "uma criança"}`
    : pessoaFiltro
      ? `Filtrando por ${nomeDaPessoa.get(pessoaFiltro) ?? "uma pessoa"}`
      : projetoFiltro
        ? `Filtrando por ${nomeDoProjeto.get(projetoFiltro) ?? "um projeto"}`
        : null;

  if (visao.tipo === "nova") {
    const modelo = modeloPorChave(visao.chave);
    // Existir no catálogo não basta: tem de estar entre os que ESTA pessoa
    // preenche. Modelo que ela não preenche cai na lista, igual a um `?novo=`
    // com chave inexistente.
    const podePreencher = modelo && disponiveis.some((m) => m.chave === modelo.chave);
    if (modelo && podePreencher) {
      return (
        <div className="ds-page">
          <PageHeader title={modelo.titulo} subtitle={`${ROTULO_DO_ALVO[modelo.alvo]} · ${modelo.quando}`}>
            <Button variant="secundario" icon="arrow-left" onClick={() => setVisao({ tipo: "lista" })}>
              Voltar às fichas
            </Button>
          </PageHeader>
          <FormularioDeFicha
            modelo={modelo}
            criancas={(criancas.data ?? []).filter((c) => c.ativo)}
            projetos={(projetos.data?.itens ?? []).filter((p) => p.ativo)}
            pessoas={pessoas.data?.itens ?? []}
            criancaInicial={criancaFiltro}
            projetoInicial={projetoFiltro}
            pessoaInicial={pessoaFiltro}
            onCancelar={() => setVisao({ tipo: "lista" })}
            onSalvo={() => setVisao({ tipo: "lista" })}
          />
        </div>
      );
    }
  }

  if (visao.tipo === "ver") {
    const ficha = todas.find((f) => f.id === visao.id);
    const modelo = ficha && modeloPorChave(ficha.modelo);
    if (ficha && modelo) {
      return (
        <div className="ds-page">
          <PageHeader title={modelo.titulo} subtitle={dono(ficha, modelo)}>
            <Button variant="secundario" icon="arrow-left" onClick={() => setVisao({ tipo: "lista" })}>
              Voltar às fichas
            </Button>
          </PageHeader>
          <FichaEmLeitura ficha={ficha} modelo={modelo} />
        </div>
      );
    }
  }

  const colunas: Coluna<Ficha>[] = [
    {
      key: "modelo",
      label: "Ficha",
      render: (f) => modeloPorChave(f.modelo)?.titulo ?? f.modelo,
      searchValue: (f) => modeloPorChave(f.modelo)?.titulo ?? f.modelo,
    },
    {
      key: "dono",
      label: "De quem",
      render: (f) => dono(f, modeloPorChave(f.modelo)),
      searchValue: (f) => dono(f, modeloPorChave(f.modelo)),
    },
    {
      key: "criadoEm",
      label: "Preenchida em",
      render: (f) => formatarData(f.criadoEm),
      sortValue: (f) => f.criadoEm,
      searchValue: (f) => formatarData(f.criadoEm),
    },
    {
      key: "autoria",
      label: "Autoria",
      render: (f) => (f.criadoPor === usuario?.id ? <Tag tone="accent" label="Você" /> : "Outra pessoa"),
      sortable: false,
    },
    {
      key: "acoes",
      label: "",
      acao: true,
      sortable: false,
      align: "right",
      // Só leitura: ficha é imutável, não há editar nem excluir.
      render: (f) => <LinkButton onClick={() => setVisao({ tipo: "ver", id: f.id })}>Abrir</LinkButton>,
    },
  ];

  return (
    <div className="ds-page">
      <PageHeader title="Fichas" subtitle="Formulários do parceiro. Depois de salva, uma ficha não é alterada." />

      <section className="fichas-secao" aria-labelledby="fichas-modelos">
        <h2 id="fichas-modelos" className="ds-t2">
          Preencher uma ficha
        </h2>
        {disponiveis.length === 0 ? (
          <p className="ds-body ds-text-secondary">Seu papel não preenche fichas.</p>
        ) : (
          <div className="fichas-modelos">
            {disponiveis.map((m) => (
              <Card key={m.chave} pad>
                <h3 className="ds-t3">{m.titulo}</h3>
                <p className="ds-caption ds-text-secondary">{m.descricao}</p>
                <p className="ds-caption ds-text-secondary">
                  {ROTULO_DO_ALVO[m.alvo]} · {m.quando}
                </p>
                <Button small variant="secundario" icon="plus" onClick={() => setVisao({ tipo: "nova", chave: m.chave })}>
                  {`Preencher ${m.titulo}`}
                </Button>
              </Card>
            ))}
          </div>
        )}
        {!permissoes?.atender && (
          <p className="ds-caption ds-text-secondary">
            A Ficha de Evolução é conteúdo psicossocial (RN08): só a psicologia preenche e lê. Ela não aparece aqui para
            os outros papéis.
          </p>
        )}
      </section>

      <section className="fichas-secao" aria-labelledby="fichas-preenchidas">
        <h2 id="fichas-preenchidas" className="ds-t2">
          Fichas preenchidas
        </h2>
        {rotuloDoFiltro && (
          <div className="fichas-filtro">
            <Tag tone="info" label={rotuloDoFiltro} />
            <LinkButton
              onClick={() => {
                const novos = new URLSearchParams(params);
                ["crianca", "pessoa", "projeto"].forEach((chave) => novos.delete(chave));
                setParams(novos);
              }}
            >
              Limpar filtro
            </LinkButton>
          </div>
        )}
        <DataTable
          urlNs="fic"
          rows={visiveis}
          getId={(f) => f.id}
          loading={fichas.isPending}
          columns={colunas}
          searchPlaceholder="Buscar por ficha ou nome"
          emptyPrimeiro={
            rotuloDoFiltro ? "Nenhuma ficha deste filtro que você possa ver." : "Nenhuma ficha preenchida ainda."
          }
          footerLabel="fichas"
        />
      </section>
    </div>
  );
}
