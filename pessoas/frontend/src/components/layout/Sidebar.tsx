import { NavLink } from "react-router-dom";
import { Icon } from "@/components/ui";
import { NAVEGACAO } from "@/navegacao";
import { useSessao } from "@/auth/useSessao";
import logo from "@/assets/logo.svg";

export function Sidebar({ recolhida }: { recolhida: boolean }) {
  const { temPapel } = useSessao();

  return (
    <aside className={`sb ${recolhida ? "sb--collapsed" : ""}`} aria-label="Navegação principal">
      <div className="sb__brand">
        <Marca recolhida={recolhida} />
      </div>
      <nav className="sb__nav">
        {NAVEGACAO.map((grupo) => {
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
      <img src={logo} alt="MDCA" width={96} height={35} className="sb__logo" />
      <span className="sb__letreiro-modulo">Pessoas</span>
    </span>
  );
}
