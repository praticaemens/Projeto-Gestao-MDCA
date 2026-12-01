import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { col, type, sp, radius } from "../../design/tokens.js";
import { brDeIso } from "../../lib/datas.js";
import { Button } from "../../components/ui.jsx";
import { Modal } from "../../components/Modal.jsx";
import { DataTable } from "../../components/DataTable.jsx";
import { NomeComFoto } from "../../components/Avatar.jsx";
import { baixarChamada, imprimirChamada, resumoDaChamada } from "./modelo.js";

/** Modal da chamada: o educador marca quem está presente; ao finalizar, vira um documento do projeto. */
export function ChamadaModal({ projeto, criancas, fotoDe, onCancel, onFinalizar }) {
  const [presentes, setPresentes] = useState([]);
  const alternar = (id) => setPresentes((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const todos = presentes.length === criancas.length;
  return (
    <Modal
      title={`Chamada — ${projeto.nome}`} message="Marque as crianças que estão presentes. Quem ficar sem marca será registrado como ausente."
      confirmLabel="Finalizar chamada" variant="primario" width={560}
      onCancel={onCancel} onConfirm={() => onFinalizar(presentes)}
      extraAction={{ label: todos ? "Desmarcar todos" : "Marcar todos", onClick: () => setPresentes(todos ? [] : criancas.map((c) => c.id)) }}
    >
      <div role="group" aria-label="Crianças do projeto" style={{ border: `1px solid ${col.n100}`, borderRadius: radius.r2, maxHeight: 320, overflowY: "auto", background: col.n0 }}>
        {criancas.map((c, i) => (
          <label key={c.id} style={{ display: "flex", alignItems: "center", gap: sp.s3, padding: "10px 14px", cursor: "pointer", borderTop: i ? `1px solid ${col.n100}` : "none" }}>
            <input type="checkbox" checked={presentes.includes(c.id)} onChange={() => alternar(c.id)} style={{ accentColor: col.g600 }} aria-label={`${c.nome} presente`} />
            <NomeComFoto nome={c.nome} foto={fotoDe?.("crianca", c.id)} size={28} />
            <span style={{ marginLeft: "auto", ...type.legenda, color: presentes.includes(c.id) ? col.g700 : col.n500 }}>{presentes.includes(c.id) ? "Presente" : "Ausente"}</span>
          </label>
        ))}
      </div>
      <span role="status" style={{ ...type.legenda, color: col.n600 }}>{presentes.length} de {criancas.length} presentes</span>
    </Modal>
  );
}

function VerChamadaModal({ chamada, onCancel }) {
  const bloco = (titulo, itens) => (
    <div>
      <div style={{ ...type.destaque, color: col.n900, marginBottom: 4 }}>{titulo} ({itens.length})</div>
      {itens.length ? <ul style={{ margin: 0, paddingLeft: 20, ...type.corpoCompacto, color: col.n700 }}>{itens.map((x) => <li key={x.id}>{x.nome}</li>)}</ul> : <span style={{ ...type.corpoCompacto, color: col.n500 }}>Ninguém.</span>}
    </div>
  );
  return (
    <Modal title={`Chamada de ${brDeIso(chamada.dataISO)}`} message={`${chamada.projetoNome} · ${chamada.hora} · feita por ${chamada.feitaPor}`} onCancel={onCancel} onConfirm={onCancel} confirmLabel="Fechar" variant="primario" width={520}
      extraAction={{ label: "Baixar (.csv)", onClick: () => baixarChamada(chamada) }}>
      {bloco("Presentes", chamada.presentes)}
      {bloco("Ausentes", chamada.ausentes)}
      <div><Button small variant="secundario" icon={Printer} onClick={() => imprimirChamada(chamada)}>Imprimir / salvar em PDF</Button></div>
    </Modal>
  );
}

/** Aba "Chamadas" do projeto: os documentos já gerados. */
export function ProjetoChamadas({ chamadas, onToast }) {
  const [aberta, setAberta] = useState(null);
  const rows = chamadas.map((c) => ({ ...c, quando: `${brDeIso(c.dataISO)} ${c.hora}`, resumo: resumoDaChamada(c) }));
  return (
    <>
      <DataTable
        rows={rows} loading={false} onRowClick={setAberta}
        searchPlaceholder="Buscar chamada" searchKeys={["quando", "feitaPor"]}
        emptyPrimeiro="Nenhuma chamada feita neste projeto ainda."
        exportName="chamadas-do-projeto.csv" onToast={onToast} footerLabel="chamadas"
        columns={[
          { key: "quando", label: "Data" },
          { key: "feitaPor", label: "Feita por" },
          { key: "resumo", label: "Resultado" },
          { key: "acoes", label: "", sortable: false, align: "right", acao: true, render: (r) => (
            <div style={{ display: "flex", gap: sp.s2, justifyContent: "flex-end" }}>
              <Button small variant="secundario" onClick={() => setAberta(r)}>Abrir</Button>
              <Button small variant="secundario" icon={Download} aria={{ "aria-label": `Baixar chamada de ${r.quando}` }} onClick={() => baixarChamada(r)}>.csv</Button>
            </div>
          ) },
        ]}
      />
      {aberta && <VerChamadaModal chamada={aberta} onCancel={() => setAberta(null)} />}
    </>
  );
}
