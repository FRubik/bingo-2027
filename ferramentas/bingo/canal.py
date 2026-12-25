"""Fecha e abre o canal das cartelas no Discord.

Mexe só na regra do cargo dos membros dentro do canal, e só nos quatro bits abaixo.
Os registros das ações são públicos: nenhuma mensagem mostra token nem ID.
"""

import json
import os
import re
import time
import urllib.error
import urllib.request
from http.client import HTTPException
from urllib.parse import quote

from bingo.erros import Recusado

API = "https://discord.com/api/v10"
AGENTE = "DiscordBot (https://github.com/FRubik/bingo-2027, 1.0)"
LIMITE = 15  # segundos por chamada
TENTATIVAS = 3
TENTATIVAS_FILA = 5  # quando o Discord manda esperar (429)
ESPERA_MAXIMA = 30

ENVIAR = 1 << 11
# Os tópicos ficam sempre negados: o canal é só para os códigos.
TOPICOS = 1 << 35 | 1 << 36 | 1 << 38  # criar públicos, criar privados, escrever neles
BITS = ENVIAR | TOPICOS

CAUSAS = {
    401: "O Discord não aceitou o token. Confira o DISCORD_TOKEN_CANAL.",
    403: "O bot não tem permissão. No canal, ele precisa de Ver canal e Gerenciar permissões.",
    404: "Canal ou cargo não encontrado. Confira DISCORD_CANAL_BINGO e DISCORD_CARGO_MEMBROS.",
}


class Discord:
    def __init__(self, token):
        self._token = token

    def pedir(self, metodo, caminho, corpo=None, motivo=None):
        cabecalhos = {"Authorization": f"Bot {self._token}"}
        if motivo:
            cabecalhos["X-Audit-Log-Reason"] = quote(motivo)
        return _chamar(metodo, API + caminho, corpo, cabecalhos)


def _chamar(metodo, url, corpo=None, cabecalhos=None):
    dados = None if corpo is None else json.dumps(corpo).encode()
    cabecalhos = {"User-Agent": AGENTE, "Content-Type": "application/json", **(cabecalhos or {})}
    falhas = esperas = 0
    while True:
        pedido = urllib.request.Request(url, data=dados, headers=cabecalhos, method=metodo)
        try:
            with urllib.request.urlopen(pedido, timeout=LIMITE) as resposta:
                conteudo = resposta.read()
            return json.loads(conteudo) if conteudo else None
        except urllib.error.HTTPError as e:
            with e:  # fecha a resposta
                codigo, espera = e.code, _espera(e) if e.code == 429 else 0
            if codigo == 429:
                esperas += 1
                if esperas < TENTATIVAS_FILA and espera <= ESPERA_MAXIMA:
                    time.sleep(espera)
                    continue
                raise Recusado(
                    "O Discord pediu para esperar demais. Tente de novo em alguns minutos."
                ) from None
            if codigo < 500:
                raise Recusado(CAUSAS.get(codigo, f"O Discord recusou o pedido (erro {codigo}).")) from None
        except (OSError, HTTPException, ValueError):
            pass  # rede, tempo esgotado ou resposta cortada: tenta de novo
        falhas += 1
        if falhas >= TENTATIVAS:
            raise Recusado(f"O Discord não respondeu direito em {TENTATIVAS} tentativas.")
        time.sleep(2**falhas)


def _espera(erro):
    try:
        return max(0.0, float(json.loads(erro.read())["retry_after"]))
    except (OSError, HTTPException, ValueError, KeyError, TypeError):
        return 5.0


def _ambiente():
    formatos = {
        "DISCORD_TOKEN_CANAL": r"[\w.-]+",
        "DISCORD_CANAL_BINGO": r"\d+",
        "DISCORD_CARGO_MEMBROS": r"\d+",
    }
    valores = [os.environ.get(nome, "").strip() for nome in formatos]
    erros = []
    for (nome, formato), valor in zip(formatos.items(), valores, strict=True):
        if not valor:
            erros.append(f"Falta configurar {nome}.")
        elif not re.fullmatch(formato, valor, re.ASCII):
            erros.append(f"{nome} está com um formato estranho. Copie de novo.")
    if erros:
        raise Recusado(*erros)
    return valores


