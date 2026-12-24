// Regras do bingo. Funções puras, sem DOM.
// Espelho de ferramentas/bingo/motor.py: os dois rodam testes/casos.json.

export const LINHAS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
export const NOMES_NIVEL = { facil: "fácil", medio: "médio", dificil: "difícil" };
const PLURAL = { facil: "fáceis", medio: "médios", dificil: "difíceis" };
const FECHADO = { suspenso: "está suspenso", aconteceu: "já aconteceu", impossivel: "não pode mais acontecer" };

const ms = (data) => Date.parse(data);
const erro = (codigo, mensagem) => ({ codigo, mensagem });

export function lerItens(csv) {
  return csv.trim().split(/\r?\n/).slice(1).map((linha) => {
    const [id, categoria, nivel, ...texto] = linha.split(";");
    return { id: Number(id), categoria, nivel, texto: texto.join(";") };
  });
}

function contar(valores) {
  const total = new Map();
  for (const v of valores) total.set(v, (total.get(v) ?? 0) + 1);
  return total;
}

export function validarMontagem(ids, itens, config) {
  const { limites } = config;
  const porId = new Map(itens.map((i) => [i.id, i]));
  const erros = [];
  if (ids.length !== limites.itens) {
    erros.push(erro("quantidade", `A cartela precisa de ${limites.itens} itens e tem ${ids.length}.`));
  }
  const invalidos = ids.filter((id) => !porId.has(id));
  if (invalidos.length) erros.push(erro("id_invalido", `Itens que não existem: ${invalidos.join(", ")}.`));
  const repetidos = [...contar(ids)].filter(([, n]) => n > 1).map(([id]) => id);
  if (repetidos.length) erros.push(erro("repetido", `Itens repetidos: ${repetidos.join(", ")}.`));

  const escolhidos = ids.filter((id) => porId.has(id)).map((id) => porId.get(id));
  const niveis = contar(escolhidos.map((i) => i.nivel));
  for (const [nivel, max] of Object.entries(limites.max_por_nivel)) {
    const n = niveis.get(nivel) ?? 0;
    if (max !== null && n > max) erros.push(erro("max_nivel", `No máximo ${max} ${PLURAL[nivel]}; a cartela tem ${n}.`));
  }
  const categorias = contar(escolhidos.map((i) => i.categoria));
  for (const [categoria, n] of categorias) {
    if (n > limites.max_por_categoria) {
      erros.push(erro("max_categoria", `No máximo ${limites.max_por_categoria} itens de ${categoria}; a cartela tem ${n}.`));
    }
  }
  if (ids.length >= limites.itens && categorias.size < limites.min_categorias) {
    erros.push(erro("min_categorias", `São precisas ${limites.min_categorias} categorias diferentes; a cartela tem ${categorias.size}.`));
  }
  return erros;
}

// Um evento com `corrige` anula o alvo e tudo que o alvo marcou por relação.
// Do mais novo para o mais velho, para uma correção também poder ser anulada.
export function eventosNaoAnulados(eventos) {
  const anulados = new Set();
  const anular = (id) => {
    anulados.add(id);
    for (const e of eventos) if (e.origem === id && !anulados.has(e.id)) anular(e.id);
  };
  for (const e of [...eventos].sort((a, b) => b.id - a.id)) {
    if (!anulados.has(e.id) && e.corrige != null) anular(e.corrige);
  }
  return eventos.filter((e) => !anulados.has(e.id));
}

export function eventosQueValem(eventos, config) {
  return eventosNaoAnulados(eventos)
    .filter((e) => ms(e.ocorreu_em) >= ms(config.inicio) && ms(e.ocorreu_em) <= ms(config.fim))
    .sort((a, b) => ms(a.registrado_em) - ms(b.registrado_em) || a.id - b.id);
}

// Evento que define o status do item (null = aberto). Sem `momento`, o status atual.
export function eventoVigente(item, eventos, config, momento = null) {
  const doItem = eventosQueValem(eventos, config)
    .filter((e) => e.item === item && (momento === null || ms(e.ocorreu_em) <= ms(momento)));
  return primeiraOcorrencia(doItem) ?? doItem.at(-1) ?? null;
}

export const statusDoItem = (item, eventos, config, momento = null) =>
  eventoVigente(item, eventos, config, momento)?.status ?? "aberto";

function primeiraOcorrencia(eventos) {
  return eventos.filter((e) => e.status === "aconteceu")
    .reduce((a, b) => (a && ms(a.ocorreu_em) <= ms(b.ocorreu_em) ? a : b), null);
}

