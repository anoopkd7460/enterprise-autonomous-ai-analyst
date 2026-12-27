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

The CI workflow now includes a gated `deploy-aws` job. A manual
`workflow_dispatch` must supply the exact 40-character `main` SHA. The workflow
reruns the full CI quality gate, validates that the requested SHA equals the
current `main` commit, and then pauses at the GitHub `production` environment
for required reviewer approval. Only after approval does it assume the AWS
deploy role through OIDC and dispatch the deployment to the configured EC2
instance through Systems Manager. Ordinary pushes and pull-request runs do not
deploy.

The infrastructure code and deployment automation are implemented in this
phase branch. AWS resources are not created by GitHub; the account owner must
provision the instance, roles, DNS, Parameter Store values, backup bucket, and
monitoring resources using the manual runbook below.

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


## AWS identity and least-privilege permissions

Use one EC2 instance and one Elastic IP. Do not create RDS, ECS, EKS, an Application Load Balancer, or a Redis service for this deployment.

### GitHub OIDC provider and deploy role

In IAM, create the GitHub OIDC identity provider if it does not already exist:

- Provider URL: `https://token.actions.githubusercontent.com`
- Audience: `sts.amazonaws.com`

Create an IAM role named `GitHubActions-EnterpriseAnalyst-Deploy`. Its trust policy must use the exact AWS account's OIDC provider ARN and this condition (replace the repository only if the repository is renamed):

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {
      "Federated": "arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
    },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": {
        "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
        "token.actions.githubusercontent.com:sub": "repo:anoopkd7460/enterprise-autonomous-ai-analyst:environment:production"
      }
    }
  }]
}
```

Restrict the GitHub `production` environment to the `main` branch and require a reviewer. This environment subject is what limits the role trust to the protected deployment environment.

Attach this inline policy to the GitHub deploy role (replace REGION, ACCOUNT_ID, and INSTANCE_ID):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "SendCommandsOnlyToTheAnalystInstance",
      "Effect": "Allow",
      "Action": "ssm:SendCommand",
      "Resource": [
        "arn:aws:ssm:REGION::document/AWS-RunShellScript",
        "arn:aws:ec2:REGION:ACCOUNT_ID:instance/INSTANCE_ID"
      ]
    },
    {
      "Sid": "ReadCommandExecutionResult",
      "Effect": "Allow",
      "Action": ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"],
      "Resource": "*"
    }
  ]
}
```

Do not create long-lived AWS access keys in GitHub. The workflow exchanges a short-lived GitHub OIDC token for temporary AWS credentials.

### EC2 instance role

