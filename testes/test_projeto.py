"""Confere o projeto: dados reais, links do README, convite e estilo do código."""

import json
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "ferramentas"))

from bingo import cli  # noqa: E402


class TestProjeto(unittest.TestCase):
    def test_dados_reais(self):
        self.assertEqual(cli.problemas(cli.Dados(cli.PADRAO)), [])

    def test_config_dos_casos_igual_ao_do_site(self):
        casos = json.loads((RAIZ / "testes/casos.json").read_text(encoding="utf-8"))["config"]
        site = json.loads((RAIZ / "site/dados/config.json").read_text(encoding="utf-8"))
        for chave in ("limites", "pontos", "sorteio", "itens_relacionados"):
            self.assertEqual(casos[chave], site[chave])

    def test_links_do_readme(self):
        texto = (RAIZ / "README.md").read_text(encoding="utf-8")
        for destino in re.findall(r"\]\((?!https?://|#)([^)]+)\)", texto):
            self.assertTrue((RAIZ / destino).exists(), destino)

    @unittest.skipUnless(shutil.which("zbarimg"), "precisa do zbarimg")
    def test_qr_code_leva_ao_convite(self):
        convite = cli.Dados(cli.PADRAO).config["servidor"]["convite"]
        r = subprocess.run(["zbarimg", "-q", "--raw", RAIZ / "site/img/convite-qr.png"], capture_output=True)
        self.assertEqual(r.stdout.decode().strip(), convite)

    @unittest.skipUnless(shutil.which("uvx"), "precisa do uv")
    def test_ruff(self):
        for acao in (["check"], ["format", "--check"]):
            comando = [
                "uvx",
                "ruff",
                *acao,
                "--config",
                "ferramentas/pyproject.toml",
                "ferramentas",
                "testes",
            ]
            r = subprocess.run(comando, cwd=RAIZ, capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
