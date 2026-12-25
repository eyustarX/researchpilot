# ResearchPilot — AWS Deployment & QA Runbook (Mussie)

This runbook covers the Week-1 MVP AWS architecture defined in [`docs/requirements.md`](requirements.md):
- **Amazon RDS for PostgreSQL** (`db.t4g.micro`)
- **Amazon EC2** (`t3.small` Ubuntu + Docker + Nginx) for the FastAPI + LangGraph backend
- **AWS Amplify** (connected to `frontend/`) for the Next.js UI

---

## 1. AWS Account Hygiene, Billing Guardrails & Bedrock IAM Role
1. Enable **MFA** on the AWS root user and create a least-privilege IAM deploy user (never use root keys).
2. Create an **AWS Budgets** monthly cost budget (e.g., \$10–\$20 threshold) with email alerts at 50%, 80%, and 100%.
3. Create an **EC2 IAM Role** (`AWS Service -> EC2`) with an inline policy allowing Amazon Bedrock invocation (`bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream`, plus `aws-marketplace:ViewSubscriptions` if using Anthropic models) and confirm model access for `eu.amazon.nova-lite-v1:0` in **`eu-central-1` (Frankfurt)** (recommended low-latency region from Ethiopia).

---

## 2. Amazon RDS (PostgreSQL)
1. Provision an RDS PostgreSQL 16 instance (`db.t4g.micro`, 20 GB gp3 storage, **not** publicly accessible).
2. Create database `researchpilot`.
3. Configure the RDS Security Group inbound rule:
   - **Type:** PostgreSQL (`TCP 5432`)
   - **Source:** Backend EC2 Security Group ID only (never `0.0.0.0/0`).
4. From the EC2 instance (which has security-group access to RDS), initialize the schema:
   ```bash
   psql "$DATABASE_URL" -f backend/app/db/schema.sql
   ```

---

## 3. Amazon EC2 Backend (Docker + Nginx)
1. Launch an Ubuntu 24.04 `t3.small` instance in `eu-central-1` (attached to the **Bedrock IAM Role** from Section 1) with Security Group inbound rules:
   - `22/TCP` from your IP only (SSH)
   - `80/TCP` (and `443/TCP` after TLS) from `0.0.0.0/0` (HTTP/HTTPS)
2. Clone the repository and run the setup script:
   ```bash
   git clone https://github.com/eyustarX/researchpilot.git
   cd researchpilot
   bash deploy/ec2-setup.sh
   ```
3. Create `.env` on the EC2 host (never commit `.env` to Git):
   ```dotenv
   AWS_REGION=eu-central-1
   BEDROCK_MODEL_ID=eu.amazon.nova-lite-v1:0
   MOCK_MODE=false
   USE_MOCK_AGENTS=false
   DATABASE_URL=postgresql://<rds_user>:<rds_password>@<rds-endpoint>:5432/researchpilot?sslmode=require
   OPENALEX_EMAIL=<team_email>
   CORS_ORIGINS=https://<your-amplify-domain>
   ```
4. Build and start the backend container:
   ```bash
   docker compose -f deploy/docker-compose.prod.yml up -d --build
   ```
5. Verify health locally and via Nginx:
   ```bash
   curl -fsS http://127.0.0.1:8000/health
   curl -fsS http://<ec2-public-ip>/health
   ```
6. *(Recommended for HTTPS with a custom domain)* Install Certbot and issue a TLS certificate so Amplify (HTTPS) can call the API without mixed-content blocking:
   ```bash
   sudo apt-get install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d api.yourdomain.com
   ```

---

## 4. AWS Amplify Frontend (Next.js)
1. Connect the GitHub repository to **AWS Amplify Hosting** using [`deploy/amplify.yml`](../deploy/amplify.yml).
2. Set the Amplify environment variable:
   - `NEXT_PUBLIC_API_URL=https://<backend-api-domain>`
3. Update `CORS_ORIGINS` in the EC2 `.env` with the Amplify URL and restart the backend container:
   ```bash
   docker compose -f deploy/docker-compose.prod.yml up -d
   ```

---

## 5. Day 6–7 End-to-End Citation Verification Checklist
Run the citation verification suite before merging to `main`:
```bash
pytest backend/tests -v
```
And verify the live deployment with the benchmark query:
1. `POST /api/research` with `"How can machine learning improve road damage detection in developing countries?"` -> returns `202` + `session_id`.
2. Poll `GET /api/research/{session_id}/status` until `status == "completed"` and `current_step == "done"`.
3. Inspect `GET /api/research/{session_id}/report`:
   - Confirm `references` contains real DOIs/URLs and every `[n]` marker in claims/summary maps to a valid `references` item.
4. Inspect `GET /api/research/{session_id}/evidence-map`:
   - Confirm every edge's `claim_id` and `paper_id` exist in `nodes`, and every `stance` is one of `supports`, `contradicts`, `contextual`.
5. Reload `/research/{session_id}` in the browser to confirm PostgreSQL persistence.
