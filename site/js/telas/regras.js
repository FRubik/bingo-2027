import { dataCurta, el } from "../util.js";

export function regras({ config, itens }) {
  const { limites: l, pontos: p } = config;
  const data = (d) => dataCurta(d, config.fuso);
  const lista = (...textos) => el("ul", {}, textos.map((t) => el("li", {}, t)));
  return [
    el("h1", {}, "Regras"),
    el("p", {}, `Escolha ${l.itens} coisas que podem acontecer no automobilismo em ${config.edicao}. Quando uma acontece, todas as cartelas que têm esse item pontuam.`),
    el("h2", {}, "A cartela"),
    lista(
      `São ${l.itens} itens diferentes, de uma lista de ${itens.length}.`,
      `No máximo ${l.max_por_nivel.facil} fáceis e ${l.max_por_nivel.medio} médios. Difíceis, quantos quiser.`,
      `No máximo ${l.max_por_categoria} itens da mesma categoria, e pelo menos ${l.min_categorias} categorias.`,
      "Uma cartela por pessoa. Depois de aprovada, não troca."),
    el("h2", {}, "Datas"),
    lista(
      `O jogo vale de ${data(config.inicio)} a ${data(config.fim)}. O que acontecer antes não conta.`,
      `Dá para enviar cartela até ${data(config.inscricoes_ate)}, inclusive antes de o jogo começar.`,
      `A partir de ${data(config.canal_fechado.desde)}, o canal #bingo-${config.edicao} fecha nos fins de semana de corrida, ${config.canal_fechado.periodo} (horário de Brasília), para ninguém escolher itens com a corrida já em andamento.`,
      "Um item só pontua se acontecer depois do envio da sua cartela. Vale a hora da mensagem no Discord, não a da aprovação."),
    el("h2", {}, "Pontos"),
    el("table", { style: "max-width:420px" }, el("tbody", {}, [
      ["Item fácil", p.facil], ["Item médio", p.medio], ["Item difícil", p.dificil],
      ["Linha, coluna ou diagonal completa", `+${p.linha}`], ["Cartela cheia", `+${p.cartela_cheia}`],
      ["Primeira cartela a ficar cheia", `+${p.primeira_cheia} extras`],
    ].map(([t, n]) => el("tr", {}, el("td", {}, t), el("td", { class: "num" }, String(n)))))),
    el("p", { class: "fraco", style: "margin-top:10px" }, "Os bônus se somam. Se duas pessoas completarem com o mesmo acontecimento, as duas ganham o bônus de primeira."),
    el("h2", {}, "Desempate"),
    el("ol", {}, ["Quem completou a primeira linha antes.", "Mais itens difíceis marcados.", "Mais itens marcados.", "Quem enviou a cartela antes."]
      .map((t) => el("li", {}, t))),
    el("h2", {}, "Como interpretar os itens"),
    lista(
      "Vale o resultado oficial da categoria. Se uma punição mudar o resultado, a staff corrige. Ninguém precisa ter assistido: tudo é conferido pelo resultado ou por notícia.",
      "“3 GPs”, “3 corridas” e “vencedores diferentes” querem dizer essa quantidade ou mais. A contagem começa com o jogo, igual para todos.",
      "F1 e MotoGP: só corridas de domingo. Sprint não conta.",
      "NASCAR: só a Cup Series, em corridas que valem pontos.",
      "Fórmula E, F2, F3 e Stock Car: qualquer corrida que valha pontos.",
      "IMSA e WEC: “geral” é a classificação absoluta, não a da classe.",
      "Voltas em Le Mans são as do vencedor geral. Com 380 exatas, não vale.",
      "Verstappen em Daytona: vale o top 3 da classe dele nas 24h de janeiro.",
      "Estreante é quem a própria categoria classifica assim.",
      "“Largou em” é a posição no grid oficial, já com punições.",
      "Troca de titular é substituição definitiva. Ausência por doença ou lesão não conta.",
      "Troca de motos é corrida em que a mudança de pista levou pilotos a trocar de moto."),
  ];
}
