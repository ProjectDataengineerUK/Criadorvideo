#!/usr/bin/env bash
# setup-gcp.sh — Bootstrap do projeto GCP para o BibleFinance Studio AI.
# Execute UMA VEZ antes do `terraform apply`.
#
# Pré-requisitos:
#   - gcloud autenticado: gcloud auth login
#   - gcloud CLI >= 460, terraform >= 1.8
#
# Uso:
#   export GCP_PROJECT=meu-projeto-id
#   export GITHUB_REPO=meu-user/Criadorvideo
#   bash scripts/setup-gcp.sh

set -euo pipefail

: "${GCP_PROJECT:?Defina a variável GCP_PROJECT}"
: "${GITHUB_REPO:?Defina GITHUB_REPO no formato owner/repo (ex: joao/criadorvideo)}"

REGION="${REGION:-us-central1}"

echo "==> Projeto : $GCP_PROJECT"
echo "==> Região  : $REGION"
echo "==> Repo    : $GITHUB_REPO"
echo

gcloud config set project "$GCP_PROJECT"

# ── APIs ─────────────────────────────────────────────────────────────────────
echo "==> Habilitando APIs..."
gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  storage.googleapis.com \
  pubsub.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com \
  cloudresourcemanager.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  --quiet

# ── Terraform state bucket ────────────────────────────────────────────────────
STATE_BUCKET="${GCP_PROJECT}-tfstate"
if ! gcloud storage buckets describe "gs://${STATE_BUCKET}" &>/dev/null; then
  echo "==> Criando bucket de state Terraform: $STATE_BUCKET"
  gcloud storage buckets create "gs://${STATE_BUCKET}" \
    --location="$REGION" \
    --uniform-bucket-level-access
  gcloud storage buckets update "gs://${STATE_BUCKET}" --versioning
fi

# ── Terraform apply ───────────────────────────────────────────────────────────
echo "==> Rodando terraform..."
cd "$(dirname "$0")/../infra"

cat > backend.tf <<EOF
terraform {
  backend "gcs" {
    bucket = "${STATE_BUCKET}"
    prefix = "bfs/state"
  }
}
EOF

terraform init -reconfigure

terraform apply \
  -var="project_id=${GCP_PROJECT}" \
  -var="region=${REGION}" \
  -var="github_repo=${GITHUB_REPO}" \
  -var="worker_image=${REGION}-docker.pkg.dev/${GCP_PROJECT}/bfs/worker:latest" \
  -var="render_image=${REGION}-docker.pkg.dev/${GCP_PROJECT}/bfs/render:latest" \
  -var="web_image=${REGION}-docker.pkg.dev/${GCP_PROJECT}/bfs/web:latest" \
  -auto-approve

# ── Captura outputs ──────────────────────────────────────────────────────────
WIF_PROVIDER=$(terraform output -raw workload_identity_provider)
CICD_SA=$(terraform output -raw cicd_service_account)
REGISTRY=$(terraform output -raw artifact_registry)
SQL_INSTANCE=$(terraform output -raw sql_instance)

# ── Secrets GCP (chaves de API) ───────────────────────────────────────────────
echo
echo "==> Configure os secrets no Secret Manager:"
echo "    gcloud secrets versions add anthropic-api-key --data-file=<(echo -n 'sk-ant-...')"
echo "    gcloud secrets versions add google-api-key    --data-file=<(echo -n 'AIza...')"
echo
echo "    DATABASE_URL formato:"
echo "    postgresql://USER:PASS@/bfs?host=/cloudsql/${SQL_INSTANCE}"
echo "    gcloud secrets create bfs-database-url --data-file=<(echo -n 'postgresql://...')"

# ── Instruções GitHub Secrets ─────────────────────────────────────────────────
echo
echo "======================================================================"
echo "Adicione estes secrets no repositório GitHub:"
echo "  Settings → Secrets and variables → Actions → New repository secret"
echo "======================================================================"
echo
echo "  GCP_PROJECT_ID              = $GCP_PROJECT"
echo "  WORKLOAD_IDENTITY_PROVIDER  = $WIF_PROVIDER"
echo "  GCP_SERVICE_ACCOUNT         = $CICD_SA"
echo
echo "Artifact Registry (para referência):"
echo "  $REGISTRY"
echo
echo "==> Bootstrap concluído. Faça push para main para disparar o deploy."
