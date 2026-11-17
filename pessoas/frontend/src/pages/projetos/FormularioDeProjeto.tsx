import { useState } from "react";
import { Field, Input, Modal, Select } from "@/components/ui";
import { useAviso } from "@/components/layout/avisoContext";
import { useAtualizarProjeto, useCriarProjeto, useEixos } from "@/api/projetos";
import { ErroDaApi } from "@/types/api";
import {
  TIPOS_DE_PROJETO,
  TIPO_NA_TELA,
  type EdicaoDeProjeto,
  type NovoProjeto,
  type Projeto,
  type TipoDeProjeto,
} from "@/types/projeto";
import { SeletorDePessoa } from "./SeletorDePessoa";

/**
 * "Novo projeto" (sem `projeto`) e "Configurações do projeto" (com `projeto`).
 * O coordenador só aparece para quem vê a equipe: quem não vê não consegue
 * listar as pessoas.
 */
export function FormularioDeProjeto({
  projeto,
  podeEscolherCoordenador,
  onFechar,
  onSalvo,
}: {
  projeto?: Projeto;
  podeEscolherCoordenador: boolean;
  onFechar: () => void;
  onSalvo?: (projeto: Projeto) => void;
}) {
  const avisar = useAviso();
  const eixos = useEixos();
  const criar = useCriarProjeto();
  const atualizar = useAtualizarProjeto();
  const [nome, setNome] = useState(projeto?.nome ?? "");
  const [tipo, setTipo] = useState<TipoDeProjeto>(projeto?.tipo ?? "a_definir");
  const [eixoId, setEixoId] = useState<number | null>(projeto?.eixoAtuacaoId ?? null);
  const [descricao, setDescricao] = useState(projeto?.descricao ?? "");
  const [coordenadorId, setCoordenadorId] = useState<number | null>(projeto?.coordenadorId ?? null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentou, setTentou] = useState(false);

  const salvando = criar.isPending || atualizar.isPending;
  const nomeVazio = nome.trim() === "";

  function aoSalvar(salvo: Projeto) {
    avisar(projeto ? "Projeto atualizado." : "Projeto criado.");
    onSalvo?.(salvo);
    onFechar();
  }
  function aoFalhar(e: Error) {
    setErro(
      e instanceof ErroDaApi && e.semPermissao
        ? "Você não tem permissão para esta ação."
        : e.message || "Não foi possível salvar. Tente de novo.",
    );
  }

  function enviar() {
    setTentou(true);
    setErro(null);
    if (nomeVazio || eixoId === null) return;
    const texto = descricao.trim() || null;

    if (!projeto) {
      const corpo: NovoProjeto = {
        nome: nome.trim(),
        tipo,
        eixoAtuacaoId: eixoId,
        descricao: texto,
      };
      if (podeEscolherCoordenador && coordenadorId !== null) corpo.coordenadorId = coordenadorId;
      criar.mutate(corpo, { onSuccess: aoSalvar, onError: aoFalhar });
      return;
    }
    const corpo: EdicaoDeProjeto = {
      nome: nome.trim(),
      tipo,
      eixoAtuacaoId: eixoId,
      descricao: texto,
    };
    if (podeEscolherCoordenador && coordenadorId !== (projeto.coordenadorId ?? null)) {
      corpo.coordenadorId = coordenadorId;
    }
    atualizar.mutate({ id: projeto.id, ...corpo }, { onSuccess: aoSalvar, onError: aoFalhar });
  }

  return (
    <Modal
      title={projeto ? "Configurações do projeto" : "Novo projeto"}
      variant="primario"
      confirmLabel={projeto ? "Salvar" : "Criar projeto"}
      confirmDisabled={salvando}
      onCancel={onFechar}
      onConfirm={enviar}
      width={520}
    >
      <div className="ds-form-pilha">
        <Field label="Nome" error={tentou && nomeVazio ? "Informe o nome do projeto." : undefined}>
          {(campos) => (
            <Input
              {...campos}
              value={nome}
              maxLength={200}
              onChange={(e) => setNome(e.target.value)}
            />
          )}
        </Field>
        <Field label="Tipo">
          {(campos) => (
            <Select
              {...campos}
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoDeProjeto)}
            >
              {TIPOS_DE_PROJETO.map((t) => (
                <option key={t} value={t}>
                  {TIPO_NA_TELA[t]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Eixo de atuação"
          error={
            eixos.error
              ? "Não foi possível carregar os eixos."
              : tentou && eixoId === null
                ? "Escolha o eixo de atuação."
                : undefined
          }
        >
          {(campos) => (
            <Select
              {...campos}
              value={eixoId ?? ""}
              disabled={eixos.isPending}
              onChange={(e) => setEixoId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Escolher…</option>
              {(eixos.data?.itens ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Descrição" optional>
          {(campos) => (
            <textarea
              {...campos}
              className="ds-input ds-textarea"
              rows={3}
              maxLength={2000}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          )}
        </Field>
        {podeEscolherCoordenador && (
          <SeletorDePessoa
            label="Coordenador"
            opcional
            vazio="Sem coordenador"
            valor={coordenadorId}
            onChange={setCoordenadorId}
          />
        )}
        {erro && (
          <p className="ds-field__error" role="alert">
            {erro}
          </p>
        )}
      </div>
    </Modal>
  );
}
