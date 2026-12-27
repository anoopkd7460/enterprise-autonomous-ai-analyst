#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run with sudo: sudo bash scripts/setup-ip-https.sh <EC2-public-ip>" >&2
  exit 1
fi

PUBLIC_IP="${1:-}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-}"
if [[ -z "$PUBLIC_IP" || -z "$CERTBOT_EMAIL" ]]; then
  echo "Usage: CERTBOT_EMAIL=<your-email> sudo bash scripts/setup-ip-https.sh <EC2-public-ip>" >&2
  exit 2
fi
python3 - "$PUBLIC_IP" <<'PY'
import ipaddress, sys
ip = ipaddress.ip_address(sys.argv[1])
if not ip.is_global:
    raise SystemExit("The supplied address must be globally routable.")
PY

command -v certbot >/dev/null || { echo "Certbot is missing; rerun bootstrap-ec2.sh." >&2; exit 1; }
install -d -m 0755 /var/www/letsencrypt/.well-known/acme-challenge
install -d -m 0755 /etc/nginx/sites-available /etc/nginx/sites-enabled

# HTTP-only Nginx config is needed before the first certificate exists.
cat >/etc/nginx/sites-available/enterprise-analyst <<'NGINX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
        default_type "text/plain";
        try_files $uri =404;
    }
    location / { return 308 https://$host$request_uri; }
}
NGINX
ln -sfn /etc/nginx/sites-available/enterprise-analyst /etc/nginx/sites-enabled/enterprise-analyst
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx
systemctl reload nginx

# First validate the challenge against the staging CA to avoid production rate limits.
certbot certonly --staging --cert-name "${PUBLIC_IP}-staging" --preferred-profile shortlived --webroot \
  --webroot-path /var/www/letsencrypt --ip-address "$PUBLIC_IP" \
  --non-interactive --agree-tos -m "$CERTBOT_EMAIL"

certbot certonly --preferred-profile shortlived --webroot \
  --webroot-path /var/www/letsencrypt --ip-address "$PUBLIC_IP" \
  --non-interactive --agree-tos -m "$CERTBOT_EMAIL"

sed "s/APP_PUBLIC_IP/$PUBLIC_IP/g" infra/nginx/enterprise-analyst.conf \
  >/etc/nginx/sites-available/enterprise-analyst
nginx -t
systemctl reload nginx

install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
cat >/etc/letsencrypt/renewal-hooks/deploy/reload-nginx <<'HOOK'
#!/bin/sh
systemctl reload nginx
HOOK
chmod 0755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx

systemctl enable --now snap.certbot.renew.timer
certbot renew --dry-run

echo "IP-based HTTPS configured for https://$PUBLIC_IP"
echo "Check renewal with: systemctl list-timers | grep -i certbot"