Create an EC2 role (for example `EnterpriseAnalyst-EC2-Role`) trusted by `ec2.amazonaws.com`. Attach `AmazonSSMManagedInstanceCore` and this narrow inline policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "ReadOnlyApplicationSecrets",
    "Effect": "Allow",
    "Action": "ssm:GetParameter",
    "Resource": [
      "arn:aws:ssm:REGION:ACCOUNT_ID:parameter/enterprise-analyst/prod/app",
      "arn:aws:ssm:REGION:ACCOUNT_ID:parameter/enterprise-analyst/prod/pgadmin",
      "arn:aws:ssm:REGION:ACCOUNT_ID:parameter/enterprise-analyst/prod/postgres",
      "arn:aws:ssm:REGION:ACCOUNT_ID:parameter/enterprise-analyst/prod/runtime"
    ]
  }]
}
```

Attach this role to the EC2 instance using an instance profile. If you use a customer-managed KMS key for SecureString, grant this instance role `kms:Decrypt` on that key and constrain it to Systems Manager use. The default AWS-managed `aws/ssm` key is sufficient for a straightforward first deployment.

## Secure Parameter Store configuration

Create four **SecureString** parameters in Systems Manager Parameter Store. The values are JSON objects. Generate strong unique passwords and secrets locally; never paste real values into GitHub, this repository, or chat. For database passwords and the JWT signing secret, use cryptographically random hex strings (for example, `openssl rand -hex 32`); this avoids shell and Docker env-file quoting edge cases. Generate `SOURCE_KEY` with the Fernet command shown above.

| Parameter name | JSON keys |
|---|---|
| `/enterprise-analyst/prod/app` | `APP_DOMAIN`, `APP_ORIGIN`, `GROQ_API_KEY`, `LLM_MODEL`, `JWT_SECRET_KEY`, `SOURCE_KEY` |
| `/enterprise-analyst/prod/pgadmin` | `POSTGRES_PASSWORD` |
| `/enterprise-analyst/prod/postgres` | `BUSINESS_OWNER_PASSWORD`, `BUSINESS_READER_PASSWORD`, `AUTH_OWNER_PASSWORD` |
| `/enterprise-analyst/prod/runtime` | `BUSINESS_READER_PASSWORD`, `AUTH_OWNER_PASSWORD` |

Example *shape only* (use real values in the AWS console; do not use these placeholders as credentials):

```json
{
  "APP_DOMAIN": "YOUR_DOMAIN",
  "APP_ORIGIN": "https://YOUR_DOMAIN",
  "GROQ_API_KEY": "YOUR_PROVIDER_KEY",
  "LLM_MODEL": "openai/gpt-oss-20b",
  "JWT_SECRET_KEY": "GENERATE_A_LONG_RANDOM_SECRET",
  "SOURCE_KEY": "GENERATE_A_FERNET_KEY"
}
```

The other three parameters contain only their respective keys from the table. The deployment script retrieves these parameters on the EC2 host using its instance role, writes owner-only environment files, and never prints their values. The API container receives only the auth-owner and read-only business-reader database credentials; PostgreSQL admin and business-owner credentials are not passed to the API.

## GitHub repository configuration

In repository **Settings → Environments**, create `production`:

- Deployment branches: selected branches only → `main`.
- Required reviewers: add your own authorized reviewer (or a trusted maintainer).
- Prevent self-review if another reviewer is available.

In **Settings → Secrets and variables → Actions → Variables**, add:

| Variable | Value |
|---|---|
| `AWS_REGION` | Your selected AWS region, e.g. `ap-south-1` |
| `AWS_DEPLOY_ROLE_ARN` | Full ARN of `GitHubActions-EnterpriseAnalyst-Deploy` |
| `EC2_INSTANCE_ID` | The single EC2 instance ID |

No AWS access-key secret is required. Do not create a GitHub secret for the Groq key; the app key stays in Parameter Store.

## EC2 host bootstrap

After creating the instance and attaching its role:

1. Connect through Systems Manager Session Manager (not public SSH).
2. Install Git to retrieve the bootstrap script:

       sudo apt-get update
       sudo apt-get install -y git
       git clone https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst.git
       cd enterprise-autonomous-ai-analyst

3. Run the bootstrap:

       sudo bash scripts/bootstrap-ec2.sh

4. Set EC2 instance metadata options to **IMDSv2 required**; the deployment scripts use IMDSv2 to discover the instance region.
5. Verify the SSM agent is online in Systems Manager → Fleet Manager / Managed nodes.
6. Verify the instance profile identity:

       sudo -u analyst aws sts get-caller-identity

7. Verify Docker and Compose:

       sudo -u analyst docker version
       sudo -u analyst docker compose version

The script is intended for Ubuntu 24.04 LTS. It installs Docker, Compose, Git, jq, and AWS CLI, creates the unprivileged `analyst` account, and clones the repository. Do not add the `analyst` user to sudoers. The deployment is executed as this account through SSM.

## Manual, exact-SHA production release

1. Merge PR #5 only after its required `CI Quality Gate` is successful and review is complete.
2. Record the full 40-character SHA of the reviewed `main` commit.
3. Confirm the production environment, OIDC role, instance profile, EC2 ID, SSM parameters, DNS, and security group are configured.
4. Open GitHub → Actions → **Enterprise AI Analyst CI** → Run workflow.
5. Select branch `main`, enter the full approved SHA in `approval_sha`, and run the workflow.
6. The workflow reruns the complete quality gate. The `production` environment then pauses for its required reviewer approval.
7. After approval, GitHub OIDC assumes the deploy role and sends a command to the one EC2 instance through SSM.
8. The EC2 script verifies that the requested SHA is still the current `origin/main`, retrieves SecureString parameters, checks Compose, builds and starts the release, waits for PostgreSQL/API/frontend health, and checks the public HTTPS origin.
9. Confirm the workflow and SSM command both report success before declaring the release live.

If a workflow run fails, inspect its job logs and the corresponding Systems Manager command output. Do not bypass the required environment reviewer or branch protection.

## Backups, logs, and cost controls

- Create a private S3 backup bucket in the same region with Block Public Access enabled, default encryption, versioning, and a lifecycle rule appropriate to your retention needs.
- Grant the EC2 role only the required `s3:PutObject` / `s3:GetObject` / `s3:ListBucket` permissions for that bucket and prefix. Do not use a public bucket.
- Before enabling scheduled backups, run and restore-test a PostgreSQL backup in a separate test database. ChromaDB requires a consistent application-aware backup; do not assume a raw live file copy is safe.
- Configure CloudWatch Agent for memory and disk metrics; EC2 basic monitoring alone does not include guest memory/disk usage. Set alarms for CPU, status checks, memory, and disk.
- Retain container logs with rotation; never publish logs containing prompts, credentials, or personal data.
- Create an AWS Budget alert before provisioning. Review EC2, EBS, Elastic IP, S3, Parameter Store, data transfer, and CloudWatch costs. An allocated Elastic IP may incur charges when not attached to a running instance.
- Do not choose an EC2 size until measuring the actual backend/frontend image sizes, peak RAM, CPU, and disk needs. The backend image includes CPU-only PyTorch and may be substantially larger than a typical API image.
- Keep the existing NeuroRoute deployment and the historical Render/Streamlit deployment unchanged until the new service has passed acceptance and you explicitly approve any retirement.

## Rollback

Keep the previous approved SHA and persistent Docker volumes. To roll back, dispatch the previous SHA only after it is again the approved current `main` release candidate (or use a separately reviewed rollback procedure that explicitly permits a previously approved SHA). Never run `docker compose down -v`. Database schema changes must be backward-compatible or have a separately tested restore plan before rollback.



### S3 backup permissions

Add this inline policy to the EC2 instance role only after creating your private backup bucket (replace REGION, ACCOUNT_ID, and BUCKET_NAME):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListOnlyAnalystBackupPrefix",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::BUCKET_NAME",
      "Condition": {"StringLike": {"s3:prefix": ["enterprise-analyst/*"]}}
    },
    {
      "Sid": "ReadAndWriteOnlyAnalystBackups",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject"],
      "Resource": "arn:aws:s3:::BUCKET_NAME/enterprise-analyst/*"
    }
  ]
}
```

