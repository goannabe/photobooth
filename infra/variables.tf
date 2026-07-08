variable "neon_api_key" {
  type      = string
  sensitive = true
}

variable "neon_org_id" {
  type = string
}

variable "cloudflare_api_token" {
  type      = string
  sensitive = true
}

variable "cloudflare_account_id" {
  type = string
}

variable "vercel_api_token" {
  type      = string
  sensitive = true
}

variable "vercel_team_id" {
  type    = string
  default = null
}

variable "render_api_key" {
  type      = string
  sensitive = true
}

variable "render_owner_id" {
  type = string
}

variable "github_repo_url" {
  description = "e.g. https://github.com/<you>/photobooth"
  type        = string
}

variable "jwt_secret" {
  type      = string
  sensitive = true
}

variable "project_name" {
  type    = string
  default = "photobooth"
}
