#!/usr/bin/env bash
# Sara (AnyRemote) — Host Firewall Configuration Template (UFW for Ubuntu/Debian VPS)
# Blocks direct public access to signaling container port 8787 (loopback behind Caddy TLS).
set -euo pipefail

ufw default deny incoming
ufw default allow outgoing

# SSH management (restrict to operator IP/CIDR where possible)
ufw allow 22/tcp comment 'SSH'

# Caddy HTTPS / WSS reverse proxy (signaling API & WebSocket)
ufw allow 80/tcp comment 'ACME HTTP challenge'
ufw allow 443/tcp comment 'HTTPS & WSS signaling'

# Coturn STUN / TURN / TURNS relay ports
ufw allow 3478/tcp comment 'STUN/TURN TCP'
ufw allow 3478/udp comment 'STUN/TURN UDP'
ufw allow 5349/tcp comment 'TURNS TLS'
ufw allow 49152:49652/udp comment 'Coturn RTP relay ephemeral range'

# Never allow 8787/tcp publicly (dockers/reverse proxy stays on 127.0.0.1:8787)
ufw deny 8787/tcp comment 'Block direct unencrypted signaling access'

echo "UFW firewall rules staged. Review 'ufw status numbered' and enable with 'ufw --force enable'."
