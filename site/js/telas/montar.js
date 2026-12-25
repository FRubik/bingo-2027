import { gerarImagem } from "../imagem.js";
import {
  bonusMaximo, completar, eventoVigente, lerCodigo, montarMensagem, motivoBloqueio, pontosDosItens, pontosMaximos, recorde, validarMontagem,
} from "../motor.js";
import { avisar, dataCurta, el, plural, selo, semAcento } from "../util.js";

export function montar(dados) {
  const { config, itens, porId, eventos } = dados;
  const { limites } = config;
  if (Date.now() > Date.parse(config.inscricoes_ate)) {
    return [
      el("h1", {}, "As inscrições encerraram"),
      el("p", {}, `O prazo foi até ${dataCurta(config.inscricoes_ate, config.fuso)}. O jogo continua: acompanhe quem está na frente.`),
      el("a", { href: "#/ranking" }, "Ver o ranking"),
    ];
  }

  const CHAVE = `bingo-${config.edicao}-rascunho`;
  let casas = Array(limites.itens).fill(null);
  let escolhida = null;
  const ids = () => casas.filter((id) => id !== null);
  const aberto = (id) => (eventoVigente(id, eventos, config)?.status ?? "aberto") === "aberto";

  // Põe os ids nas casas e tira os que já fecharam, avisando quais.
  function carregarCasas(novas) {
    const fechados = novas.filter((id) => id !== null && !aberto(id));
    casas = novas.map((id) => (fechados.includes(id) ? null : id));
    if (fechados.length) avisar(`Saíram da cartela porque fecharam: ${fechados.map((id) => porId.get(id).texto).join("; ")}`);
  }
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (Array.isArray(salvo) && salvo.length === limites.itens && salvo.every((id) => id === null || porId.has(id))) carregarCasas(salvo);
  } catch { /* sem armazenamento, segue sem rascunho */ }

  // --- cartela ---
  const grade = el("div", { class: "grade", role: "group", "aria-label": "Sua cartela" });
  const botoes = casas.map((_, p) => el("button", { type: "button", onclick: () => tocarCasa(p) }));
  grade.append(...botoes);
  const contadores = el("ul", { class: "contadores" });
  const alerta = el("p", { class: "alerta", role: "status" });
  const placar = el("p", { class: "placar" });
  const remover = el("button", { type: "button", class: "botao", onclick: () => {
    casas[escolhida] = null;
    escolhida = null;
    atualizar();
  } }, "Remover item");
  const sortear = el("button", { type: "button", class: "botao", onclick: () => {
    const novos = completar(ids(), itens, eventos, config)?.slice(ids().length);
    if (!novos) return avisar("Não achei combinação com esses itens. Tire um e tente de novo.");
    casas = casas.map((id) => id ?? novos.shift());
    escolhida = null;
    atualizar();
  } }, "Completar por mim");
  const limpar = el("button", { type: "button", class: "botao", onclick: () => {
    if (!confirm("Tirar todos os itens da cartela?")) return;
    casas.fill(null);
    escolhida = null;
    atualizar();
  } }, "Limpar");

  function tocarCasa(p) {
    if (escolhida === null) escolhida = p;
    else {
      [casas[escolhida], casas[p]] = [casas[p], casas[escolhida]];
      escolhida = null;
    }
    atualizar();
  }

  // --- cartela pronta ---
  const codigo = el("code");
  const CHAVE_APELIDO = "bingo-apelido";
  const apelido = el("input", { id: "apelido", maxlength: 32, autocomplete: "nickname", placeholder: "Como você aparece no servidor" });
  try { apelido.value = localStorage.getItem(CHAVE_APELIDO) ?? ""; } catch { /* sem armazenamento */ }
  apelido.addEventListener("input", () => {
    try { localStorage.setItem(CHAVE_APELIDO, apelido.value); } catch { /* sem armazenamento */ }
    mostrarCodigo();
  });
  const nome = () => apelido.value.trim().replace(/\s+/g, " ");
  function mostrarCodigo() {
    codigo.textContent = nome() ? montarMensagem(nome(), casas, config) : "Escreva seu apelido para liberar o código.";
    codigo.classList.toggle("fraco", !nome());
  }
  function semNome() {
    if (nome()) return false;
    avisar("Escreva seu apelido do Discord antes: ele vai na imagem e no código.");
    apelido.focus();
    return true;
  }
  const imagem = () => gerarImagem(casas, nome(), dados);
  const pronta = el("section", { class: "pronta", "aria-label": "Cartela pronta" },
    el("h1", {}, "Cartela pronta"),
    el("p", {}, `Escreva seu apelido, copie o código e poste só ele no #bingo-${config.edicao}. A imagem é para você guardar: não precisa postar.`),
    el("p", { class: "fraco" }, `A partir de ${dataCurta(config.canal_fechado.desde, config.fuso)}, o canal fecha nos fins de semana de corrida, ${config.canal_fechado.periodo} (Brasília). Se estiver fechado, espere reabrir e abra o site de novo antes de postar: algum item pode ter acontecido no fim de semana, e aí o código não vale mais.`),
    el("label", { for: "apelido" }, "Seu apelido no Discord"), apelido,
    codigo,
    el("div", { class: "acoes" },
      el("button", { type: "button", class: "botao forte", onclick: async () => {
        if (semNome()) return;
        try {
          await navigator.clipboard.writeText(codigo.textContent);
          avisar("Código copiado.");
        } catch { avisar("O navegador não deixou copiar. Toque no código e copie à mão."); }
      } }, "Copiar código"),
      el("button", { type: "button", class: "botao", onclick: async () => {
        if (semNome()) return;
        const url = URL.createObjectURL(await imagem());
        el("a", { href: url, download: `${["bingo", config.edicao, semAcento(nome()).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")].filter(Boolean).join("-")}.png` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } }, "Baixar imagem"),
      el("button", { type: "button", class: "botao", onclick: async () => {
        if (semNome()) return;
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": imagem() })]);
          avisar("Imagem copiada.");
        } catch { avisar("O navegador não deixou copiar. Use Baixar imagem."); }
      } }, "Copiar imagem")),
  );
  const intro = el("div", {},
    el("h1", {}, "Monte sua cartela"),
    el("p", { class: "fraco" }, `Escolha ${limites.itens} acontecimentos. Para trocar dois de lugar, toque em um e depois no outro.`));

  const { max_por_nivel: max, max_por_categoria, min_categorias } = limites;
  const { pontos: valor } = config;
  // Cada regra diz se está cumprida e quanto a cartela já tem.
  const regras = [
    [`${limites.itens} itens diferentes`, (c) => [c.total === limites.itens, `${c.total}/${limites.itens}`]],
    [`No máximo ${max.facil} fáceis e ${max.medio} médios. Difíceis, quantos quiser`,
      (c) => [c.facil <= max.facil && c.medio <= max.medio, `${c.facil} e ${c.medio}`]],
    [`No máximo ${max_por_categoria} itens da mesma categoria`, (c) => [c.maiorCategoria <= max_por_categoria, `maior: ${c.maiorCategoria}`]],
    [`Pelo menos ${min_categorias} categorias diferentes`, (c) => [c.categorias >= min_categorias, `${c.categorias}/${min_categorias}`]],
  ].map(([texto, conferir]) => {
    const marca = el("span", { class: "marca-regra" });
    const quanto = el("span", { class: "quanto" });
    return { conferir, marca, quanto, li: el("li", {}, marca, el("span", {}, texto), quanto) };
  });
  const requisitos = el("details", { class: "requisitos", open: true },
    el("summary", {}, "Lembrete das regras"),
    el("ul", {}, regras.map((r) => r.li)),
    el("p", {}, `Fácil vale ${valor.facil}, médio ${valor.medio} e difícil ${valor.dificil}. Cada linha, coluna ou diagonal completa soma ${valor.linha}, e a cartela cheia, ${valor.cartela_cheia}. A primeira pessoa a completar ganha mais ${valor.primeira_cheia}. O máximo possível é ${recorde(config)}, só com difíceis.`));

  // --- lista ---
  const busca = el("input", { type: "search", class: "busca", placeholder: "Buscar item", "aria-label": "Buscar item", oninput: filtrar });
  const opcoes = (todos, valores) => [el("option", { value: "" }, todos), ...valores.map(([v, t]) => el("option", { value: v }, t))];
  const categoria = el("select", { "aria-label": "Categoria", onchange: filtrar },
    opcoes("Categorias", [...new Set(itens.map((i) => i.categoria))].map((c) => [c, c])));
  const nivel = el("select", { "aria-label": "Nível", onchange: filtrar },
    opcoes("Níveis", [["facil", "Fácil"], ["medio", "Médio"], ["dificil", "Difícil"]]));
  const nada = el("p", { class: "fraco", hidden: true }, "Nenhum item com esse filtro.");
  const linhas = itens.map((item) => {
    const motivo = el("span", { class: "motivo" });
    const botao = el("button", { type: "button", class: "item", onclick: () => tocarItem(item) },
      el("span", { class: "txt" }, item.texto), selo(item.nivel),
      el("small", {}, `${item.categoria} · vale ${plural(valor[item.nivel], "ponto", "pontos")}`), motivo);
    return { item, motivo, botao, li: el("li", {}, botao) };
  });

  function tocarItem(item) {
    const p = casas.indexOf(item.id);
    if (p >= 0) casas[p] = null;
    else {
      const motivo = motivoBloqueio(item, ids(), itens, eventos, config);
      if (motivo) return avisar(motivo.mensagem);
      const destino = escolhida !== null && casas[escolhida] === null ? escolhida : casas.indexOf(null);
      casas[destino] = item.id;
    }
    escolhida = null;
    atualizar();
  }

  function filtrar() {
    const termo = semAcento(busca.value.trim());
    for (const { item, li } of linhas) {
      li.hidden = !((!categoria.value || item.categoria === categoria.value) &&
        (!nivel.value || item.nivel === nivel.value) && semAcento(`${item.texto} ${item.categoria}`).includes(termo));
    }
    nada.hidden = linhas.some(({ li }) => !li.hidden);
  }

  const campo = el("input", { "aria-label": "Código de uma cartela", placeholder: "Cole um código para recarregar" });
  const colar = el("form", { class: "colar", onsubmit: (e) => {
    e.preventDefault();
    const lidos = lerCodigo(campo.value, config);
    if (!lidos) return avisar("Código inválido. Confira se copiou inteiro.");
    const erros = validarMontagem(lidos, itens, config);
    if (erros.length) return avisar(erros.map((x) => x.mensagem).join(" "));
    campo.value = "";
    escolhida = null;
    avisar("Cartela carregada.");
    carregarCasas(lidos);
    atualizar();
  } }, campo, el("button", { class: "botao" }, "Carregar"));

  function atualizar() {
    const atuais = ids();
    const escolhidos = atuais.map((id) => porId.get(id));
    botoes.forEach((b, p) => {
      const item = porId.get(casas[p]);
      b.className = `casa ${item ? item.nivel : "vazia"}${p === escolhida ? " escolhida" : ""}`;
      b.setAttribute("aria-pressed", p === escolhida);
      b.setAttribute("aria-label", `Posição ${p + 1}: ${item ? item.texto : "vazia"}`);
      b.replaceChildren(...(item
        ? [el("span", { class: "txt" }, item.texto), el("small", {}, `${item.categoria} · `, selo(item.nivel))]
        : [String(p + 1)]));
    });
    const contar = (n) => escolhidos.filter((i) => i.nivel === n).length;
    const max = limites.max_por_nivel;
    const texto = (n) => `${contar(n)}${max[n] === null ? "" : `/${max[n]}`}`;
    const categorias = new Set(escolhidos.map((i) => i.categoria)).size;
    contadores.replaceChildren(
      el("li", { class: atuais.length === limites.itens ? "ok" : null }, `Total ${atuais.length}/${limites.itens}`),
      el("li", {}, `Fáceis ${texto("facil")}`),
      el("li", {}, `Médios ${texto("medio")}`),
      el("li", {}, `Difíceis ${texto("dificil")}`),
      el("li", { class: categorias >= limites.min_categorias ? "ok" : null }, `Categorias ${categorias} (mín. ${limites.min_categorias})`),
    );
    remover.hidden = escolhida === null || casas[escolhida] === null;
    sortear.hidden = atuais.length === limites.itens;
    limpar.hidden = !atuais.length;

    const valida = !validarMontagem(atuais, itens, config).length;
    // No celular, o lembrete recolhe para o código da cartela pronta aparecer logo.
    if (valida === pronta.hidden && matchMedia("(max-width: 859px)").matches) requisitos.open = !valida;
    pronta.hidden = !valida;
    intro.hidden = valida;
    const porCategoria = new Map();
    for (const i of escolhidos) porCategoria.set(i.categoria, (porCategoria.get(i.categoria) ?? 0) + 1);
    const contagem = {
      total: atuais.length, facil: contar("facil"), medio: contar("medio"), categorias,
      maiorCategoria: Math.max(0, ...porCategoria.values()),
    };
    for (const { conferir, marca, quanto, li } of regras) {
      const [ok, texto] = conferir(contagem);
      const estado = !atuais.length ? "" : ok ? "ok" : atuais.length === limites.itens ? "falha" : "";
      li.className = estado;
      marca.textContent = { ok: "✓", falha: "✗" }[estado] ?? "○";
      marca.setAttribute("aria-label", { ok: "Cumprida:", falha: "Não cumprida:" }[estado] ?? "Pendente:");
      marca.setAttribute("role", "img");
      quanto.textContent = atuais.length ? texto : "";
    }
    const vagas = limites.itens - atuais.length;
    const faltam = limites.min_categorias - categorias;
    const nomes = new Intl.ListFormat("pt-BR").format([...porCategoria.keys()]);
    alerta.textContent = !atuais.length || faltam <= 0 || vagas > faltam ? ""
      : vagas >= faltam
        ? `${faltam === 1 ? "O último item precisa" : `Os últimos ${faltam} itens precisam`} ser de categoria nova: até agora só tem ${nomes}.`
        : `Sua cartela ainda não vale: só tem ${nomes}. Troque ${plural(faltam - vagas, "item", "itens")} por outra categoria.`;

    const dosItens = pontosDosItens(atuais, itens, config);
    placar.replaceChildren(...(atuais.length === limites.itens
      ? ["Pontuação máxima: ", el("b", {}, String(pontosMaximos(atuais, itens, config))), ` (${dosItens} dos itens + ${bonusMaximo(config)} de bônus)`]
      : ["Itens escolhidos: ", el("b", {}, plural(dosItens, "ponto", "pontos")), ` (cheia, +${bonusMaximo(config)} de bônus)`]));
    if (valida) {
      mostrarCodigo();
    }
    for (const { item, motivo, botao } of linhas) {
      const dentro = casas.includes(item.id);
      const bloqueio = dentro ? null : motivoBloqueio(item, atuais, itens, eventos, config);
      botao.setAttribute("aria-pressed", dentro);
      botao.setAttribute("aria-disabled", bloqueio !== null);
      motivo.textContent = dentro ? "na cartela" : bloqueio?.curto ?? "";
    }
    try { localStorage.setItem(CHAVE, JSON.stringify(casas)); } catch { /* sem rascunho */ }
  }

  atualizar();
  return [el("div", { class: "montar" },
    el("div", { class: "coluna" },
      el("section", { class: "lado" }, grade, contadores, placar, alerta, el("div", { class: "acoes" }, sortear, remover, limpar)),
      requisitos),
    el("section", {}, pronta, intro,
      el("div", { class: "filtros" }, busca, categoria, nivel),
      el("ul", { class: "lista" }, linhas.map((l) => l.li)), nada,
      el("h2", {}, "Já tem um código?"), colar))];
}
