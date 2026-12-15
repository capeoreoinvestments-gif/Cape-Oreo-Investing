#!/bin/sh
set -eu

: "${BITCOIN_RPC_USER:?BITCOIN_RPC_USER is required}"
: "${BITCOIN_RPC_PASSWORD:?BITCOIN_RPC_PASSWORD is required}"
: "${BITCOIN_RPC_ALLOW:=10.0.0.0/8}"

exec /usr/local/bin/bitcoind \
  -datadir=/var/lib/bitcoin \
  -server=1 \
  -daemon=0 \
  -disablewallet=1 \
  -prune=550 \
  -txindex=0 \
  -blockfilterindex=0 \
  -listen=1 \
  -maxconnections=40 \
  -maxuploadtarget=5000 \
  -dbcache=1024 \
  -rpcbind=0.0.0.0 \
  -rpcallowip="${BITCOIN_RPC_ALLOW}" \
  -rpcport=8332 \
  -rpcuser="${BITCOIN_RPC_USER}" \
  -rpcpassword="${BITCOIN_RPC_PASSWORD}"