def _regra(canal, cargo):
    for r in canal["permission_overwrites"]:
        if r["id"] == cargo:
            return int(r["allow"]), int(r["deny"])
    return 0, 0


def calcular(acao, permitir, negar):
    """Os novos valores da regra. Os bits que não são do bingo continuam como estavam."""
    permitir, negar = permitir & ~BITS, negar & ~BITS | TOPICOS
    return (permitir | ENVIAR, negar) if acao == "abrir" else (permitir, negar | ENVIAR)


def _travas(d, forcar):
    agora = d.agora()
    if agora > d.data(d.config["inscricoes_ate"]):
        raise Recusado("As inscrições acabaram: o canal não abre mais.")
    fim_de_semana = agora.weekday() >= 4  # sexta, sábado e domingo
    if fim_de_semana and agora >= d.data(d.config["canal_fechado"]["desde"]) and not forcar:
        raise Recusado(
            "No fim de semana o canal não abre, por causa das corridas. Se for o caso, use forcar."
        )


def executar(d, acao, simular=False, forcar=False):
    """Faz o pedido e devolve as linhas do resumo."""
    if acao == "abrir":
        _travas(d, forcar)
    token, id_canal, cargo = _ambiente()
    discord = Discord(token)
    nome = f"#bingo-{d.config['edicao']}"
    canal = discord.pedir("GET", f"/channels/{id_canal}")
    if cargo == canal.get("guild_id"):
        raise Recusado("DISCORD_CARGO_MEMBROS é o @everyone. Use o ID do cargo dos membros.")
    antes = _regra(canal, cargo)

    if acao == "status":
        permitir, negar = antes
        estado = "fechado" if negar & ENVIAR else "aberto" if permitir & ENVIAR else "sem regra própria"
        linhas = [f"{nome}: {estado}."]
        outros = sum(
            r["id"] != cargo and bool(int(r["allow"]) & ENVIAR) for r in canal["permission_overwrites"]
        )
        if outros:
            linhas.append(
                f"Com o canal fechado, continuam escrevendo: {outros} regra(s) de outros cargos ou pessoas. "
                "Só a staff deveria estar nessa conta."
            )
        return linhas

    depois = calcular(acao, *antes)
    estado = "aberto" if acao == "abrir" else "fechado"
    if depois == antes:
        return [f"{nome} já estava {estado}. Nada mudou."]
    if simular:
        return [f"Simulação: {nome} ficaria {estado}. Nada mudou."]

    motivo = "Bingo: abre para cartelas" if acao == "abrir" else "Bingo: fecha para cartelas novas"
    # O PUT troca a regra inteira, por isso vão juntos os bits que já estavam lá.
    corpo = {"type": 0, "allow": str(depois[0]), "deny": str(depois[1])}
    discord.pedir("PUT", f"/channels/{id_canal}/permissions/{cargo}", corpo, motivo)
    if _regra(discord.pedir("GET", f"/channels/{id_canal}"), cargo) != depois:
        raise Recusado(f"O Discord aceitou o pedido, mas {nome} não ficou como esperado. Confira o canal.")

    aviso = f"🔓 {nome} aberto." if acao == "abrir" else f"🔒 {nome} fechado. Cadastre as cartelas pendentes."
    return [f"{nome} {estado}.", *_avisar(aviso)]


def _avisar(texto):
    """O aviso para a staff é opcional, e uma falha nele não desfaz o que já foi feito."""
    url = os.environ.get("DISCORD_WEBHOOK_STAFF", "").strip()
    if not url:
        return []
    try:
        _chamar("POST", url, {"content": texto, "allowed_mentions": {"parse": []}})
    except (Recusado, ValueError):
        return ["O canal mudou, mas o aviso para a staff não foi enviado."]
    return []
