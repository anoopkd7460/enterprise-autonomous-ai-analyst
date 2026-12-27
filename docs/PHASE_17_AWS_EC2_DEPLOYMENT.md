# Phase 17 — AWS EC2 Deployment

## Objective

Deploy the current Next.js + FastAPI application (not the historical Streamlit V1)
to a single AWS EC2 host using Docker Compose, private container networking,
persistent storage, and automatic HTTPS.

This phase is not complete until the deployed application passes authenticated
smoke tests and a documented rollback exercise.

## Deployment topology

```text
Internet
   |
Route 53 / DNS A record
   |
EC2 Security Group: TCP 80, 443
   |
Caddy (automatic ACME HTTPS)
   |
Next.js frontend :3000 (private)
   |
FastAPI :8000 (private)
   |                         |
PostgreSQL 17           ChromaDB volume
(private network)       (persistent volume)
```

The PostgreSQL service is not published to the host. Frontend and API ports are
not published either; only Caddy exposes HTTP/HTTPS. Redis remains disabled
because authenticated cache isolation is not yet verified. External PostgreSQL
and MySQL sources continue to use the existing application-level source
validation and least-privilege reader contract.

## Included infrastructure

- `compose.aws.yml`: production-oriented service graph and private network.
- `infra/Caddyfile`: reverse proxy and automatic certificate management.
- `.env.aws.example`: non-secret configuration template.
- `.env.postgres.aws.example`: one-time database bootstrap credentials.
- `.env.pgadmin.aws.example`: PostgreSQL administrator secret, supplied only to PostgreSQL and the one-time bootstrap container.
- `.env.runtime.aws.example`: least-privilege credentials supplied to the API and application initializer.
- `backend/scripts/setup_postgres_databases.py`: idempotent database and role
  bootstrap, configured for container DNS and port 5432 in this deployment.
- `application-init`: creates authentication and resource tables without
  dropping existing tables.

Named volumes preserve PostgreSQL data, ChromaDB, and Caddy certificate state
across container replacement. Do not run `docker compose down -v` in production.

## EC2 prerequisites

Use a supported Ubuntu LTS image, a dedicated instance role, encrypted EBS,
and a security group with the minimum required inbound rules:

| Port | Source | Purpose |
|---|---|---|
| 80/TCP | Internet | ACME HTTP challenge and HTTP-to-HTTPS redirect |
| 443/TCP | Internet | HTTPS application traffic |
| 22/TCP | Disabled by default | Prefer AWS Systems Manager Session Manager |

Do not expose 3000, 8000, 5432, or 6379 publicly. Restrict outbound access
according to the LLM provider, package/image registries, certificate issuer,
and AWS management services used by the deployment.

Choose an EC2 instance size only after measuring the actual image footprint and
memory use. The current backend image includes CPU-only PyTorch and is large;
verify free disk space before pulling or building images. Configure CloudWatch
or an equivalent monitoring agent, disk alarms, memory/CPU alarms, and log
retention before production traffic.

## DNS and TLS

1. Create an A record for `APP_DOMAIN` pointing to the EC2 Elastic IP.
2. Set `APP_ORIGIN` to the exact HTTPS origin.
3. Allow inbound 80 and 443.
4. Caddy obtains and renews certificates automatically.
5. Confirm certificate issuance and HTTPS redirects before user acceptance.

Never set `APP_ORIGIN` to an HTTP URL in production.

## Secrets

Create four host-only files from the example templates: `.env`, `.env.postgres`,
`.env.pgadmin`, and `.env.runtime`. Set restrictive file permissions (owner
read/write only). Generate independent random values for the PostgreSQL
administrator, business owner, business reader, authentication owner, and JWT
signing secret. The PostgreSQL administrator secret is isolated in
`.env.pgadmin`; the API receives only the auth-owner and read-only business-reader
credentials from `.env.runtime`. The one-time database bootstrap service receives the database
administrator and owner credentials; the API receives only the auth-owner and
read-only business-reader credentials. Generate `SOURCE_KEY` with:

    python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"

Do not put secrets in Git, Docker build arguments, image layers, shell history,
workflow logs, or issue comments. Prefer AWS Systems Manager Parameter Store
SecureString or Secrets Manager for the eventual automated secret-delivery
workflow. The current templates are local-host setup examples, not a secrets
manager integration.

## Initial bootstrap sequence

The deployment sequence must be run from a reviewed commit SHA:

1. Provision EC2, Elastic IP, encrypted EBS, instance role, and security group.
2. Install Docker Engine and the Docker Compose plugin from trusted packages.
3. Clone the repository at the exact approved commit SHA (never deploy a moving
   branch name).
4. Create the four host-only environment files and validate permissions:

       cp .env.aws.example .env
       cp .env.postgres.aws.example .env.postgres
       cp .env.pgadmin.aws.example .env.pgadmin
       cp .env.runtime.aws.example .env.runtime
       chmod 600 .env .env.postgres .env.pgadmin .env.runtime
5. Validate Compose configuration before starting services:
   `docker compose --env-file .env -f compose.aws.yml config --quiet`.
6. Build/pull the reviewed application images.
7. Start PostgreSQL and wait for its health check.
8. Run the idempotent database bootstrap service.
9. Run application table initialization.
10. Start API, frontend, and Caddy; wait for health checks.
11. Verify HTTPS, authentication, analysis, document retrieval, and resource
    authorization with a dedicated non-admin smoke-test account.

Do not copy production data into the EC2 host as part of a first deployment.
Database migration and restoration must be a separately reviewed operation with
a tested backup and restore plan.

## Operations and rollback

- Back up PostgreSQL with encrypted, off-host storage and test restoration.
- Back up ChromaDB only with a consistent application-aware procedure.
- Monitor disk space because model/cache artifacts and Docker layers can grow.
- Pin image and dependency versions; avoid floating application tags.
- Keep the previous known-good release SHA and image identifiers.
- Roll back by redeploying the previous approved SHA and compatible image set.
- Do not delete persistent volumes during rollback.
- Rotate credentials through a planned procedure and verify service recovery.

## CI/CD release gate

The existing CI workflow has a manual release-approval job that records approval
for an exact full SHA on `main`. A production deploy job must depend on that
successful approval result in the same workflow run, verify that the approved
SHA is still the intended release candidate, and use short-lived AWS credentials
through GitHub OIDC. It must not deploy merely because the overall workflow
conclusion is successful; ordinary CI runs skip the approval job.

The current Phase 17 infrastructure files do not provision AWS resources and
do not perform a deployment. AWS account ID, region, domain, EC2 instance,
instance role, OIDC role, and secret storage remain operator-provided inputs.

## Acceptance checklist

- [ ] EC2 host uses a supported Ubuntu LTS image and encrypted storage.
- [ ] Security group exposes only 80/443 publicly; management uses SSM.
- [ ] DNS resolves to the Elastic IP.
- [ ] HTTPS certificate is issued and renews.
- [ ] PostgreSQL is private and persistent.
- [ ] API and frontend are private and healthy.
- [ ] ChromaDB data survives container recreation.
- [ ] Login, RBAC, resource grants, SQL, RAG, and analytics smoke tests pass.
- [ ] Backups are encrypted, off-host, and restore-tested.
- [ ] Monitoring and disk alarms are active.
- [ ] Exact-SHA CI approval and OIDC deployment are verified.
- [ ] Rollback to the previous approved SHA is tested.
