terraform {
  required_version = ">= 1.8"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# ── Service Accounts ────────────────────────────────────────────────────────

resource "google_service_account" "worker" {
  account_id   = "bfs-worker"
  display_name = "BibleFinance Worker"
}

resource "google_service_account" "render" {
  account_id   = "bfs-render"
  display_name = "BibleFinance Render Job"
}

resource "google_service_account" "web" {
  account_id   = "bfs-web"
  display_name = "BibleFinance Web"
}

# ── GCS Bucket ──────────────────────────────────────────────────────────────

resource "google_storage_bucket" "assets" {
  name                        = "${var.project_id}-bfs-assets"
  location                    = var.region
  uniform_bucket_level_access = true
  force_destroy               = false

  lifecycle_rule {
    action { type = "Delete" }
    condition { age = 90 }
  }
}

resource "google_storage_bucket_iam_member" "worker_gcs" {
  bucket = google_storage_bucket.assets.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.worker.email}"
}

resource "google_storage_bucket_iam_member" "render_gcs" {
  bucket = google_storage_bucket.assets.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.render.email}"
}

# ── Cloud SQL ────────────────────────────────────────────────────────────────

resource "google_sql_database_instance" "main" {
  name             = "bfs-postgres"
  database_version = "POSTGRES_16"
  region           = var.region

  settings {
    tier = var.db_tier
    backup_configuration {
      enabled    = true
      start_time = "03:00"
    }
    ip_configuration {
      ipv4_enabled = false
      enable_private_path_for_google_cloud_services = true
    }
  }

  deletion_protection = true
}

resource "google_sql_database" "bfs" {
  name     = "bfs"
  instance = google_sql_database_instance.main.name
}

resource "google_sql_user" "worker" {
  name     = google_service_account.worker.email
  instance = google_sql_database_instance.main.name
  type     = "CLOUD_IAM_SERVICE_ACCOUNT"
}

resource "google_sql_user" "render" {
  name     = google_service_account.render.email
  instance = google_sql_database_instance.main.name
  type     = "CLOUD_IAM_SERVICE_ACCOUNT"
}

resource "google_project_iam_member" "worker_sql" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.worker.email}"
}

resource "google_project_iam_member" "render_sql" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.render.email}"
}

# ── Secret Manager ───────────────────────────────────────────────────────────

resource "google_secret_manager_secret" "anthropic_key" {
  secret_id = "anthropic-api-key"
  replication { auto {} }
}

resource "google_secret_manager_secret" "google_api_key" {
  secret_id = "google-api-key"
  replication { auto {} }
}

resource "google_secret_manager_secret_iam_member" "worker_anthropic" {
  secret_id = google_secret_manager_secret.anthropic_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.worker.email}"
}

resource "google_secret_manager_secret_iam_member" "worker_google" {
  secret_id = google_secret_manager_secret.google_api_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.worker.email}"
}

# ── Pub/Sub ──────────────────────────────────────────────────────────────────

resource "google_pubsub_topic" "pipeline" {
  name = "pipeline"
}

resource "google_pubsub_subscription" "worker_push" {
  name  = "pipeline-worker-push"
  topic = google_pubsub_topic.pipeline.name

  push_config {
    push_endpoint = "${google_cloud_run_v2_service.worker.uri}/pipeline"
    oidc_token {
      service_account_email = google_service_account.worker.email
    }
  }

  ack_deadline_seconds       = 600
  message_retention_duration = "86400s"

  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "300s"
  }
}

resource "google_pubsub_topic_iam_member" "worker_publish" {
  topic  = google_pubsub_topic.pipeline.name
  role   = "roles/pubsub.publisher"
  member = "serviceAccount:${google_service_account.worker.email}"
}

resource "google_pubsub_topic_iam_member" "render_publish" {
  topic  = google_pubsub_topic.pipeline.name
  role   = "roles/pubsub.publisher"
  member = "serviceAccount:${google_service_account.render.email}"
}

# ── Cloud Run — Worker ───────────────────────────────────────────────────────

resource "google_cloud_run_v2_service" "worker" {
  name     = "bfs-worker"
  location = var.region

  template {
    service_account = google_service_account.worker.email

    containers {
      image = var.worker_image

      env {
        name  = "GCS_BUCKET"
        value = google_storage_bucket.assets.name
      }
      env {
        name  = "GCP_PROJECT"
        value = var.project_id
      }
      env {
        name  = "PUBSUB_TOPIC"
        value = google_pubsub_topic.pipeline.name
      }
      env {
        name  = "RENDER_JOB_URL"
        value = "https://${var.region}-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/${var.project_id}/jobs/bfs-render:run"
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = "bfs-database-url"
            version = "latest"
          }
        }
      }
      env {
        name = "ANTHROPIC_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.anthropic_key.secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "GOOGLE_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.google_api_key.secret_id
            version = "latest"
          }
        }
      }

      resources {
        limits = {
          cpu    = "2"
          memory = "2Gi"
        }
      }
    }

    scaling {
      min_instance_count = 0
      max_instance_count = 10
    }
  }
}

# ── Cloud Run Job — Render ───────────────────────────────────────────────────

resource "google_cloud_run_v2_job" "render" {
  name     = "bfs-render"
  location = var.region

  template {
    template {
      service_account = google_service_account.render.email
      max_retries     = 2

      containers {
        image = var.render_image

        env {
          name  = "GCS_BUCKET"
          value = google_storage_bucket.assets.name
        }
        env {
          name  = "GCP_PROJECT"
          value = var.project_id
        }
        env {
          name  = "PUBSUB_TOPIC"
          value = google_pubsub_topic.pipeline.name
        }
        env {
          name = "DATABASE_URL"
          value_source {
            secret_key_ref {
              secret  = "bfs-database-url"
              version = "latest"
            }
          }
        }

        resources {
          limits = {
            cpu    = "4"
            memory = "8Gi"
          }
        }
      }

      timeout = "3600s"
    }
  }
}

resource "google_project_iam_member" "worker_run_invoker" {
  project = var.project_id
  role    = "roles/run.invoker"
  member  = "serviceAccount:${google_service_account.worker.email}"
}

# ── Cloud Run — Web ──────────────────────────────────────────────────────────

resource "google_cloud_run_v2_service" "web" {
  name     = "bfs-web"
  location = var.region

  template {
    service_account = google_service_account.web.email

    containers {
      image = var.web_image

      env {
        name  = "WORKER_URL"
        value = google_cloud_run_v2_service.worker.uri
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = "bfs-database-url"
            version = "latest"
          }
        }
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }
    }
  }
}

resource "google_cloud_run_v2_service_iam_member" "web_public" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.web.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# ── Outputs ──────────────────────────────────────────────────────────────────

output "web_url" {
  value = google_cloud_run_v2_service.web.uri
}

output "worker_url" {
  value = google_cloud_run_v2_service.worker.uri
}

output "gcs_bucket" {
  value = google_storage_bucket.assets.name
}

output "sql_instance" {
  value = google_sql_database_instance.main.connection_name
}
