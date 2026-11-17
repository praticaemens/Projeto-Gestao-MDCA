import { Field, Select } from "@/components/ui";
import { useUsuarios } from "@/api/usuarios";

/**
 * Escolhe entre as pessoas (usuários ativos). Chama `GET /usuarios`, que só
 * quem tem `verEquipe` consegue: quem renderiza este componente decide antes.
 */
export function SeletorDePessoa({
  label,
  valor,
  onChange,
  opcional,
  vazio,
  ocultarIds = [],
}: {
  label: string;
  valor: number | null;
  onChange: (id: number | null) => void;
  opcional?: boolean;
  /** Texto da opção sem escolha. */
  vazio: string;
  ocultarIds?: number[];
}) {
  const { data, isPending, error } = useUsuarios({ pagina: 1, tamanho: 100 });
  const pessoas = (data?.itens ?? []).filter((u) => u.ativo && !ocultarIds.includes(u.id));

  return (
    <Field
      label={label}
      optional={opcional}
      error={error ? "Não foi possível carregar as pessoas." : undefined}
    >
      {(campos) => (
        <Select
          {...campos}
          value={valor ?? ""}
          disabled={isPending}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{vazio}</option>
          {pessoas.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nome}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
