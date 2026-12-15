FROM debian:bookworm-slim AS bitcoin-core
ARG BITCOIN_VERSION=32.1
ARG BITCOIN_SIGNER=E777299FC265DD04793070EB944D35F9AC3DB76A
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl gnupg dirmngr tar xz-utils && rm -rf /var/lib/apt/lists/*
WORKDIR /tmp/bitcoin
RUN set -eu; \
  curl -fsSLO "https://bitcoincore.org/bin/bitcoin-core-${BITCOIN_VERSION}/bitcoin-${BITCOIN_VERSION}-x86_64-linux-gnu.tar.gz"; \
  curl -fsSLO "https://bitcoincore.org/bin/bitcoin-core-${BITCOIN_VERSION}/SHA256SUMS"; \
  curl -fsSLO "https://bitcoincore.org/bin/bitcoin-core-${BITCOIN_VERSION}/SHA256SUMS.asc"; \
  gpg --batch --keyserver hkps://keyserver.ubuntu.com --recv-keys "${BITCOIN_SIGNER}"; \
  test "$(gpg --batch --with-colons --fingerprint "${BITCOIN_SIGNER}" | awk -F: '$1 == "fpr" {print $10; exit}')" = "${BITCOIN_SIGNER}"; \
  gpg --batch --verify SHA256SUMS.asc SHA256SUMS; \
  grep "bitcoin-${BITCOIN_VERSION}-x86_64-linux-gnu.tar.gz$" SHA256SUMS | sha256sum --check --strict -; \
  tar -xzf "bitcoin-${BITCOIN_VERSION}-x86_64-linux-gnu.tar.gz" --strip-components=2 -C /usr/local/bin "bitcoin-${BITCOIN_VERSION}/bin/bitcoind"

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* && useradd --system --uid 10001 --home-dir /var/lib/bitcoin bitcoin && mkdir -p /var/lib/bitcoin && chown bitcoin:bitcoin /var/lib/bitcoin
COPY --from=bitcoin-core /usr/local/bin/bitcoind /usr/local/bin/bitcoind
COPY start-node.sh /usr/local/bin/start-node
RUN chmod 0755 /usr/local/bin/start-node /usr/local/bin/bitcoind
USER 10001
VOLUME ["/var/lib/bitcoin"]
EXPOSE 8332
ENTRYPOINT ["/usr/local/bin/start-node"]