The `bash scripts/backup-all-to-s3.sh BUCKET_NAME` helper exports both PostgreSQL databases and takes a consistent ChromaDB volume snapshot. The ChromaDB step briefly stops the API to avoid copying a live database and automatically attempts to restart it. Both backups are uploaded with SSE-S3 from owner-only temporary storage. Keep S3 Block Public Access enabled and use bucket versioning and lifecycle retention.

To schedule the database backup daily at 02:30 UTC after validating the manual backup and restore rehearsal:

    sudo install -d -m 0750 -o root -g analyst /etc/enterprise-analyst
    echo 'S3_BUCKET=YOUR_PRIVATE_BUCKET' | sudo tee /etc/enterprise-analyst/backup.env
    sudo chown root:analyst /etc/enterprise-analyst/backup.env
    sudo chmod 0640 /etc/enterprise-analyst/backup.env
    sudo install -m 0644 infra/enterprise-analyst-backup.service /etc/systemd/system/
    sudo install -m 0644 infra/enterprise-analyst-backup.timer /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable --now enterprise-analyst-backup.timer

Check the first run with `systemctl start enterprise-analyst-backup.service` and `journalctl -u enterprise-analyst-backup.service`. The timer backs up PostgreSQL and ChromaDB. The ChromaDB snapshot briefly interrupts API requests; choose a low-traffic backup window and verify the API is healthy after the run.

For a restore rehearsal, download one dump to a protected temporary location, create an isolated test database, and restore into that database (never overwrite the production database during the rehearsal):

    aws s3 cp s3://BUCKET_NAME/enterprise-analyst/postgres/TIMESTAMP/analyst_business.dump ./analyst_business.dump
    docker compose --env-file .env -f compose.aws.yml exec -T postgres sh -lc 'PGPASSWORD="$POSTGRES_PASSWORD" createdb -U analyst_admin analyst_business_restore_test'
    docker compose --env-file .env -f compose.aws.yml exec -T postgres sh -lc 'PGPASSWORD="$POSTGRES_PASSWORD" pg_restore -U analyst_admin -d analyst_business_restore_test' < ./analyst_business.dump

Verify expected tables and row counts in the restore-test database, then remove that test database only after the rehearsal is complete.

### CloudWatch guest metrics

Install the Amazon CloudWatch Agent on the EC2 host and create the log group `/enterprise-analyst/ec2/system` with an explicit retention period. Use a configuration that collects `mem_used_percent` and `disk_used_percent` for the root filesystem, plus system/authentication logs. Grant the instance role only `cloudwatch:PutMetricData` (namespace `CWAgent`) and the required log-stream actions on that one log group. Create alarms for EC2 status checks, CPU, memory, and disk. The Docker Compose services already use the bounded `local` log driver (10 MB × 5 files per service); use `docker compose logs` through Session Manager for application diagnostics. Do not add an unrestricted log-export policy.


### CloudWatch Agent installation

The checked-in `infra/amazon-cloudwatch-agent.json` collects memory and root-disk utilization plus syslog/authentication logs. Create the log group and retention first:

    aws logs create-log-group --log-group-name /enterprise-analyst/ec2/system
    aws logs put-retention-policy --log-group-name /enterprise-analyst/ec2/system --retention-in-days 14
    curl -fLo /tmp/amazon-cloudwatch-agent.deb https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb
    sudo dpkg -i -E /tmp/amazon-cloudwatch-agent.deb
    sudo install -m 0644 infra/amazon-cloudwatch-agent.json /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json
    sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json -s

Add `logs:CreateLogStream`, `logs:PutLogEvents`, and `logs:DescribeLogStreams` to the EC2 role, scoped to `/enterprise-analyst/ec2/system` where supported. Also allow `cloudwatch:PutMetricData` with condition `cloudwatch:namespace = CWAgent` (PutMetricData requires Resource `*`). Create alarms for EC2 status checks, CPU, memory, and disk. The CloudWatch log group command must be run with an identity that has permission to create log groups and set retention.
