import { vi } from "vitest";
import { useEffect, type ReactNode } from "react";
import { useSessao } from "@/auth/useSessao";
import type { Papel, Permissoes } from "@/types/sessao";

/** Apoio só dos testes desta pasta: sessão com `permissoes` e fetch que distingue o método. */

export const PERMISSOES_DE_COORDENACAO: Permissoes = {
  administrar: false,
  gerir: true,
  verEquipe: true,
  verCriancas: true,
  preencherFichas: true,
  atender: false,
  portais: ["administrativo"],
};

export const PERMISSOES_DE_EDUCADOR: Permissoes = {
  administrar: false,
  gerir: false,
  verEquipe: false,
  verCriancas: true,
  preencherFichas: true,
  atender: false,
  portais: ["administrativo"],
};

export function ComSessao({
  papel,
  permissoes,
  children,
}: {
  papel: Papel;
  permissoes: Permissoes;
  children: ReactNode;
}) {
  const { entrar } = useSessao();
  useEffect(() => {
    entrar({
      token: "token-de-teste",
      usuario: { id: 1, nome: "Fulana de Teste", email: "f@seed.mdca.example", papeis: [papel], permissoes },
    });
  }, [entrar, papel, permissoes]);
  return children;
}

type Resposta = { status?: number; corpo?: unknown };

/** Chaves no formato "MÉTODO trecho-da-url"; vence a chave mais longa que casar. */
export function responderPorMetodo(rotas: Record<string, Resposta>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada instanceof Request ? entrada.url : entrada);
    const metodo = init?.method ?? "GET";
    const chave = Object.keys(rotas)
      .filter((k) => k.startsWith(`${metodo} `) && url.includes(k.slice(metodo.length + 1)))
      .sort((a, b) => b.length - a.length)[0];
    const { status = 200, corpo } = chave
      ? rotas[chave]!
      : { status: 404, corpo: { erro: { codigo: "nao_encontrado", mensagem: "x" } } };
    return Promise.resolve(
      status === 204
        ? new Response(null, { status })
        : new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } }),
    );
  });
}

/** Chamadas feitas com o método e o trecho de URL, com o corpo já lido. */
export function chamadas(espiao: { mock: { calls: unknown[][] } }, metodo: string, trecho: string) {
  return espiao.mock.calls
    .filter(([u, init]: unknown[]) => String(u).includes(trecho) && ((init as RequestInit | undefined)?.method ?? "GET") === metodo)
    .map(([, init]: unknown[]) => {
      const corpo = (init as RequestInit | undefined)?.body;
      return typeof corpo === "string" ? (JSON.parse(corpo) as unknown) : undefined;
    });
}
