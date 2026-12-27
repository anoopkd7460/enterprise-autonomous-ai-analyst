#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run with sudo: sudo bash scripts/bootstrap-ec2.sh" >&2
  exit 1
fi

if [[ ! -f /etc/os-release ]]; then
  echo "Unsupported operating system." >&2
  exit 1
fi
. /etc/os-release
if [[ "$ID" != "ubuntu" || ! "$VERSION_ID" =~ ^24\.04$ ]]; then
  echo "This bootstrap is tested/documented for Ubuntu 24.04 LTS." >&2
  exit 1
fi

APP_USER="analyst"
APP_DIR="/opt/enterprise-autonomous-ai-analyst"
REPOSITORY_URL="https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst.git"

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl git jq awscli docker.io docker-compose-v2 nginx snapd

systemctl enable --now docker nginx

# Recent Certbot is required for Let's Encrypt IP-address short-lived certificates.
snap install core
snap refresh core
snap install --classic certbot
ln -sf /snap/bin/certbot /usr/local/bin/certbot
install -d -m 0755 /var/www/letsencrypt/.well-known/acme-challenge
chown -R www-data:www-data /var/www/letsencrypt

if ! id "$APP_USER" >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash "$APP_USER"
fi
usermod -aG docker "$APP_USER"

install -d -o "$APP_USER" -g "$APP_USER" -m 0750 "$APP_DIR"
if [[ ! -d "$APP_DIR/.git" ]]; then
  sudo -u "$APP_USER" git clone "$REPOSITORY_URL" "$APP_DIR"
fi

chown -R "$APP_USER:$APP_USER" "$APP_DIR"

if systemctl list-unit-files | grep -q '^amazon-ssm-agent.service'; then
  systemctl enable --now amazon-ssm-agent
elif systemctl list-unit-files | grep -q '^snap.amazon-ssm-agent.amazon-ssm-agent.service'; then
  systemctl enable --now snap.amazon-ssm-agent.amazon-ssm-agent.service
elif command -v snap >/dev/null 2>&1; then
  snap install amazon-ssm-agent --classic
  systemctl enable --now snap.amazon-ssm-agent.amazon-ssm-agent.service
else
  echo "Amazon SSM Agent is not installed and snap is unavailable." >&2
  exit 1
fi

echo "EC2 host bootstrap complete."
echo "Attach the documented least-privilege EC2 instance role, then verify:"
echo "  sudo -u $APP_USER aws sts get-caller-identity"
echo "  sudo -u $APP_USER docker version"
echo "  sudo -u $APP_USER docker compose version"
echo "Do not put application secrets on this host manually; deployment fetches them from SSM."
