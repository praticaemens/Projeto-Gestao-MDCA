import { useState } from "react";
import { Settings, ClipboardList, Plus, Baby, Briefcase, Calendar, X, UserCheck } from "lucide-react";
import { col, type, sp, radius } from "../../design/tokens.js";
import { fmtBRL } from "../../lib/formatacao.js";
import { brDeIso } from "../../lib/datas.js";
import { idadeDe } from "../../lib/idade.js";
import { STATUS_LANCAMENTO } from "../../demo/financeiro.js";
import { Button, PageHeader } from "../../components/ui.jsx";
import { Tag, PerfilTag } from "../../components/status.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { MenuAdicionar } from "../../components/MenuAdicionar.jsx";
import { IndicatorCard } from "../../components/IndicatorCard.jsx";
import { NomeComFoto } from "../../components/Avatar.jsx";
import { ProjetoFotos } from "../fotos/ProjetoFotos.jsx";
import { ChamadaModal, ProjetoChamadas } from "../chamada/Chamada.jsx";
import { chaveDe } from "../fotos/modelo.js";

// Nome de cada aba sem a contagem: é o que aparece no caminho do topo (Home > Projeto > Aba).
const ROTULO_DAS_ABAS = {
  lancamentos: "Lançamentos",
  pessoas: "Pessoas envolvidas",
  criancas: "Crianças",
  eventos: "Eventos",
  atendimentos: "Atendimentos",
  fotos: "Fotos",
  chamadas: "Chamadas",
};

