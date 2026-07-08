resource "vercel_project" "frontend" {
  name      = "${var.project_name}-frontend"
  team_id   = var.vercel_team_id
  framework = "vite"

  git_repository = {
    type = "github"
    repo = replace(var.github_repo_url, "https://github.com/", "")
  }

  root_directory = "frontend"
}

resource "vercel_project_environment_variable" "api_url" {
  project_id = vercel_project.frontend.id
  team_id    = var.vercel_team_id
  key        = "VITE_API_URL"
  value      = render_web_service.backend.url
  target     = ["production", "preview"]
}

output "vercel_project_url" {
  value = "https://${vercel_project.frontend.name}.vercel.app"
}
