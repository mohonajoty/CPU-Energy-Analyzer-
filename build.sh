#!/usr/bin/env bash
# Compiles src/cpu_simulator.c to WebAssembly. Needs the Emscripten SDK (emcc).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p wasm
emcc src/cpu_simulator.c -O2 -o wasm/cpu_simulator.js \
  -s MODULARIZE=1 -s EXPORT_NAME=createCpuModule \
  -s ENVIRONMENT=web -s EXPORTED_RUNTIME_METHODS=cwrap,ccall
echo "Built wasm/cpu_simulator.js and wasm/cpu_simulator.wasm"
