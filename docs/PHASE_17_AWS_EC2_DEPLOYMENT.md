# Phase 17 — AWS EC2 Deployment (IP-based HTTPS)

## Architecture

This deployment follows the existing NeuroRoute EC2 pattern: a separate Ubuntu 24.04 EC2 instance, Docker Compose for application/data services, and host-level Nginx + Certbot for HTTPS using the EC2 public IP. No purchased domain, Route 53 zone, load balancer, RDS, ECS, EKS, NAT Gateway, or Redis is required.

Internet -> EC2 Security Group TCP 80/443 -> Host Nginx + Certbot -> 127.0.0.1:8080 (Next.js frontend) -> private Docker network -> FastAPI :8000, PostgreSQL 17, and ChromaDB volume.

Only Nginx is public. Frontend binds to host loopback 127.0.0.1:8080. API and PostgreSQL have no host-published ports. Redis remains disabled.

## Important IP certificate behavior

Let's Encrypt IP-address certificates are short-lived (approximately 160 hours / 6.7 days). Use a current Certbot release, the shortlived profile, and the webroot authenticator. The Certbot Nginx installer is not used for IP certificates; Nginx is configured explicitly. Automatic renewal and the Nginx reload deploy hook are mandatory.

## Before provisioning

- Use a separate EC2 instance from NeuroRoute. Do not modify NeuroRoute's instance, public IP, security group, volumes, or Nginx configuration.
- Use Ubuntu 24.04 LTS. Choose instance size only after checking current RAM/disk requirements and AWS pricing.
- Prefer an Elastic IP so the certificate-bound address remains stable.
- Attach an EC2 role with SSM access, read-only access to required Parameter Store SecureStrings, and narrowly scoped backup/monitoring permissions.
- Inbound security group: TCP 80 and 443 from the internet; SSH 22 disabled when using SSM Session Manager. Never expose 3000, 8000, 5432, or 6379.
- Encrypt EBS. Avoid RDS, ALB, NAT Gateway, ECS/EKS, and Redis for this single-instance design.

## Host bootstrap

Clone the repository and check out the reviewed Phase 17 commit on the new EC2 host, then run:

    sudo bash scripts/bootstrap-ec2.sh

This installs Docker/Compose, host Nginx, current Certbot via Snap, creates the unprivileged analyst user and application directory, and enables SSM Agent.

## Parameter Store SecureString documents

Create these four JSON SecureString parameters in the EC2 region:

- /enterprise-analyst/prod/app: APP_PUBLIC_IP, APP_ORIGIN, GROQ_API_KEY, LLM_MODEL, JWT_SECRET_KEY, SOURCE_KEY.
- /enterprise-analyst/prod/pgadmin: POSTGRES_PASSWORD.
- /enterprise-analyst/prod/postgres: BUSINESS_OWNER_PASSWORD, BUSINESS_READER_PASSWORD, AUTH_OWNER_PASSWORD.
- /enterprise-analyst/prod/runtime: BUSINESS_READER_PASSWORD, AUTH_OWNER_PASSWORD.

Set APP_PUBLIC_IP to the new EC2 public IPv4 and APP_ORIGIN to exactly https://<EC2_PUBLIC_IP>. Use strong independent passwords and a Fernet key for SOURCE_KEY. Never commit secrets or paste them into GitHub. The renderer creates allow-listed env files with mode 0600.

## First deployment (manual)

1. Provision the separate EC2 instance, stable public IP, encrypted EBS, security group, and instance role. Confirm SSM connectivity.
2. Clone the repository on EC2 and check out the reviewed commit SHA.
3. Create the four SecureString parameters described above.
4. Start the application services using the deployment script as the unprivileged account:

       sudo -u analyst -H bash -lc 'cd /opt/enterprise-autonomous-ai-analyst && bash scripts/deploy-aws.sh <APPROVED_MAIN_SHA>'

   The SHA must be the current origin/main commit. The script renders secrets, validates Compose, builds services, initializes databases idempotently, and waits for API/frontend health.
5. Configure IP HTTPS as root:

       sudo env CERTBOT_EMAIL=<YOUR_EMAIL> bash scripts/setup-ip-https.sh <EC2_PUBLIC_IP>

   This configures HTTP webroot challenge, requests an isolated staging IP certificate, requests the production short-lived IP certificate, installs Nginx TLS proxy config, adds a renewal deploy hook, enables the Certbot timer, and runs certbot renew --dry-run.
6. Verify https://<EC2_PUBLIC_IP>, HTTP-to-HTTPS redirect, login, RBAC, SQL, RAG, analytics, and resource authorization.

## Routine manual release

After a release is merged to main and CI passes, deploy manually on EC2 using the exact full main SHA. Do not configure an automated GitHub-to-AWS deployment unless you explicitly choose that later.

## Operations and recovery

- Check certificate and timer: sudo certbot certificates; systemctl list-timers | grep -i certbot; sudo certbot renew --dry-run.
- Check Nginx: sudo nginx -t && sudo systemctl status nginx.
- Check containers: sudo -u analyst docker compose --env-file .env -f compose.aws.yml ps.
- Never run docker compose down -v in production. Preserve PostgreSQL and ChromaDB volumes.
- Keep encrypted off-host PostgreSQL backups and consistent ChromaDB backups; test restoration.
- Monitor memory, disk, CPU, container health, logs, and backup completion.
- Roll back by deploying the previous reviewed SHA without deleting persistent volumes.
- If the EC2 public IP changes, update APP_PUBLIC_IP and APP_ORIGIN and issue a new IP certificate.

## Acceptance checklist

- [ ] Separate EC2 instance from NeuroRoute; stable public IP assigned.
- [ ] Only 80/443 publicly reachable; administration via SSM.
- [ ] Nginx runs on host; frontend published only on 127.0.0.1:8080.
- [ ] Let's Encrypt IP certificate issued with shortlived profile.
- [ ] Certbot renewal timer and Nginx reload hook active; dry-run succeeds.
- [ ] PostgreSQL/API private; Redis disabled.
- [ ] PostgreSQL and ChromaDB persistence verified.
- [ ] Login, RBAC, SQL, RAG, analytics and authorization tests pass.
- [ ] Backups and restore procedure verified.
