#!/usr/bin/env bash
# Copia site/ para uma pasta pronta para publicar, com js/ e css/ em pastas com
# a versão no nome. Assim o navegador nunca mistura arquivos antigos e novos.
# Uso: ferramentas/montar_publicacao.sh <destino> <versão>
set -euo pipefail
destino="$1" versao="$2"
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ ! -e "$destino" ] || { echo "$destino já existe" >&2; exit 1; }
cp -r "$raiz/site" "$destino"
mv "$destino/js" "$destino/js-$versao"
mv "$destino/css" "$destino/css-$versao"
sed -i "s|href=\"css/|href=\"css-$versao/|; s|src=\"js/|src=\"js-$versao/|" "$destino/index.html"
grep -q "src=\"js-$versao/app.js\"" "$destino/index.html"
grep -q "href=\"css-$versao/estilo.css\"" "$destino/index.html"