// `aba` e `onMudarAba` são opcionais: com eles, quem usa o componente (o App) enxerga a aba aberta e a mostra no caminho do topo.
function ProjetoDetalhe({ aba: abaControlada, onMudarAba, projeto, lancamentos, contasFinanceiras, pessoas, atendimentos, criancas, eventos = [], onVoltar, onAbrirLancamento, onNovoLancamento, onNovaFicha, onConfigurar, onAdicionarCrianca, onAdicionarFuncionario, onAdicionarEvento, onRemoverCrianca, onRemoverFuncionario, onRemoverEvento, onToast, podeLancar, galeria = [], chamadas = [], fotoDe, podeFotos, podeRemoverFoto, onAdicionarFotos, onRemoverFoto, onFazerChamada }) {
  const [chamando, setChamando] = useState(false);
  const [abaLocal, setAbaLocal] = useState("lancamentos");
  const aba = abaControlada ?? abaLocal;
  const setAba = (k) => { setAbaLocal(k); onMudarAba?.(k); };
  const ls = lancamentos.filter((l) => l.projetoId === projeto.id);
  const equipe = pessoas.filter((p) => p.projetos?.includes(projeto.id));
  const ats = atendimentos.filter((a) => a.projetoId === projeto.id);
  const kids = criancas ? criancas.filter((c) => c.projetoId === projeto.id) : null;
  const evs = eventos.filter((e) => e.projetoId === projeto.id);
  const ganhos = ls.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const gastos = Math.abs(ls.filter((l) => l.valor < 0).reduce((s, l) => s + l.valor, 0));

  const opcoesDePessoas = [
    ...(kids || []).map((c) => ({ chave: chaveDe("crianca", c.id), nome: c.nome, rotulo: "criança" })),
    ...equipe.map((p) => ({ chave: chaveDe("pessoa", p.id), nome: p.nome, rotulo: "equipe" })),
  ];
  const abas = [
    { key: "lancamentos", label: `Lançamentos (${ls.length})` },
    { key: "pessoas", label: `Pessoas envolvidas (${equipe.length})` },
    ...(kids ? [{ key: "criancas", label: `Crianças (${kids.length})` }] : []),
    { key: "eventos", label: `Eventos (${evs.length})` },
    { key: "atendimentos", label: `Atendimentos (${ats.length})` },
    { key: "fotos", label: `Fotos (${galeria.length})` },
    ...(onFazerChamada ? [{ key: "chamadas", label: `Chamadas (${chamadas.length})` }] : []),
  ];
  const opcoesAdicionar = [
    ...(onAdicionarCrianca ? [{ label: "Adicionar criança ao projeto", icon: Baby, onClick: () => onAdicionarCrianca(projeto) }] : []),
    ...(onAdicionarFuncionario ? [{ label: "Adicionar funcionário ao projeto", icon: Briefcase, onClick: () => onAdicionarFuncionario(projeto) }] : []),
    ...(onAdicionarEvento ? [{ label: "Adicionar evento ao projeto", icon: Calendar, onClick: () => onAdicionarEvento(projeto) }] : []),
  ];

  return (
    <div style={{ padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s5 }}>
      <button className="mdca-focus" onClick={onVoltar} style={{ background: col.n0, border: `1px solid ${col.n200}`, borderRadius: radius.r2, cursor: "pointer", color: col.g700, ...type.corpoCompacto, alignSelf: "flex-start", padding: "8px 14px" }}>← Voltar para projetos</button>

      <PageHeader title={projeto.nome} subtitle={`Coordenação: ${projeto.coordenador || "A definir"}${projeto.inicio ? ` · desde ${projeto.inicio}` : ""}`}>
        {onConfigurar && <Button variant="secundario" icon={Settings} onClick={() => onConfigurar(projeto)}>Configurações do projeto</Button>}
        {onFazerChamada && kids && <Button variant="secundario" icon={UserCheck} onClick={() => (kids.length ? setChamando(true) : onToast("Este projeto ainda não tem crianças para a chamada."))}>Fazer chamada</Button>}
        {onNovaFicha && <Button variant="secundario" icon={ClipboardList} onClick={() => onNovaFicha(projeto)}>Nova ficha de evolução</Button>}
        {podeLancar && <Button variant="primario" icon={Plus} onClick={() => onNovoLancamento(projeto)}>Novo lançamento</Button>}
        <MenuAdicionar opcoes={opcoesAdicionar} discreto={podeLancar} />
      </PageHeader>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: sp.s4 }}>
        <IndicatorCard label="Ganhos" value={fmtBRL(ganhos)} />
        <IndicatorCard label="Gastos" value={fmtBRL(gastos)} />
        <IndicatorCard label="Saldo" value={fmtBRL(ganhos - gastos)} />
        <IndicatorCard label="Pessoas envolvidas" value={String(equipe.length)} />
      </div>

      <div style={{ display: "flex", gap: sp.s5, borderBottom: `1px solid ${col.n100}` }}>
        {abas.map((a) => (
          <button
            key={a.key} className="mdca-focus" onClick={() => setAba(a.key)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "8px 0", ...type.destaque, color: aba === a.key ? col.g700 : col.n500, borderBottom: `2px solid ${aba === a.key ? col.g500 : "transparent"}`, marginBottom: -1 }}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === "lancamentos" && (
        <DataTable
          rows={ls.map((lancamento) => ({ ...lancamento, conta: contasFinanceiras.find((conta) => conta.id === Number(lancamento.contaFinanceiraId))?.nome || "—" }))} onRowClick={onAbrirLancamento} loading={false}
          searchPlaceholder="Buscar lançamento do projeto" searchKeys={["descricao", "conta", "rubrica", "status"]}
          filtro={{ label: "Status", opcoes: STATUS_LANCAMENTO, valor: (r) => r.status }}
          emptyPrimeiro="Este projeto ainda não tem lançamentos." emptyActionLabel={podeLancar ? "Registrar lançamento" : undefined} onEmptyAction={() => onNovoLancamento(projeto)}
          exportName={`lancamentos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="lançamentos"
          columns={[
            { key: "data", label: "Data" },
            { key: "descricao", label: "Descrição" },
            { key: "conta", label: "Conta financeira" },
            { key: "rubrica", label: "Categoria" },
            { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
            { key: "valor", label: "Valor", align: "right", mono: true, render: (r) => <span style={{ color: r.valor < 0 ? col.danger : col.n900 }}>{r.valor < 0 ? "−" : "+"}{fmtBRL(Math.abs(r.valor)).replace("R$", "R$ ")}</span>, csv: (r) => r.valor.toFixed(2) },
          ]}
        />
      )}

      {aba === "pessoas" && (
        <DataTable
          rows={equipe} loading={false}
          searchPlaceholder="Buscar pessoa" searchKeys={["nome", "email"]}
          filtro={{ label: "Perfil", opcoes: ["financeiro", "administrativo", "psicologo"], valor: (r) => r.perfil }}
          emptyPrimeiro="Nenhuma pessoa vinculada a este projeto ainda." emptyActionLabel={onAdicionarFuncionario ? "Adicionar funcionário" : undefined} onEmptyAction={() => onAdicionarFuncionario(projeto)}
          exportName={`equipe-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="pessoas"
          columns={[
            { key: "nome", label: "Nome", render: (r) => <NomeComFoto nome={r.nome} foto={fotoDe?.("pessoa", r.id)} />, csv: (r) => r.nome },
            { key: "email", label: "E-mail" },
            { key: "perfil", label: "Perfil", render: (r) => <PerfilTag perfil={r.perfil} /> },
            ...(onRemoverFuncionario ? [{
              key: "acoes", label: "", sortable: false, align: "right", acao: true,
              render: (r) => <Button small variant="secundario" icon={X} aria={{ "aria-label": `Remover ${r.nome} do projeto` }} onClick={() => onRemoverFuncionario(r, projeto)}>Remover</Button>,
            },] : []),
          ]}
        />
      )}

      {aba === "criancas" && kids && (
        <DataTable
          rows={kids.map((c) => ({ ...c, idade: idadeDe(c.nascimento) ?? c.idade }))} loading={false}
          searchPlaceholder="Buscar criança" searchKeys={["nome", "responsavel"]}
          emptyPrimeiro="Nenhuma criança neste projeto ainda." emptyActionLabel={onAdicionarCrianca ? "Adicionar criança" : undefined} onEmptyAction={() => onAdicionarCrianca(projeto)}
          exportName={`criancas-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="crianças"
          columns={[
            { key: "nome", label: "Nome", render: (r) => <NomeComFoto nome={r.nome} foto={fotoDe?.("crianca", r.id)} />, csv: (r) => r.nome },
            { key: "idade", label: "Idade", align: "right", mono: true },
            { key: "responsavel", label: "Responsável" },
            ...(onRemoverCrianca ? [{
              key: "acoes", label: "", sortable: false, align: "right", acao: true,
              render: (r) => <Button small variant="secundario" icon={X} aria={{ "aria-label": `Remover ${r.nome} do projeto` }} onClick={() => onRemoverCrianca(r, projeto)}>Remover</Button>,
            },] : []),
          ]}
        />
      )}

      {aba === "eventos" && (
        <DataTable
          rows={evs} loading={false}
          searchPlaceholder="Buscar evento" searchKeys={["titulo"]}
          emptyPrimeiro="Nenhum evento neste projeto ainda." emptyActionLabel={onAdicionarEvento ? "Adicionar evento" : undefined} onEmptyAction={() => onAdicionarEvento(projeto)}
          exportName={`eventos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="eventos"
          columns={[
            { key: "data", label: "Data", mono: true, render: (r) => brDeIso(r.data), csv: (r) => brDeIso(r.data) },
            { key: "titulo", label: "Evento" },
            ...(onRemoverEvento ? [{
              key: "acoes", label: "", sortable: false, align: "right", acao: true,
              render: (r) => <Button small variant="secundario" icon={X} aria={{ "aria-label": `Remover ${r.titulo} do projeto` }} onClick={() => onRemoverEvento(r, projeto)}>Remover</Button>,
            },] : []),
          ]}
        />
      )}

      {aba === "atendimentos" && (
        <DataTable
          rows={ats} loading={false}
          searchPlaceholder="Buscar atendimento" searchKeys={["crianca", "psicologo", "tipo", "status"]}
          filtro={{ label: "Status", opcoes: ["Agendado", "Concluído"], valor: (r) => r.status }}
          emptyPrimeiro="Nenhum atendimento registrado neste projeto."
          exportName={`atendimentos-projeto-${projeto.id}.csv`} onToast={onToast} footerLabel="atendimentos"
          columns={[
            { key: "data", label: "Data" },
            { key: "crianca", label: "Criança ou adolescente" },
            { key: "psicologo", label: "Psicólogo" },
            { key: "tipo", label: "Tipo" },
            { key: "status", label: "Status", render: (r) => <Tag label={r.status} /> },
          ]}
        />
      )}

      {aba === "fotos" && (
        <ProjetoFotos
          fotos={galeria} opcoesDePessoas={opcoesDePessoas} podeAdicionar={podeFotos} podeRemover={podeRemoverFoto}
          onAdicionar={(itens) => onAdicionarFotos(projeto, itens)} onRemover={onRemoverFoto} onToast={onToast}
        />
      )}

      {aba === "chamadas" && onFazerChamada && <ProjetoChamadas chamadas={chamadas} onToast={onToast} />}

      {chamando && kids && (
        <ChamadaModal
          projeto={projeto} criancas={kids} fotoDe={fotoDe} onCancel={() => setChamando(false)}
          onFinalizar={(presentesIds) => { onFazerChamada(projeto, kids, presentesIds); setChamando(false); setAba("chamadas"); }}
        />
      )}
    </div>
  );
}

export { ProjetoDetalhe, ROTULO_DAS_ABAS };