export function ocorrencias(eventos, config) {
  const porItem = new Map();
  for (const e of eventosQueValem(eventos, config)) {
    if (e.status !== "aconteceu") continue;
    const atual = porItem.get(e.item);
    if (!atual || ms(e.ocorreu_em) < ms(atual.ocorreu_em)) porItem.set(e.item, e);
  }
  return porItem;
}

export function validarEnvio(ids, enviadaEm, itens, eventos, config) {
  const erros = validarMontagem(ids, itens, config);
  if (ms(enviadaEm) > ms(config.inscricoes_ate)) {
    erros.push(erro("inscricoes_encerradas", "As inscrições já tinham encerrado na hora do envio."));
  }
  const porId = new Map(itens.map((i) => [i.id, i]));
  for (const id of new Set(ids)) {
    const status = statusDoItem(id, eventos, config, enviadaEm);
    if (porId.has(id) && status !== "aberto") {
      erros.push(erro("item_fechado", `O item ${id} (${porId.get(id).texto}) ${FECHADO[status]}.`));
    }
  }
  return erros;
}

export function itensRelacionados(item, eventos, config) {
  const aconteceram = ocorrencias(eventos, config);
  return (config.itens_relacionados[item] ?? []).filter((id) => !aconteceram.has(id));
}

const verificador = (ids) =>
  String(ids.reduce((soma, id, i) => soma + (i + 1) * id, 0) % 97).padStart(2, "0");
const prefixo = (config) => `BINGO${String(config.edicao).slice(-2)}`;

export const gerarCodigo = (ids, config) => `${prefixo(config)}.${ids.join("-")}.${verificador(ids)}`;

// O que a pessoa posta no Discord. Fica numa linha só porque o formulário do GitHub não aceita quebra.
export const montarMensagem = (apelido, ids, config) => `${apelido} | ${gerarCodigo(ids, config)}`;

// Devolve os 9 ids, ou null se não houver código válido no texto.
export function lerCodigo(texto, config) {
  const n = config.limites.itens - 1;
  const achado = texto.match(new RegExp(`${prefixo(config)}\\.(\\d+(?:-\\d+){${n}})\\.(\\d{2})(?!\\d)`, "i"));
  if (!achado) return null;
  const ids = achado[1].split("-").map(Number);
  return verificador(ids) === achado[2] ? ids : null;
}

// Pontos de uma cartela sozinha. O bônus da primeira cheia depende das outras e entra no ranking.
export function pontuar(cartela, itens, eventos, config) {
  const { pontos: valor } = config;
  const porId = new Map(itens.map((i) => [i.id, i]));
  const aconteceram = ocorrencias(eventos, config);
  const marcas = cartela.itens.map((id) => {
    const e = aconteceram.get(id);
    return e && ms(e.ocorreu_em) > ms(cartela.enviada_em) ? e : null;
  });
  const marcados = marcas.filter(Boolean).length;
  const linhas = LINHAS.filter((l) => l.every((p) => marcas[p]));
  const cheia = marcados === config.limites.itens;
  const pontosItens = cartela.itens.reduce((s, id, p) => s + (marcas[p] ? valor[porId.get(id).nivel] : 0), 0);
  const pontosLinhas = linhas.length * valor.linha;
  const pontosCheia = cheia ? valor.cartela_cheia : 0;
  const horas = linhas.map((l) => Math.max(...l.map((p) => ms(marcas[p].ocorreu_em))));
  return {
    pontos: pontosItens + pontosLinhas + pontosCheia,
    pontosItens, pontosLinhas, pontosCheia,
    marcas, marcados, linhas, cheia,
    dificeis: cartela.itens.filter((id, p) => marcas[p] && porId.get(id).nivel === "dificil").length,
    completouEm: cheia ? Math.max(...marcas.map((e) => ms(e.ocorreu_em))) : null,
    primeiraLinha: horas.length ? Math.min(...horas) : null,
  };
}

export function pontosDosItens(ids, itens, config) {
  const porId = new Map(itens.map((i) => [i.id, i]));
  return ids.reduce((s, id) => s + config.pontos[porId.get(id).nivel], 0);
}

export const bonusMaximo = ({ pontos }) => LINHAS.length * pontos.linha + pontos.cartela_cheia + pontos.primeira_cheia;

export const pontosMaximos = (ids, itens, config) => pontosDosItens(ids, itens, config) + bonusMaximo(config);

