import { gerarCodigo, NOMES_NIVEL } from "./motor.js";
import { avisar, el, semAcento } from "./util.js";

const LADO = 1080;
const ALTURA = 1240;
const COR = { facil: "#5fd38a", medio: "#f2c744", dificil: "#ff7b72" };
const fonte = (peso, tamanho) => `${peso} ${tamanho}px system-ui, sans-serif`;

// A imagem sai mesmo que o logo ou o QR code não carregue.
async function abrir(caminho) {
  const img = new Image();
  img.src = caminho;
  try { await img.decode(); } catch { return null; }
  return img;
}

function quebrar(ctx, texto, largura) {
  const linhas = [""];
  for (const palavra of texto.split(" ")) {
    const junta = linhas.at(-1) ? `${linhas.at(-1)} ${palavra}` : palavra;
    if (ctx.measureText(junta).width <= largura || !linhas.at(-1)) linhas[linhas.length - 1] = junta;
    else linhas.push(palavra);
  }
  return linhas;
}

// Diminui a letra até o texto caber na caixa.
function textoAjustado(ctx, texto, x, y, largura, altura) {
  for (let tamanho = 38; tamanho >= 16; tamanho--) {
    ctx.font = fonte(600, tamanho);
    const linhas = quebrar(ctx, texto, largura);
    const entrelinha = tamanho * 1.2;
    const cabe = linhas.length * entrelinha <= altura && linhas.every((l) => ctx.measureText(l).width <= largura);
    if (cabe || tamanho === 16) {
      linhas.forEach((l, i) => ctx.fillText(l, x, y + i * entrelinha));
      return;
    }
  }
}

export async function gerarImagem(ids, apelido, { porId, config }) {
  const [logo, qr] = await Promise.all([abrir("img/logo.png"), abrir("img/convite-qr.png")]);
  const tela = document.createElement("canvas");
  tela.width = LADO;
  tela.height = ALTURA;
  const ctx = tela.getContext("2d");
  ctx.fillStyle = "#0b0e0c";
  ctx.fillRect(0, 0, LADO, ALTURA);
  ctx.textBaseline = "top";

  ctx.fillStyle = "#eef3ef";
  const larguraLogo = 230;
  if (logo) ctx.drawImage(logo, LADO - 40 - larguraLogo, 24, larguraLogo, larguraLogo * logo.height / logo.width);
  const larguraNome = LADO - 80 - larguraLogo - 30;
  let tamanho = 50;
  do ctx.font = fonte(700, tamanho); while (ctx.measureText(apelido).width > larguraNome && --tamanho > 18);
  ctx.textBaseline = "alphabetic";
  ctx.fillText(apelido, 40, 102, larguraNome);
  ctx.font = fonte(600, 26);
  ctx.fillStyle = "#b4c0b8";
  ctx.fillText("Bingo do Automobilismo", 40, 46);
  ctx.fillStyle = "#2cff05";
  ctx.fillText(String(config.edicao), 40 + ctx.measureText("Bingo do Automobilismo ").width, 46);
  ctx.textBaseline = "top";

  const vao = 14;
  const larg = (LADO - 80 - 2 * vao) / 3;
  const alt = 280;
  ids.forEach((id, p) => {
    const item = porId.get(id);
    const x = 40 + (p % 3) * (larg + vao);
    const y = 126 + Math.floor(p / 3) * (alt + vao);
    ctx.fillStyle = "#1a211d";
    ctx.fillRect(x, y, larg, alt);
    ctx.fillStyle = COR[item.nivel];
    ctx.fillRect(x, y, larg, 8);
    ctx.fillStyle = "#b4c0b8";
    ctx.font = fonte(600, 23);
    ctx.fillText(item.categoria, x + 18, y + 26);
    ctx.fillStyle = "#ffffff";
    textoAjustado(ctx, item.texto, x + 18, y + 64, larg - 36, alt - 118);
    ctx.fillStyle = COR[item.nivel];
    ctx.font = fonte(700, 23);
    ctx.fillText(NOMES_NIVEL[item.nivel], x + 18, y + alt - 42);
  });

  ctx.fillStyle = "#eef3ef";
  ctx.font = "600 28px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText(gerarCodigo(ids, config), LADO / 2, 1014, LADO - 80);

  // Convite do servidor
  const { nome, convite } = config.servidor;
  ctx.textAlign = "left";
  ctx.fillStyle = "#141916";
  ctx.fillRect(40, 1066, LADO - 80, 146);
  ctx.strokeStyle = "#2cff05";
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 1066, LADO - 80, 146);
  if (logo) ctx.drawImage(logo, 62, 1139 - 95 * logo.height / logo.width, 190, 190 * logo.height / logo.width);
  ctx.fillStyle = "#ffffff";
  ctx.font = fonte(700, 34);
  ctx.fillText(nome, 282, 1080);
  ctx.fillStyle = "#b4c0b8";
  ctx.font = fonte(400, 23);
  ctx.fillText("Entre no servidor do Discord:", 282, 1125);
  ctx.fillStyle = "#2cff05";
  ctx.font = fonte(700, 30);
  ctx.fillText(convite.replace("https://", ""), 282, 1158);
  if (qr) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, LADO - 40 - 138, 1074, 130, 130);
  }
  return new Promise((ok, falha) => tela.toBlob((b) => (b ? ok(b) : falha(new Error("sem imagem"))), "image/png"));
}

export async function baixarImagem(ids, apelido, dados) {
  try {
    const url = URL.createObjectURL(await gerarImagem(ids, apelido, dados));
    const nome = semAcento(apelido).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    el("a", { href: url, download: `${["bingo", dados.config.edicao, nome].filter(Boolean).join("-")}.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch { avisar("Não consegui gerar a imagem. Recarregue a página e tente de novo."); }
}
