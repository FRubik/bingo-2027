// Refaz os prints do README com o Chrome: deno run -A ferramentas/gerar_prints.mjs
import puppeteer from "npm:puppeteer-core@23";

const raiz = new URL("..", import.meta.url).pathname;
const servidor = new Deno.Command("python3", {
  args: ["-m", "http.server", "8139", "--bind", "127.0.0.1", "-d", `${raiz}site`], stdout: "null", stderr: "null",
}).spawn();
await new Promise((ok) => setTimeout(ok, 800));
const navegador = await puppeteer.launch({ executablePath: Deno.env.get("CHROME") ?? "/usr/bin/google-chrome-stable" });
try {
  const pagina = await navegador.newPage();
  await pagina.setViewport({ width: 1280, height: 860 });
  await pagina.goto("http://127.0.0.1:8139/#/montar", { waitUntil: "networkidle0" });
  await pagina.type(".colar input", "BINGO27.3-13-25-31-37-50-63-66-8.08");
  await pagina.keyboard.press("Enter");
  await pagina.type("#apelido", "Fulano");
  await pagina.evaluate(() => { scrollTo(0, 0); document.getElementById("aviso").textContent = ""; document.activeElement.blur(); });
  await pagina.screenshot({ path: `${raiz}assets/prints/montar.png` });
} finally {
  await navegador.close();
  servidor.kill();
}
