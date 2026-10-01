// Modelos das fichas disponibilizadas pelo parceiro (pasta "Documentos disponibilizados pelo parceiro").
// Cada ficha tem um alvo ("crianca" ou "pessoa") ao qual é associada ao final do preenchimento.
// Tipos de campo: texto, data, numero, area, selecao, opcao (uma escolha), multi (várias), grade (horários).

const texto = (k, label, w = "metade") => ({ k, label, tipo: "texto", w });
const data = (k, label, w = "terco") => ({ k, label, tipo: "data", w });
const numero = (k, label, w = "terco") => ({ k, label, tipo: "numero", w });
const area = (k, label, linhas = 4) => ({ k, label, tipo: "area", w: "inteira", linhas });
const opcao = (k, label, opcoes, w = "inteira") => ({ k, label, tipo: "opcao", opcoes, w });
const multi = (k, label, opcoes, w = "inteira") => ({ k, label, tipo: "multi", opcoes, w });
const selecao = (k, label, opcoes, w = "metade") => ({ k, label, tipo: "selecao", opcoes, w });

const COR_RACA = ["Preta", "Branca", "Amarela", "Parda", "Indígena", "Outra"];
const DIAS_UTEIS = ["2ª Feira", "3ª Feira", "4ª Feira", "5ª Feira", "6ª Feira"];
const grade = (k, label, colunas) => ({ k, label, tipo: "grade", linhas: ["Manhã", "Tarde"], colunas, w: "inteira" });

const DADOS_PESSOAIS = [
  texto("nome", "Nome completo", "inteira"),
  opcao("sexo", "Sexo", ["F", "M"]),
  texto("endereco", "Endereço"), texto("numero", "Nº", "terco"),
  texto("bairro", "Bairro", "terco"), texto("cep", "CEP", "terco"), texto("cidade", "Cidade", "terco"),
  texto("telefone", "Telefone", "terco"), texto("celular", "Celular", "terco"), texto("email", "E-mail", "terco"),
  texto("pai", "Pai"), texto("mae", "Mãe"),
  data("nascimento", "Data de nascimento"), texto("naturalidade", "Naturalidade", "terco"), texto("estadoCivil", "Estado civil", "terco"),
  texto("cpf", "CPF", "terco"), texto("identidade", "Identidade nº", "terco"), texto("orgaoExpedidor", "Órgão expedidor", "terco"),
  data("emissao", "Emissão"), texto("pis", "PIS", "terco"), texto("ctps", "CTPS", "terco"),
  opcao("corRaca", "Cor/Raça", COR_RACA),
];

const FORMACAO = [
  texto("medioCurso", "Ensino médio — curso"), texto("medioInstituicao", "Ensino médio — instituição"),
  texto("superiorCursando", "Ensino superior (cursando) — curso"), texto("superiorSemestre", "Semestre", "terco"),
  texto("superiorInstituicao", "Instituição"),
  opcao("superiorLicenciatura", "Licenciatura (cursando)", ["Sim", "Não"]),
  texto("completoCurso", "Ensino superior (completo) — curso"), texto("completoHabilitacao", "Habilitação"),
  opcao("completoLicenciatura", "Licenciatura (completo)", ["Sim", "Não"]),
  texto("anoConclusao", "Ano de conclusão", "terco"), texto("completoInstituicao", "Instituição"),
  opcao("posGraduacao", "Pós-graduação", ["Especialização", "Mestrado", "Doutorado"]),
  texto("posCurso", "Pós-graduação — curso"),
  area("outrosCursos", "Outros cursos (formação continuada de no mínimo 40 horas)", 3),
];

const FILHOS = [
  texto("filho1Nome", "Filho(a) 1 — nome"), data("filho1Nasc", "Data de nascimento"), texto("filho1Certidao", "Certidão nº / livro / folha / zona"),
  texto("filho2Nome", "Filho(a) 2 — nome"), data("filho2Nasc", "Data de nascimento"), texto("filho2Certidao", "Certidão nº / livro / folha / zona"),
  texto("filho3Nome", "Filho(a) 3 — nome"), data("filho3Nasc", "Data de nascimento"), texto("filho3Certidao", "Certidão nº / livro / folha / zona"),
];

