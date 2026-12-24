"""Regras do bingo. Funções puras, sem leitura nem gravação de arquivos.

Espelho de site/js/motor.js: os dois rodam testes/casos.json.
"""

import re
from collections import Counter
from datetime import datetime

LINHAS = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
PLURAL = {"facil": "fáceis", "medio": "médios", "dificil": "difíceis"}
FECHADO = {
    "suspenso": "está suspenso",
    "aconteceu": "já aconteceu",
    "impossivel": "não pode mais acontecer",
}


def _data(texto):
    return datetime.fromisoformat(texto)


def _erro(codigo, mensagem):
    return {"codigo": codigo, "mensagem": mensagem}


def ler_itens(csv):
    itens = []
    for linha in csv.strip().splitlines()[1:]:
        id_, categoria, nivel, texto = linha.split(";", 3)
        itens.append({"id": int(id_), "categoria": categoria, "nivel": nivel, "texto": texto})
    return itens


def validar_montagem(ids, itens, config):
    limites = config["limites"]
    por_id = {i["id"]: i for i in itens}
    erros = []
    if len(ids) != limites["itens"]:
        erros.append(_erro("quantidade", f"A cartela precisa de {limites['itens']} itens e tem {len(ids)}."))
    invalidos = [str(i) for i in ids if i not in por_id]
    if invalidos:
        erros.append(_erro("id_invalido", f"Itens que não existem: {', '.join(invalidos)}."))
    repetidos = [str(i) for i, n in Counter(ids).items() if n > 1]
    if repetidos:
        erros.append(_erro("repetido", f"Itens repetidos: {', '.join(repetidos)}."))

    escolhidos = [por_id[i] for i in ids if i in por_id]
    niveis = Counter(i["nivel"] for i in escolhidos)
    for nivel, maximo in limites["max_por_nivel"].items():
        if maximo is not None and niveis[nivel] > maximo:
            erros.append(
                _erro("max_nivel", f"No máximo {maximo} {PLURAL[nivel]}; a cartela tem {niveis[nivel]}.")
            )
    categorias = Counter(i["categoria"] for i in escolhidos)
    maximo = limites["max_por_categoria"]
    for categoria, n in categorias.items():
        if n > maximo:
            erros.append(
                _erro("max_categoria", f"No máximo {maximo} itens de {categoria}; a cartela tem {n}.")
            )
    minimo = limites["min_categorias"]
    if len(ids) >= limites["itens"] and len(categorias) < minimo:
        erros.append(
            _erro(
                "min_categorias",
                f"São precisas {minimo} categorias diferentes; a cartela tem {len(categorias)}.",
            )
        )
    return erros


def eventos_nao_anulados(eventos):
    """Um evento com `corrige` anula o alvo e tudo que o alvo marcou por relação.

    Vai do mais novo para o mais velho, para uma correção também poder ser anulada.
    """
    anulados = set()

    def anular(id_):
        anulados.add(id_)
        for e in eventos:
            if e.get("origem") == id_ and e["id"] not in anulados:
                anular(e["id"])

    for e in sorted(eventos, key=lambda e: -e["id"]):
        if e["id"] not in anulados and e.get("corrige") is not None:
            anular(e["corrige"])
    return [e for e in eventos if e["id"] not in anulados]


def eventos_que_valem(eventos, config):
    inicio, fim = _data(config["inicio"]), _data(config["fim"])
    validos = [e for e in eventos_nao_anulados(eventos) if inicio <= _data(e["ocorreu_em"]) <= fim]
    return sorted(validos, key=lambda e: (_data(e["registrado_em"]), e["id"]))


def ocorrencias(eventos, config):
    por_item = {}
    for e in eventos_que_valem(eventos, config):
        if e["status"] != "aconteceu":
            continue
        atual = por_item.get(e["item"])
        if atual is None or _data(e["ocorreu_em"]) < _data(atual["ocorreu_em"]):
            por_item[e["item"]] = e
    return por_item


def status_do_item(item, eventos, config, momento=None):
    do_item = [
        e
        for e in eventos_que_valem(eventos, config)
        if e["item"] == item and (momento is None or _data(e["ocorreu_em"]) <= _data(momento))
    ]
    if any(e["status"] == "aconteceu" for e in do_item):
        return "aconteceu"
    return do_item[-1]["status"] if do_item else "aberto"


