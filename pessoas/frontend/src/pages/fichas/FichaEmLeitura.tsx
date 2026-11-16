import { Card } from "@/components/ui";
import { formatarData } from "@/types/formatar";
import type { Ficha } from "@/types/ficha";
import { chaveDaCelula, type Campo, type ModeloDeFicha } from "./modelos";

function texto(campo: Campo, v: unknown): string {
  if (v === undefined || v === null || v === "") return "";
  if (campo.tipo === "data" && typeof v === "string") return formatarData(v);
  if (Array.isArray(v)) return v.join(", ");
  if (campo.tipo === "grade" && typeof v === "object") {
    const celulas = v as Record<string, string>;
    return campo.linhas
      .flatMap((l) => campo.colunas.filter((c) => celulas[chaveDaCelula(l, c)]).map((c) => `${l}, ${c}: ${celulas[chaveDaCelula(l, c)]}`))
      .join("; ");
  }
  return String(v);
}

/** Ficha preenchida, só leitura: sem editar, sem excluir (imutável). */
export function FichaEmLeitura({ ficha, modelo }: { ficha: Ficha; modelo: ModeloDeFicha }) {
  return (
    <div className="fichas-form">
      <p className="ds-caption ds-text-secondary">
        Preenchida em {formatarData(ficha.criadoEm)}. Ficha preenchida não se altera; para corrigir, preencha uma nova.
      </p>
      {modelo.secoes.map((secao) => {
        const linhas = secao.campos
          .map((c) => ({ campo: c, valor: texto(c, ficha.valores[c.k]) }))
          .filter((l) => l.valor !== "");
        if (linhas.length === 0) return null;
        return (
          <Card key={secao.titulo} pad>
            <h2 className="ds-t2">{secao.titulo}</h2>
            <dl className="ds-dl">
              {linhas.map(({ campo, valor }) => (
                <div key={campo.k} className="fichas-leitura__linha">
                  <dt className="ds-text-secondary">{campo.label}</dt>
                  <dd>{valor}</dd>
                </div>
              ))}
            </dl>
          </Card>
        );
      })}
    </div>
  );
}
