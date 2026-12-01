// Dados fictícios inseridos na primeira vez que a API liga (tabelas vazias).
// Nomes e situações são inventados: o app trata dados de crianças acolhidas (LGPD/ECA).
// "tom" é o nome de uma cor do app (verde, coral, azul, roxo, amarelo, vermelho).

/** "2026-03-12" a partir de hoje + dias/meses. */
function dataRelativa({ dias = 0, meses = 0 } = {}) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setMonth(d.getMonth() + meses);
  d.setDate(d.getDate() + dias);
  const dois = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export const acolhidosIniciais = [
  {
    id: "a1", nome: "Ana Clara S.", iniciais: "AC", idade: "2 anos", municipio: "Criciúma", faixa: "crianca", tom: "coral",
    etiquetas: [{ texto: "Medicação", tom: "coral" }], acolhidoEm: "2026-03-12",
    alergia: "Proteína do leite de vaca (APLV)",
    medicacoes: [{ nome: "Amoxicilina 250mg/5ml", posologia: "5 ml · de 8 em 8h · até 22/10", proximoHorario: "14:00" }],
    comportamento: "Adaptada à rotina, dorme bem após o almoço. Chora na troca de plantão.",
    documentos: ["Certidão", "Cartão SUS", "Vacinas", "Portfólio"],
  },
  {
    id: "a2", nome: "Pedro H.", iniciais: "PH", idade: "8 meses", municipio: "Criciúma", faixa: "bebe", tom: "azul",
    etiquetas: [{ texto: "Bebê", tom: "azul" }], acolhidoEm: "2026-07-03",
    medicacoes: [{ nome: "Paracetamol gotas", posologia: "Se febre acima de 37,8 °C", proximoHorario: "16:00" }],
    comportamento: "Mamadeira a cada 3h. Sono leve à noite.",
    documentos: ["Certidão", "Cartão SUS", "Vacinas"],
  },
  {
    id: "a3", nome: "Júlia M.", iniciais: "JM", idade: "9 anos", municipio: "Siderópolis", faixa: "crianca", tom: "roxo",
    etiquetas: [{ texto: "Escola", tom: "roxo" }], acolhidoEm: "2025-11-20", medicacoes: [],
    comportamento: "Acorda à noite com frequência. Gosta de desenhar.",
    escola: "4º ano · E.E.B. (turno matutino)",
    documentos: ["Certidão", "Cartão SUS", "Boletim"],
  },
  {
    id: "a4", nome: "Lucas", iniciais: "LU", idade: "7 anos", municipio: "Nova Veneza", faixa: "crianca", tom: "verde",
    etiquetas: [{ texto: "Irmãos", tom: "verde" }, { texto: "Escola", tom: "roxo" }], acolhidoEm: "2026-05-08", medicacoes: [],
    comportamento: "Muito ligado ao irmão Mateus.",
    escola: "2º ano · turno matutino",
    documentos: ["Certidão", "Cartão SUS"],
  },
  {
    id: "a5", nome: "Mateus", iniciais: "MA", idade: "10 anos", municipio: "Nova Veneza", faixa: "crianca", tom: "verde",
    etiquetas: [{ texto: "Irmãos", tom: "verde" }, { texto: "Escola", tom: "roxo" }], acolhidoEm: "2026-05-08", medicacoes: [],
    comportamento: "Ajuda com o irmão mais novo. Gosta de futebol.",
    escola: "5º ano · turno matutino",
    documentos: ["Certidão", "Cartão SUS"],
  },
  {
    id: "a6", nome: "Beatriz S.", iniciais: "BS", idade: "15 anos", municipio: "Criciúma", faixa: "adolescente", tom: "amarelo",
    etiquetas: [{ texto: "Escola", tom: "roxo" }], acolhidoEm: "2025-08-01", medicacoes: [],
    comportamento: "Responsável, participa do curso de informática às quintas.",
    escola: "1º ano do Ensino Médio · turno vespertino",
    documentos: ["Certidão", "RG", "Cartão SUS", "Boletim"],
  },
  {
    id: "a7", nome: "Sofia R.", iniciais: "SR", idade: "4 anos", municipio: "Criciúma", faixa: "crianca", tom: "coral",
    etiquetas: [], acolhidoEm: "2026-09-15", medicacoes: [],
    comportamento: "Ainda em adaptação. Gosta de histórias antes de dormir.",
    documentos: ["Certidão"],
  },
];

export function estoqueInicial() {
  return [
    { nome: "Iogurte natural", quantidade: 12, unidade: "un", validade: dataRelativa({ dias: 2 }), minimo: 6, categoria: "Alimentos" },
    { nome: "Leite em pó 800 g", quantidade: 4, unidade: "latas", validade: dataRelativa({ dias: 5 }), minimo: 3, categoria: "Alimentos" },
    { nome: "Pão de forma", quantidade: 3, unidade: "pct", validade: dataRelativa({ dias: 6 }), minimo: 2, categoria: "Alimentos" },
    { nome: "Fermento em pó", quantidade: 1, unidade: "un", validade: dataRelativa({ meses: 8 }), minimo: 3, categoria: "Alimentos" },
    { nome: "Fralda tamanho M", quantidade: 2, unidade: "pct", validade: null, minimo: 5, categoria: "Higiene" },
    { nome: "Arroz 5 kg", quantidade: 9, unidade: "pct", validade: dataRelativa({ meses: 5 }), minimo: 4, categoria: "Alimentos" },
    { nome: "Feijão 1 kg", quantidade: 14, unidade: "pct", validade: dataRelativa({ meses: 7 }), minimo: 6, categoria: "Alimentos" },
    { nome: "Sabonete infantil", quantidade: 10, unidade: "un", validade: dataRelativa({ meses: 18 }), minimo: 4, categoria: "Higiene" },
    { nome: "Detergente", quantidade: 8, unidade: "un", validade: null, minimo: 4, categoria: "Limpeza" },
  ];
}

export function doacoesIniciais() {
  return [
    {
      numero: 1, doador: "Mercado Bom Preço", data: dataRelativa({ dias: -12 }), destino: "Casa",
      itens: [{ descricao: "Cesta básica", quantidade: 4, unidade: "un" }],
    },
    {
      numero: 2, doador: "Paróquia Santa Bárbara", data: dataRelativa({ dias: -5 }), destino: "Bazar",
      itens: [
        { descricao: "Roupas infantis", quantidade: 2, unidade: "sacos" },
        { descricao: "Calçados", quantidade: 6, unidade: "pares" },
      ],
    },
  ];
}
