import { fx } from "../design/tokens.js";

// Datas de nascimento de exemplo, calculadas a partir de hoje para os aniversários
// sempre aparecerem perto da data atual no calendário (idade atual, dias até o aniversário).
const nascimentoEm = (idadeAtual, diasAteAniversario) => {
  const d = new Date();
  d.setDate(d.getDate() + diasAteAniversario);
  return `${d.getFullYear() - idadeAtual - 1}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const CONTAS_INICIAIS = [
  { id: 1, nome: "Camila Moraes", email: "financeiro@mdca.org.br", senha: "mdca", acessos: ["financeiro"], perfil: "financeiro", projetos: [1, 2], nascimento: nascimentoEm(34, 12) },
  { id: 2, nome: "Rui Albuquerque", email: "adm@mdca.org.br", senha: "mdca", acessos: ["administrativo"], perfil: "administrativo", superior: true, projetos: [1, 2, 3], nascimento: nascimentoEm(41, 27) },
  { id: 3, nome: "Marina Prado", email: "psicologia@mdca.org.br", senha: "mdca", acessos: ["psicologia"], perfil: "psicologo", projetos: [1, 3], nascimento: nascimentoEm(29, 1) },
  { id: 4, nome: "Tiago Nunes", email: "tiago@mdca.org.br", senha: "mdca", acessos: ["psicologia"], perfil: "psicologo", projetos: [2], nascimento: nascimentoEm(37, 45) },
];

const PROJETOS_INICIAIS = [
  { id: 1, nome: "Reforço escolar — Mathias Velho", coordenador: "Camila Moraes", status: "Em andamento", inicio: "02/02", tarefas: 12, anotacoes: 5, progresso: 65, atualizado: "Atualizado há 1 dia", capa: fx.g400 },
  { id: 2, nome: "Oficina de música — Guajuviras", coordenador: "Rui Albuquerque", status: "Em andamento", inicio: "15/03", tarefas: 8, anotacoes: 3, progresso: 30, atualizado: "Atualizado há 3 dias", capa: fx.g500 },
  { id: 3, nome: "Acolhimento psicossocial", coordenador: "Marina Prado", status: "Em andamento", inicio: "08/04", tarefas: 4, anotacoes: 1, progresso: 10, atualizado: "Atualizado hoje", capa: fx.g700 },
];

const CRIANCAS_INICIAIS = [
  { id: 1, nome: "Ana Clara Souza", idade: 9, nascimento: nascimentoEm(9, 5), responsavel: "Maria Souza", projetoId: 1 },
  { id: 2, nome: "Bruno M. R.", idade: 11, nascimento: nascimentoEm(11, 20), responsavel: "José Ribeiro", projetoId: 1 },
  { id: 3, nome: "Carla T. P.", idade: 8, nascimento: nascimentoEm(8, 34), responsavel: "Patrícia Pires", projetoId: 2 },
  { id: 4, nome: "Diego A. L.", idade: 13, nascimento: nascimentoEm(13, 62), responsavel: "Ana Lima", projetoId: 3 },
];

export { CONTAS_INICIAIS, PROJETOS_INICIAIS, CRIANCAS_INICIAIS };
