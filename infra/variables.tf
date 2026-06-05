variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region"
  type        = string
  default     = "us-central1"
}

variable "worker_image" {
  description = "Docker image URI for the worker service"
  type        = string
}

variable "render_image" {
  description = "Docker image URI for the render Cloud Run Job"
  type        = string
}

variable "web_image" {
  description = "Docker image URI for the web frontend"
  type        = string
}

variable "db_tier" {
  description = "Cloud SQL instance tier"
  type        = string
  default     = "db-f1-micro"
}
