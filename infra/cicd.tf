variable "github_repo" {
  description = "GitHub repo no formato owner/repo"
  type        = string
}

# ── Artifact Registry ────────────────────────────────────────────────────────

resource "google_artifact_registry_repository" "bfs" {
  repository_id = "bfs"
  format        = "DOCKER"
  location      = var.region
  description   = "BibleFinance Studio AI — imagens de container"
}

# ── Service Account CI/CD ────────────────────────────────────────────────────

resource "google_service_account" "cicd" {
  account_id   = "bfs-cicd"
  display_name = "BibleFinance CI/CD (GitHub Actions)"
}

locals {
  cicd_roles = [
    "roles/run.admin",
    "roles/artifactregistry.writer",
    "roles/iam.serviceAccountUser",
    "roles/secretmanager.secretAccessor",
  ]
}

resource "google_project_iam_member" "cicd" {
  for_each = toset(local.cicd_roles)
  project  = var.project_id
  role     = each.value
  member   = "serviceAccount:${google_service_account.cicd.email}"
}

# ── Workload Identity Federation (keyless) ───────────────────────────────────

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github-pool"
  display_name              = "GitHub Actions Pool"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-provider"
  display_name                       = "GitHub OIDC"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }

  # Restringe ao repositório específico
  attribute_condition = "attribute.repository == '${var.github_repo}'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "cicd_wif" {
  service_account_id = google_service_account.cicd.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repo}"
}

# ── Outputs para usar nos secrets do GitHub ──────────────────────────────────

output "workload_identity_provider" {
  value       = google_iam_workload_identity_pool_provider.github.name
  description = "Valor para o secret WORKLOAD_IDENTITY_PROVIDER no GitHub"
}

output "cicd_service_account" {
  value       = google_service_account.cicd.email
  description = "Valor para o secret GCP_SERVICE_ACCOUNT no GitHub"
}

output "artifact_registry" {
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/bfs"
  description = "Prefixo do Artifact Registry para as imagens"
}