def validar_envio(ids, enviada_em, itens, eventos, config):
    erros = validar_montagem(ids, itens, config)
    if _data(enviada_em) > _data(config["inscricoes_ate"]):
        erros.append(_erro("inscricoes_encerradas", "As inscrições já tinham encerrado na hora do envio."))
    por_id = {i["id"]: i for i in itens}
    for id_ in dict.fromkeys(ids):
        status = status_do_item(id_, eventos, config, enviada_em)
        if id_ in por_id and status != "aberto":
            erros.append(_erro("item_fechado", f"O item {id_} ({por_id[id_]['texto']}) {FECHADO[status]}."))
    return erros


def itens_relacionados(item, eventos, config):
    aconteceram = ocorrencias(eventos, config)
    return [i for i in config["itens_relacionados"].get(str(item), []) if i not in aconteceram]


def _verificador(ids):
    return f"{sum(p * i for p, i in enumerate(ids, 1)) % 97:02d}"


def _prefixo(config):
    return f"BINGO{str(config['edicao'])[-2:]}"


def gerar_codigo(ids, config):
    return f"{_prefixo(config)}.{'-'.join(map(str, ids))}.{_verificador(ids)}"


def ler_codigo(texto, config):
    """Devolve os 9 ids, ou None se não houver código válido no texto."""
    n = config["limites"]["itens"] - 1
    padrao = rf"{_prefixo(config)}\.([0-9]+(?:-[0-9]+){{{n}}})\.([0-9]{{2}})(?![0-9])"
    achado = re.search(padrao, texto, re.IGNORECASE)
    if not achado:
        return None
    ids = [int(i) for i in achado[1].split("-")]
    return ids if _verificador(ids) == achado[2] else None


def ler_apelido(texto, config):
    """Apelido de uma mensagem “Apelido | BINGO27...”. Vazio se vier só o código."""
    achado = re.search(rf"{_prefixo(config)}\.", texto, re.IGNORECASE)
    if not achado:
        return ""
    linha = texto[: achado.start()].split("\n")[-1]
    return " ".join(linha.strip().removesuffix("|").split())


def pontuar(cartela, itens, eventos, config):
    """Pontos de uma cartela sozinha. O bônus da primeira cheia depende das outras e entra no ranking."""
    valor = config["pontos"]
    nivel = {i["id"]: i["nivel"] for i in itens}
    aconteceram = ocorrencias(eventos, config)
    enviada = _data(cartela["enviada_em"])
    marcas = []
    for id_ in cartela["itens"]:
        e = aconteceram.get(id_)
        marcas.append(e if e and _data(e["ocorreu_em"]) > enviada else None)
    niveis = [nivel[i] for i, m in zip(cartela["itens"], marcas, strict=True) if m]
    linhas = [li for li in LINHAS if all(marcas[p] for p in li)]
    cheia = len(niveis) == config["limites"]["itens"]
    pontos = sum(valor[n] for n in niveis) + len(linhas) * valor["linha"]
    return {
        "pontos": pontos + (valor["cartela_cheia"] if cheia else 0),
        "marcas": marcas,
        "marcados": len(niveis),
        "linhas": linhas,
        "cheia": cheia,
        "dificeis": niveis.count("dificil"),
        "completou_em": max(_data(m["ocorreu_em"]) for m in marcas) if cheia else None,
        "primeira_linha": min(
            (max(_data(marcas[p]["ocorreu_em"]) for p in li) for li in linhas), default=None
        ),
    }


def _chave(r):
    linha = r["primeira_linha"]
    return (
        -r["pontos"],
        linha is None,
        linha.timestamp() if linha else 0,
        -r["dificeis"],
        -r["marcados"],
        _data(r["cartela"]["enviada_em"]).timestamp(),
    )


def ranking(cartelas, itens, eventos, config):
    lista = [{"cartela": c, **pontuar(c, itens, eventos, config)} for c in cartelas]
    # Bingo: quem completa a cartela antes de todos ganha um bônus. No mesmo momento, todos ganham.
    primeira = min((r["completou_em"] for r in lista if r["cheia"]), default=None)
    for r in lista:
        r["primeira_cheia"] = r["cheia"] and r["completou_em"] == primeira
        if r["primeira_cheia"]:
            r["pontos"] += config["pontos"]["primeira_cheia"]
    lista.sort(key=_chave)
    for i, r in enumerate(lista):
        empatou = i > 0 and _chave(lista[i - 1]) == _chave(r)
        r["posicao"] = lista[i - 1]["posicao"] if empatou else i + 1
    return lista
