import { Link } from "react-router-dom";
import { Card, IndicatorCard, PageHeader } from "@/components/ui";
import { useProjetos } from "@/api/projetos";
import { useUsuarios } from "@/api/usuarios";
import { useSessao } from "@/auth/useSessao";

export default function PainelPage() {
  const { usuario, temPapel } = useSessao();
  const projetos = useProjetos({ pagina: 1, tamanho: 100 });
  const podeVerPessoas = temPapel("admin", "coordenacao");
  const usuarios = useUsuarios({ pagina: 1, tamanho: 100 });

  const ativos = projetos.data?.itens.filter((p) => p.ativo).length;

  return (
    <div className="ds-page">
      <PageHeader
        title={`Olá, ${usuario?.nome.split(" ")[0]}`}
        subtitle="Visão geral do módulo de pessoas."
      />

      <div className="ds-indicator-row">
        <IndicatorCard label="Projetos" value={projetos.data?.total ?? "—"} />
        <IndicatorCard label="Projetos ativos" value={ativos ?? "—"} />
        {podeVerPessoas && (
          <IndicatorCard label="Pessoas com acesso" value={
            usuarios.data?.itens.filter((u) => u.ativo).length ?? "—"
          } />
        )}
      </div>

      <Card pad>
        <p className="ds-body ds-text-secondary">
          Os números vêm do banco, pela API. Enquanto as rotas do backend não existirem, eles
          aparecem como “—” — nenhuma tela deste módulo inventa dado para parecer pronta.
        </p>
        <p className="ds-body">
          <Link to="/projetos">Ver projetos</Link>
        </p>
      </Card>
    </div>
  );
}
