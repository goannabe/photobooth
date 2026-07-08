resource "cloudflare_r2_bucket" "photobooth" {
  account_id = var.cloudflare_account_id
  name       = var.project_name
  location   = "ENAM"
}

resource "cloudflare_api_token" "r2_access" {
  name = "${var.project_name}-r2-access"

  policy {
    permission_groups = ["c8fed203ed3043cba015a93ad1616f1f"] # Workers R2 Storage Edit
    resources = {
      "com.cloudflare.api.account.${var.cloudflare_account_id}" = "*"
    }
  }
}

output "r2_bucket_name" {
  value = cloudflare_r2_bucket.photobooth.name
}

output "r2_endpoint" {
  value = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com"
}

output "r2_access_key_id" {
  value     = cloudflare_api_token.r2_access.id
  sensitive = true
}

output "r2_secret_access_key" {
  value     = cloudflare_api_token.r2_access.value
  sensitive = true
}
