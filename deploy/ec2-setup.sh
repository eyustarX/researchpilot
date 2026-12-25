#!/usr/bin/env bash
set -euo pipefail

# Bootstrap Ubuntu EC2 instance (t3.small) for ResearchPilot FastAPI backend.
# Installs Docker Engine, Docker Compose plugin, and Nginx reverse proxy.

sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg nginx postgresql-client

if ! command -v docker >/dev/null 2>&1; then
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg

  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
    sudo tee /etc/apt/sources.list.d/docker.list >/dev/null

  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo usermod -aG docker "$USER"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
sudo cp "${SCRIPT_DIR}/nginx/researchpilot.conf" /etc/nginx/sites-available/researchpilot
sudo ln -sf /etc/nginx/sites-available/researchpilot /etc/nginx/sites-enabled/researchpilot
sudo rm -f /etc/nginx/sites-enabled/default

sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

echo "EC2 setup complete. Next steps:"
echo "1. Populate .env at repo root with RDS DATABASE_URL, AWS_REGION, BEDROCK_MODEL_ID, OPENALEX_EMAIL, and CORS_ORIGINS."
echo "2. Initialize RDS schema: psql \"\$DATABASE_URL\" -f backend/app/db/schema.sql"
echo "3. Start backend: docker compose -f deploy/docker-compose.prod.yml up -d --build"
