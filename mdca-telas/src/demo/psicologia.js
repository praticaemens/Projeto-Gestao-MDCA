// Listas fixas do banco de dados usadas nos campos "pílula" da Ficha de Evolução
const PROGRAMAS = ["Reforço Escolar", "Oficina de Música", "Acolhimento Psicossocial", "Esporte e Lazer"];
const TECNICOS = ["Luana Pacheco da Silva", "Marina Prado", "Tiago Nunes", "Rui Albuquerque"];

const ATENDIMENTOS_INICIAIS = [
  { id: 1, data: "10/07", crianca: "Ana L. S.", psicologo: "Marina Prado", projetoId: 3, tipo: "Individual", status: "Concluído" },
  { id: 2, data: "17/07", crianca: "Bruno M. R.", psicologo: "Marina Prado", projetoId: 1, tipo: "Familiar", status: "Concluído" },
  { id: 3, data: "05/08", crianca: "Carla T. P.", psicologo: "Tiago Nunes", projetoId: 2, tipo: "Individual", status: "Agendado" },
];

export { PROGRAMAS, TECNICOS, ATENDIMENTOS_INICIAIS };
