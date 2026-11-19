import { NavLink } from "react-router-dom";
import { Icon } from "@/components/ui";
import { NAVEGACAO } from "@/navegacao";
import { useSessao } from "@/auth/useSessao";
import logo from "@/assets/logo.svg";
import { useEuNoFinanceiro } from "@/api/financeiro";

export function Sidebar({ recolhida }: { recolhida: boolean }) {
  const { temPapel } = useSessao();
  /**
   * O grupo do financeiro depende do backend DELES, não dos papéis daqui:
   * é `/auth/eu` do financeiro que decide. Falha fechada — enquanto a
   * resposta não chega, ou se ela vier 403, o grupo não aparece.
   */
  const { data: euNoFinanceiro } = useEuNoFinanceiro();
  const veFinanceiro = euNoFinanceiro?.permissoes.ver ?? false;

  return (
    <aside className={`sb ${recolhida ? "sb--collapsed" : ""}`} aria-label="Navegação principal">
      <div className="sb__brand">
        <Marca recolhida={recolhida} />
      </div>
      <nav className="sb__nav">
        {NAVEGACAO.map((grupo) => {
          if (grupo.exigeFinanceiro && !veFinanceiro) return null;
          const itens = grupo.itens.filter((item) => !item.papeis || temPapel(...item.papeis));
          if (itens.length === 0) return null;
          return (
            <div key={grupo.label}>
              {!recolhida && <div className="sb__group-label">{grupo.label}</div>}
              <div className="sb__items">
                {itens.map((item) => (
                  <NavLink
                    key={item.rota}
                    to={item.rota}
                    end={item.rota === "/"}
                    title={recolhida ? item.label : undefined}
                    className="sb__item"
                  >
                    {({ isActive }) => (
                      <>
                        <span className="sb__icon">
                          <Icon name={item.icone} size={20} weight={isActive ? "fill" : "regular"} />
                        </span>
                        {!recolhida && <span>{item.label}</span>}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

function Marca({ recolhida }: { recolhida: boolean }) {
  if (recolhida) return <span className="sb__monograma">M</span>;
  return (
    <span className="sb__letreiro">
      {/* Logo no lugar do letreiro de texto, e "Gestão" no lugar de "Pessoas":
          o app passou a servir os dois módulos. */}
      <img src={logo} alt="MDCA" width={96} height={35} className="sb__logo" />
      <span className="sb__letreiro-modulo">Gestão</span>
    </span>
  );
}
