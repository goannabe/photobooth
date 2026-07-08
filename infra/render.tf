# Note: the Render Terraform provider is community-maintained and its
# schema evolves quickly. Verify resource/attribute names against the
# provider docs (registry.terraform.io/providers/render-oss/render)
# before applying — this is written against the free-tier "web service
# from repo + Dockerfile" workflow.

resource "render_web_service" "backend" {
  name   = "${var.project_name}-api"
  plan   = "free"
  region = "oregon"

  runtime_source = {
    docker = {
      repo_url        = var.github_repo_url
      branch          = "main"
      docker_context  = "backend"
      dockerfile_path = "backend/Dockerfile"
    }
  }

  env_vars = {
    DATABASE_URL          = { value = neon_project.photobooth.connection_uri }
    JWT_SECRET            = { value = var.jwt_secret }
    R2_BUCKET             = { value = cloudflare_r2_bucket.photobooth.name }
    R2_ENDPOINT           = { value = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com" }
    R2_ACCESS_KEY_ID      = { value = cloudflare_api_token.r2_access.id }
    R2_SECRET_ACCESS_KEY  = { value = cloudflare_api_token.r2_access.value }
  }
}

output "render_service_url" {
  value = render_web_service.backend.url
}
