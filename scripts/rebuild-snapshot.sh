#!/usr/bin/env bash
# Regenerate lib/data/mics-snapshot.json from Neon at build time, so every Vercel
# deploy bakes a fresh snapshot (the public read path serves it, never Neon).
#
# - Runs only on Vercel ($VERCEL is set there): local `npm run build` keeps the
#   committed snapshot, so it needs no DB and leaves no git noise.
# - Tolerant of failure: if Neon is unreachable/quota-locked at build time, the
#   committed snapshot is used and the build still succeeds (never exit non-zero).
set -u

if [ -z "${VERCEL:-}" ]; then
  echo "[snapshot] local build — keeping committed snapshot"
  exit 0
fi

if npx tsx scripts/build-mics-snapshot.mts; then
  echo "[snapshot] rebuilt from Neon"
else
  echo "[snapshot] rebuild failed — using committed snapshot"
fi
exit 0
