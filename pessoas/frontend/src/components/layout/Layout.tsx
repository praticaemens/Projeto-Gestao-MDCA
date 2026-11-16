import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { Toast, type Aviso } from "@/components/ui";
import { useDensidade, useTema } from "@/hooks/useTema";
import { PAI_DA_ROTA_COM_PARAMETRO, TITULO_DA_ROTA } from "@/navegacao";
import { AvisoContext } from "./avisoContext";

/** Casca das telas autenticadas: barra lateral, topo, conteúdo e avisos. */
export function Layout() {
  const [recolhida, setRecolhida] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [tema, setTema] = useTema();
  const [densidade, setDensidade] = useDensidade();
  const local = useLocation();

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  // Rota com parâmetro (/projetos/12): a trilha mostra o pai e "Detalhe".
  const filha = PAI_DA_ROTA_COM_PARAMETRO.find((r) => r.padrao.test(local.pathname));
  const titulo = filha ? TITULO_DA_ROTA[filha.pai] : TITULO_DA_ROTA[local.pathname];
  const trilha = ["MDCA Pessoas", titulo ?? "", ...(filha ? ["Detalhe"] : [])].filter(Boolean);

  return (
    <AvisoContext value={setAviso}>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <div className="shell">
        <Sidebar recolhida={recolhida} />
        <div className="shell__main">
          <Topbar
            trilha={trilha}
            recolhida={recolhida}
            aoRecolher={() => setRecolhida((r) => !r)}
            tema={tema}
            aoMudarTema={setTema}
            densidade={densidade}
            aoMudarDensidade={setDensidade}
          />
          <main id="conteudo" className="shell__content">
            <Outlet />
          </main>
        </div>
      </div>
      <Toast aviso={aviso} />
    </AvisoContext>
  );
}
