#!/bin/sh
# compila o simulador do FM-1 (macOS / Linux, precisa de python3 com Pillow, node e cc). Uso: sim_fm1.sh [ROTEIRO PASTA]
set -e
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"
export PYTHONUTF8=1 X0X_FONTSET=terminus
mkdir -p app/build/gen app/build/host
"$PY" base/tools/gen_font.py app/build/gen/felucca_font.h >/dev/null
"$PY" base/tools/gen_words.py app/words.tsv app/web/words app/build/gen/ann_words.h >/dev/null
"$PY" app/tools/gen_tela.py app/build/gen
node app/tools/gera_banco.js "$PWD/docs" >/dev/null
INC="-Ibase/device -Ibase/include -Ibase/lib -Iapp -Iapp/dsp -Iapp/build/gen"
F="-O2 -ffp-contract=off -std=c99 -w $CFLAGS -DPLAT_HOST -DBOARD_SMK37=0 -D_POSIX_C_SOURCE=199309L -D_DARWIN_C_SOURCE $INC"
B=app/build/host
${CC:-cc} $F '-Dsection(x)=unused' -c -o $B/palco.o app/dsp/palco.c      # (o macOS nao aceita a secao .pool)
${CC:-cc} $F -c -o $B/plat.o base/host/plat_host.c
${CC:-cc} $CFLAGS -o $B/stage37_fm1 $B/plat.o $B/palco.o -lm
[ -z "$1" ] || { mkdir -p "$2"; ./app/build/host/stage37_fm1 "$1" "$2"; }
