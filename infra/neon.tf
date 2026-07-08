resource "neon_project" "photobooth" {
  name      = "${var.project_name}-db"
  org_id    = var.neon_org_id
  region_id = "aws-us-east-1"

  history_retention_seconds = 86400
}

output "neon_database_url" {
  value     = neon_project.photobooth.connection_uri
  sensitive = true
}
