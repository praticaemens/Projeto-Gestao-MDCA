import { useState } from "react";
import { Field } from "@/components/ui";
import { comprovanteValido } from "./modelo";

const ACEITOS = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
const AJUDA = "PDF, JPG ou PNG, até 10 MB.";

/**
 * Escolha de comprovante. Recusa o arquivo errado aqui, antes de subir: o
 * servidor também recusa, mas depois de o usuário esperar o upload de um
 * arquivo de 30 MB por nada.
 */
export function CampoComprovante({
  arquivo,
  aoEscolher,
  desabilitado = false,
  children,
}: {
  arquivo: File | null;
  aoEscolher: (arquivo: File | null) => void;
  desabilitado?: boolean;
  children?: React.ReactNode;
}) {
  const [erro, setErro] = useState("");

  return (
    <Field label="Comprovante" optional error={erro || undefined} help={erro ? undefined : AJUDA}>
      {(c) => (
        <div className="fin-comprovante">
          {children}
          <input
            {...c}
            type="file"
            accept={ACEITOS}
            disabled={desabilitado}
            className="ds-input fin-comprovante__input"
            onChange={(e) => {
              const escolhido = e.target.files?.[0] ?? null;
              if (!escolhido) return;
              if (!comprovanteValido(escolhido)) {
                setErro("Escolha PDF, JPG ou PNG de até 10 MB.");
                aoEscolher(null);
                e.target.value = "";
                return;
              }
              setErro("");
              aoEscolher(escolhido);
            }}
          />
          {arquivo && (
            <span className="fin-comprovante__escolhido">{arquivo.name} será anexado.</span>
          )}
        </div>
      )}
    </Field>
  );
}