// A maior pontuação que uma cartela pode ter: enche com os níveis que valem mais, até o limite de cada um.
export function recorde(config) {
  const { limites, pontos } = config;
  let vagas = limites.itens;
  let total = bonusMaximo(config);
  for (const [nivel, max] of Object.entries(limites.max_por_nivel).sort(([a], [b]) => pontos[b] - pontos[a])) {
    const n = Math.min(vagas, max ?? vagas);
    total += n * pontos[nivel];
    vagas -= n;
  }
  return total;
}

function comparar(a, b) {
  const linha = (r) => r.primeiraLinha ?? Number.MAX_SAFE_INTEGER;
  return b.pontos - a.pontos || linha(a) - linha(b) || b.dificeis - a.dificeis ||
    b.marcados - a.marcados || ms(a.cartela.enviada_em) - ms(b.cartela.enviada_em);
}

export function ranking(cartelas, itens, eventos, config) {
  const lista = cartelas.map((cartela) => ({ cartela, ...pontuar(cartela, itens, eventos, config) }));
  // Bingo: quem completa a cartela antes de todos ganha um bônus. No mesmo momento, todos ganham.
  const primeira = Math.min(...lista.filter((r) => r.cheia).map((r) => r.completouEm));
  for (const r of lista) {
    r.primeiraCheia = r.cheia && r.completouEm === primeira;
    r.pontosPrimeira = r.primeiraCheia ? config.pontos.primeira_cheia : 0;
    r.pontos += r.pontosPrimeira;
  }
  lista.sort(comparar);
  lista.forEach((r, i) => {
    r.posicao = i > 0 && comparar(lista[i - 1], r) === 0 ? lista[i - 1].posicao : i + 1;
  });
  return lista;
}

// Motivo para não poder pôr o item na cartela parcial, ou null se puder.
// `curto` aparece ao lado do item; `mensagem`, quando a pessoa tenta escolher.
export function motivoBloqueio(item, ids, itens, eventos, config) {
  if (ids.includes(item.id)) return { curto: "já está na cartela", mensagem: "Esse item já está na sua cartela." };
  const evento = eventoVigente(item.id, eventos, config);
  if (evento && evento.status !== "aberto") {
    const [, mes, dia] = evento.ocorreu_em.slice(0, 10).split("-");
    const curto = FECHADO[evento.status] + (evento.status === "aconteceu" ? ` em ${dia}/${mes}` : "");
    return { curto, mensagem: `Você não pode escolher esse item: ele ${curto}.` };
  }
  const { limites } = config;
  const porId = new Map(itens.map((i) => [i.id, i]));
  const escolhidos = ids.map((id) => porId.get(id));
  const max = limites.max_por_nivel[item.nivel];
  if (max !== null && escolhidos.filter((i) => i.nivel === item.nivel).length >= max) {
    return { curto: `limite de ${PLURAL[item.nivel]}`, mensagem: `Você não pode colocar mais de ${max} itens ${PLURAL[item.nivel]}.` };
  }
  if (escolhidos.filter((i) => i.categoria === item.categoria).length >= limites.max_por_categoria) {
    const n = limites.max_por_categoria;
    return { curto: `já tem ${n} de ${item.categoria}`, mensagem: `Você não pode colocar mais de ${n} itens de ${item.categoria}.` };
  }
  return ids.length >= limites.itens
    ? { curto: "cartela cheia", mensagem: `Sua cartela já tem ${limites.itens} itens. Tire um para colocar outro.` }
    : null;
}

// Sorteia o que falta respeitando as regras. Null se não achar combinação.
// Busca o equilíbrio de níveis de `config.sorteio`; só abre mão dele se o que já foi escolhido não permitir.
export function completar(ids, itens, eventos, config, sorteio = Math.random) {
  const nivelDe = new Map(itens.map((i) => [i.id, i.nivel]));
  for (let tentativa = 0; tentativa < 600; tentativa++) {
    const equilibrar = tentativa < 300;
    const nova = [...ids];
    while (nova.length < config.limites.itens) {
      const niveis = contar(nova.map((id) => nivelDe.get(id)));
      const livres = itens.filter((i) => (!equilibrar || (niveis.get(i.nivel) ?? 0) < config.sorteio[i.nivel]) &&
        !motivoBloqueio(i, nova, itens, eventos, config));
      if (!livres.length) break;
      nova.push(livres[Math.floor(sorteio() * livres.length)].id);
    }
    if (!validarMontagem(nova, itens, config).length) return nova;
  }
  return null;
}
