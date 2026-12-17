#!/bin/bash
# conv.sh <sessao> [--antigo|--pedido-aberto|--hora X] -- msg1 msg2 ...  → mostra só a última resposta (ou todas com -v)
cd "$(dirname "$0")"
s=$1; shift; flags=(); while [ "$1" != "--" ]; do flags+=("$1"); shift; done; shift
node bot_cli.js "$s" --reset >/dev/null
first=1
for m in "$@"; do
  if [ $first = 1 ]; then out=$(node bot_cli.js "$s" "$m" --pasta fluxos "${flags[@]}"); first=0; else out=$(node bot_cli.js "$s" "$m" --pasta fluxos); fi
  [ -n "$V" ] && echo "$out" | head -${V}
done
echo "$out"