const DADOS_BANCARIOS = [texto("banco", "Banco", "terco"), texto("conta", "Conta bancária nº", "terco"), texto("agencia", "Agência", "terco")];

export const FICHAS = [
  {
    key: "evolucao", titulo: "Ficha de Evolução", alvo: "crianca",
    descricao: "Registro de atendimento e encaminhamentos de um educando.",
    secoes: [{
      titulo: "Atendimento",
      campos: [
        data("data", "Data", "metade"), texto("programa", "Educando/Programa"),
        area("registro", "Registro de atendimento", 8),
        area("encaminhamento", "Encaminhamento", 4),
        texto("tecnico", "Técnico responsável pelo atendimento", "inteira"),
      ],
    }],
  },
  {
    key: "educando", titulo: "Cadastro de Educandos", alvo: "crianca",
    descricao: "Dados pessoais, escolares, familiares e socioeconômicos do educando.",
    secoes: [
      {
        titulo: "Dados pessoais",
        campos: [
          opcao("programa", "Serviço/Programa", ["SCFV/Grupo Divertidamente", "SCFV/Grupo Adolescer", "SCFV/TE", "Aprendiz", "NH"]),
          data("ingresso", "Data de ingresso"), texto("numeroEducando", "Nº do educando", "terco"),
          texto("nome", "Nome", "inteira"), numero("idade", "Idade"), data("nascimento", "Data de nascimento"),
          texto("nis", "NIS", "terco"), texto("cpf", "CPF", "terco"), texto("rg", "RG", "terco"), texto("ctps", "CTPS", "terco"),
          opcao("cor", "Cor (autodeclarada pela criança ou adolescente)", ["Branca", "Preta", "Parda", "Oriental", "Indígena", "Não sabe", "Outra"]),
          texto("endereco", "Endereço", "inteira"), texto("telefones", "Telefones para contato", "inteira"),
          opcao("encaminhamento", "Encaminhamento", ["Ação Rua", "CREAS Leste", "CRAS Leste II", "CRAS Leste I", "CRAS Partenon", "SAF AELCA", "SAF Santa Rita", "Escola", "Conselho Tutelar", "Espontâneo", "Outro"]),
        ],
      },
      {
        titulo: "Dados escolares",
        campos: [
          texto("escola", "Escola"), texto("ano", "Ano", "terco"), opcao("turno", "Turno", ["Manhã", "Tarde", "Noite"], "terco"),
          texto("repetencia", "Repetência (registrar ano e número de vezes)", "inteira"),
        ],
      },
      {
        titulo: "Responsável familiar",
        campos: [
          texto("respNome", "Nome"), texto("respVinculo", "Vínculo"),
          texto("respCpf", "CPF", "terco"), texto("respRg", "RG", "terco"), texto("respProfissao", "Profissão", "terco"),
          opcao("respTrabalho", "Tipo de trabalho", ["Aposentada", "Do lar", "Formal", "Informal", "Situação de desemprego"]),
          texto("respLocal", "Local de trabalho"), texto("respFone", "Fone do trabalho"),
          opcao("respEscolaridade", "Escolaridade", ["Fundamental incompleto", "Fundamental completo", "Médio incompleto", "Médio completo", "Superior incompleto", "Superior completo"]),
          texto("respSerie", "Estudou até o ano/série", "inteira"),
        ],
      },
      {
        titulo: "Situação socioeconômica",
        campos: [
          numero("pessoasFamilia", "Nº de pessoas na família"), texto("renda", "Renda familiar"),
          opcao("transferenciaRenda", "Participa de programa de transferência de renda?", ["Bolsa Família", "BPC", "Outro"]),
          opcao("moradia", "Moradia", ["Alugada", "Cedida", "Própria regularizada", "Própria não regularizada"]),
        ],
      },
      {
        titulo: "Motivo do ingresso",
        campos: [
          multi("motivos", "Situações identificadas", [
            "Não está em situação prioritária", "Em situação de isolamento", "Trabalho infantil", "Vivência de violência e/ou negligência",
            "Fora da escola ou com defasagem escolar superior a 2 anos", "Em situação de acolhimento", "Em cumprimento de MSE em meio aberto",
            "Egresso de medidas socioeducativas", "Situação de abuso e/ou exploração sexual", "Com medidas de proteção do ECA",
            "Criança/adolescente em situação de rua", "Vulnerabilidade relacionada a pessoa com deficiência", "Dificuldade de aprendizagem",
          ]),
          multi("trabalhoInfantil", "Se trabalho infantil, qual?", [
            "Mendicância", "Carga e descarga", "Tráfico de substâncias psicoativas", "Seleção e beneficiamento de materiais recicláveis",
            "Exploração sexual", "Limpeza de pátio (jardinagem)", "Trabalho doméstico", "Transporte de pessoas ou animais de pequeno porte (carroça)",
            "Cuidado de crianças e idosos", "Construção civil", "Trabalho em feiras", "Trabalho relativo à pesca", "Flanelinha – guardador de carros", "Trabalho rural",
          ]),
        ],
      },
      {
        titulo: "Saúde",
        campos: [texto("doencaCronica", "Possui alguma doença crônica?", "inteira"), texto("medicamento", "Uso de medicamento contínuo?", "inteira"), area("saudeObs", "Observações", 3)],
      },
      {
        titulo: "Entrevista do Serviço Social e prontuário",
        campos: [
          texto("entrevistadoPor", "Entrevista realizada por"), data("entrevistaData", "Data da entrevista"),
          area("intervencaoUsuario", "Intervenções com o usuário", 4), area("intervencaoFamilia", "Intervenção com a família", 4),
        ],
      },
    ],
  },
  {
    key: "ingresso", titulo: "Ingresso de Educadores e Funcionários", alvo: "pessoa",
    descricao: "Ficha de ingresso de educadores e funcionários do MDCA.",
    secoes: [
      { titulo: "Dados pessoais", campos: [
        ...DADOS_PESSOAIS,
        texto("registroProfissional", "Registro profissional"), texto("orgaoFiscalizador", "Órgão fiscalizador"),
        texto("inscricaoMunicipal", "Inscrição municipal"), texto("inscricaoRgps", "Inscrição RGPS"),
        opcao("certidao", "Certidão", ["Nascimento", "Casamento"]), texto("certidaoNumero", "Número", "terco"),
        texto("certidaoLivro", "Livro", "terco"), texto("certidaoFolha", "Folha", "terco"),
        data("certidaoEmissao", "Data de emissão"), texto("certidaoCartorio", "Cartório", "terco"), texto("certidaoZona", "Zona", "terco"),
      ] },
      { titulo: "Formação", campos: FORMACAO },
      { titulo: "Filhos menores de 14 anos", campos: FILHOS },
      { titulo: "Dados financeiros", campos: DADOS_BANCARIOS },
      { titulo: "Documentos necessários", campos: [multi("documentos", "Documentos entregues", ["Carteira de trabalho", "Nº do PIS", "1 foto", "Xerox comprovante de residência", "Xerox RG e CPF", "Xerox certidão de conclusão de curso"])] },
      { titulo: "Da instituição preencher", campos: [
        texto("centroCusto", "Centro de custo / projeto"), texto("tipoServico", "Tipo de serviço"),
        opcao("contrato", "Contrato", ["Por tempo indeterminado", "Por tempo determinado"]),
        data("admissao", "Data de admissão", "metade"), data("termino", "Data de término", "metade"),
        opcao("local", "Local de prestação", ["Vidal de Negreiros", "Rua dos Burgueses"]),
        grade("horario", "Horário de trabalho", [...DIAS_UTEIS, "Sábado"]),
      ] },
    ],
  },
  {
    key: "autonomo", titulo: "Autônomo", alvo: "pessoa",
    descricao: "Ficha de cadastro de profissional autônomo.",
    secoes: [
      { titulo: "Dados pessoais", campos: [
        ...DADOS_PESSOAIS, texto("cnpj", "CNPJ"), texto("registroProfissional", "Registro profissional"), texto("orgaoFiscalizador", "Órgão fiscalizador"),
        texto("inscricaoMunicipal", "Inscrição municipal"), texto("inscricaoRgps", "Inscrição RGPS"),
        opcao("certidao", "Certidão", ["Nascimento", "Casamento"]), texto("certidaoNumero", "Número", "terco"),
        texto("certidaoLivro", "Livro", "terco"), texto("certidaoFolha", "Folha", "terco"),
        data("certidaoEmissao", "Data de emissão"), texto("certidaoCartorio", "Cartório", "terco"), texto("certidaoZona", "Zona", "terco"),
      ] },
      { titulo: "Formação", campos: FORMACAO },
      { titulo: "Serviço e dados bancários", campos: [texto("servico", "Serviço prestado", "inteira"), data("inicio", "Início"), ...DADOS_BANCARIOS] },
    ],
  },
  {
    key: "trabalho", titulo: "Trabalho MDCA — Funcionário ou Autônomo", alvo: "pessoa",
    descricao: "Cadastro de trabalho no MDCA para funcionário (CLT) ou autônomo (RPCI).",
    secoes: [
      { titulo: "Dados pessoais", campos: [
        ...DADOS_PESSOAIS.filter((c) => !["sexo", "email"].includes(c.k)), texto("email", "E-mail", "terco"),
        texto("escolaridade", "Escolaridade"), texto("curso", "Curso"), texto("instituicao", "Instituição"),
      ] },
      { titulo: "Filhos menores de 14 anos", campos: [texto("filhoNome", "Nome do filho"), data("filhoNasc", "Data de nascimento"), texto("filhoCpf", "CPF", "terco")] },
      { titulo: "Dados financeiros (Banrisul de preferência)", campos: DADOS_BANCARIOS },
      { titulo: "Para a instituição preencher", campos: [
        texto("centroCusto", "Centro de custo / projeto"), texto("cargo", "Cargo"),
        opcao("vinculo", "Vínculo", ["Prestação de serviço por RPCI", "Contrato pessoa física — CLT"]),
        data("inicio", "Data de início", "metade"), texto("local", "Local"),
        texto("chSemanal", "CH semanal", "metade"), texto("horasMensais", "Total de horas mensal", "metade"),
        grade("horario", "Horário de trabalho", [...DIAS_UTEIS, "Total"]),
      ] },
    ],
  },
  {
    key: "admissao", titulo: "Admissão PRRS", alvo: "pessoa",
    descricao: "Admissão de funcionário (adolescente aprendiz — Procuradoria da República no RS).",
    secoes: [
      { titulo: "Dados e documentos do empregado", campos: [
        texto("nome", "Nome", "inteira"), texto("endereco", "Endereço"), texto("bairro", "Bairro", "terco"), texto("complemento", "Complemento", "terco"),
        texto("municipio", "Município", "terco"), texto("uf", "UF", "terco"), texto("cep", "CEP", "terco"), texto("fone", "Fone de contato", "terco"),
        opcao("instrucao", "Grau de instrução", ["Não alfabetizado", "Até a 4ª série incompleta", "4ª série completa", "5ª a 8ª série incompleta", "1º grau completo", "2º grau incompleto", "2º grau completo", "Superior incompleto", "Superior completo"]),
        opcao("corRaca", "Cor/Raça (para a RAIS)", ["0 – Indígena", "2 – Branca", "4 – Preta", "6 – Amarela", "8 – Parda"]),
        opcao("estadoCivil", "Estado civil", ["Solteiro", "Casado", "Divorciado", "Viúvo", "Outro"]),
      ] },
      { titulo: "Contrato", campos: [
        data("admissao", "Data da admissão", "metade"), data("termino", "Data de término", "metade"),
        numero("diasExperiencia", "Dias de contrato de experiência (se adolescente, informar)", "metade"),
        texto("funcao", "Função", "metade"), texto("salario", "Salário (R$)", "metade"), texto("projeto", "Nome do projeto", "metade"),
        opcao("insalubridade", "Insalubridade", ["10%", "20%", "40%", "Nenhuma"]),
        texto("horario", "Horário de trabalho", "inteira"),
        opcao("valeTransporte", "Vale transporte", ["Sim", "Não"]), numero("valeQuantidade", "Quantidade"), texto("valeCusto", "Custo da passagem (R$)", "terco"),
      ] },
      { titulo: "Documentos entregues", campos: [
        multi("documentos", "Entregues", [
          "Carteira de trabalho e previdência social", "1 foto 3x4", "Atestado de saúde (ocupacional)", "Fotocópia do CPF", "Fotocópia da identidade (RG)",
          "Fotocópia do título de eleitor", "Registro de nascimento de filhos menores de 14 anos", "Carteira de vacinas de filhos menores de 7 anos",
          "Comprovante de frequência escolar/matrícula de filhos maiores de 7 anos", "Relação de dependentes do imposto de renda com comprovantes",
        ]),
        area("observacoes", "Observações", 3),
      ] },
    ],
  },
  {
    key: "voluntario", titulo: "Voluntários — Ingresso ou Atualização", alvo: "pessoa",
    descricao: "Cadastro e termo de adesão para trabalho voluntário.",
    secoes: [
      { titulo: "Dados pessoais", campos: [texto("nome", "Nome", "inteira"), texto("telefones", "Telefones"), texto("email", "E-mail"), texto("endereco", "Endereço", "inteira")] },
      { titulo: "Escolaridade e formação", campos: [
        opcao("fundamental", "Ensino fundamental", ["Incompleto", "Em curso", "Completo"]),
        opcao("medio", "Ensino médio", ["Incompleto", "Em curso", "Completo"]),
        opcao("superior", "Ensino superior", ["Incompleto", "Em curso", "Completo"]), texto("superiorCurso", "Curso", "inteira"),
        texto("outrosFormacao", "Outros", "inteira"),
      ] },
      { titulo: "Experiência profissional", campos: [texto("expFuncao", "Função", "terco"), texto("expPeriodo", "Período", "terco"), texto("expLocal", "Local", "terco")] },
      { titulo: "Sobre o trabalho voluntário", campos: [
        texto("area", "Área ou trabalho de interesse", "inteira"), area("motivacao", "Motivação (o que motiva você a realizar trabalho voluntário)", 3),
        numero("horas", "Disponibilidade (nº de horas)", "metade"), opcao("periodicidade", "Periodicidade", ["Semanal", "Quinzenal", "Mensal"]),
      ] },
      { titulo: "Termo de adesão", campos: [
        texto("rg", "RG", "terco"), texto("cpf", "CPF", "terco"), data("nascimento", "Data de nascimento"),
        texto("naturalidade", "Naturalidade", "terco"), texto("nacionalidade", "Nacionalidade", "terco"), texto("estadoCivil", "Estado civil", "terco"),
        texto("profissao", "Profissão", "inteira"), texto("endResidencial", "Endereço residencial", "inteira"), texto("telResidencial", "Telefone", "terco"),
        texto("endProfissional", "Endereço profissional"), texto("telProfissional", "Telefone profissional", "terco"), texto("celular", "Celular", "terco"),
        texto("referenciaMdca", "Pessoa de referência no MDCA", "inteira"),
        area("observacoes", "Observações", 3),
      ] },
    ],
  },
];
