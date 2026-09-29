import { useEffect, useState } from "react";

/**
 * Roteamento por hash — cada tela tem endereço próprio (regra 8),
 * voltar do navegador funciona sempre.
 *
 * Formato: #/portal/section[/id][?params]
 *   #/financeiro/painel
 *   #/financeiro/projetos/12
 *   #/administrativo/solicitacoes?status=Pendente
 */
export function parseHash() {
  const raw = window.location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  return {
    portal: parts[0] || null,
    section: parts[1] || null,
    id: parts[2] || null,
    params: new URLSearchParams(query),
  };
}

export function useHashRoute() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

export function navigate(portal, section, id, params) {
  let hash = "#";
  if (portal) hash += "/" + portal;
  if (section) hash += "/" + section;
  if (id != null) hash += "/" + id;
  const query = params ? new URLSearchParams(params).toString() : "";
  if (query) hash += "?" + query;
  if (window.location.hash !== hash) window.location.hash = hash;
}
