import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon, IconButton, Tag, PAPEL_NA_TELA } from "@/components/ui";
import { usePopoverClose } from "@/hooks/usePopoverClose";
import { useSessao } from "@/auth/useSessao";
import type { Densidade, Tema } from "@/hooks/useTema";

/**
 * Barra de topo. Portada do protótipo sem a busca global: buscar por
 * projeto ou pessoa exige um endpoint de busca que ainda não existe, e
 * uma caixa de busca que não busca é pior que nenhuma.
 */
export function Topbar({
  trilha,
  recolhida,
  aoRecolher,
  tema,
  aoMudarTema,
  densidade,
  aoMudarDensidade,
}: {
  trilha: string[];
  recolhida: boolean;
  aoRecolher: () => void;
  tema: Tema;
  aoMudarTema: (tema: Tema) => void;
  densidade: Densidade;
  aoMudarDensidade: (densidade: Densidade) => void;
}) {
  const { usuario, sair } = useSessao();
  const navegar = useNavigate();
  const [prefAberta, setPrefAberta] = useState(false);
  const [contaAberta, setContaAberta] = useState(false);
  const refPref = usePopoverClose(prefAberta, () => setPrefAberta(false));
  const refConta = usePopoverClose(contaAberta, () => setContaAberta(false));

  if (!usuario) return null;

  const iniciais = usuario.nome
    .split(" ")
    .map((parte) => parte[0])
    .slice(0, 2)
    .join("");
  const papelPrincipal = usuario.papeis[0];

  return (
    <header className="tb">
      <div className="tb__left">
        <IconButton
          icon={recolhida ? "sidebar-open" : "sidebar-close"}
          label={recolhida ? "Expandir barra lateral" : "Recolher barra lateral"}
          onClick={aoRecolher}
        />
        <nav aria-label="Trilha" className="ds-crumbs">
          {trilha.map((item, i) => (
            <span
              key={item}
              className="ds-crumbs__item"
              aria-current={i === trilha.length - 1 ? "page" : undefined}
            >
              {i > 0 && <Icon name="chevron-right" size={14} />}
              {item}
            </span>
          ))}
        </nav>
      </div>

      <div className="tb__right">
        {papelPrincipal && (
          <Tag tone={PAPEL_NA_TELA[papelPrincipal].tone} label={PAPEL_NA_TELA[papelPrincipal].label} />
        )}

        <div ref={refPref} className="tb__popover-host">
          <IconButton
            icon="settings"
            label="Preferências de exibição"
            onClick={() => setPrefAberta((o) => !o)}
            aria-expanded={prefAberta}
            active={prefAberta}
          />
          {prefAberta && (
            <div className="ds-popover tb__popover">
              <div className="ds-popover__section">
                <div className="ds-label ds-popover__titulo">Tema</div>
                <div className="ds-seg" role="group" aria-label="Tema">
                  {(
                    [
                      { chave: "light", icone: "sun", label: "Claro" },
                      { chave: "system", icone: "monitor", label: "Sistema" },
                      { chave: "dark", icone: "moon", label: "Escuro" },
                    ] as const
                  ).map((opcao) => (
                    <button
                      key={opcao.chave}
                      type="button"
                      className="ds-seg__item"
                      aria-pressed={tema === opcao.chave}
                      onClick={() => aoMudarTema(opcao.chave)}
                    >
                      <Icon name={opcao.icone} size={14} /> {opcao.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ds-popover__divider" />
              <div className="ds-popover__section">
                <div className="ds-label ds-popover__titulo">Densidade</div>
                <div className="ds-seg" role="group" aria-label="Densidade">
                  {(
                    [
                      { chave: "padrao", icone: "rows-3", label: "Padrão" },
                      { chave: "compacta", icone: "rows-2", label: "Compacta" },
                    ] as const
                  ).map((opcao) => (
                    <button
                      key={opcao.chave}
                      type="button"
                      className="ds-seg__item"
                      aria-pressed={densidade === opcao.chave}
                      onClick={() => aoMudarDensidade(opcao.chave)}
                    >
                      <Icon name={opcao.icone} size={14} /> {opcao.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div ref={refConta} className="tb__popover-host">
          <button
            type="button"
            className="tb__avatar"
            aria-label={`Menu da conta de ${usuario.nome}`}
            aria-expanded={contaAberta}
            onClick={() => setContaAberta((o) => !o)}
          >
            {iniciais}
          </button>
          {contaAberta && (
            <div className="ds-popover tb__popover tb__popover--conta">
              <div className="tb__conta">
                <div className="ds-compact">{usuario.nome}</div>
                <div className="ds-caption">{usuario.email}</div>
              </div>
              <div className="ds-popover__divider" />
              <button
                type="button"
                className="ds-popover__item"
                onClick={() => {
                  setContaAberta(false);
                  navegar("/configuracoes");
                }}
              >
                <Icon name="user" size={16} /> Meu perfil
              </button>
              <div className="ds-popover__divider" />
              <button type="button" className="ds-popover__item ds-popover__item--danger" onClick={sair}>
                <Icon name="logout" size={16} /> Sair
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
