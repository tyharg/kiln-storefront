variable "name" {
  type    = string
  default = "kiln"
}
variable "api_image" { type = string }
variable "web_image" { type = string }
variable "cloudflared_image" {
  type    = string
  default = "cloudflare/cloudflared:latest"
}
variable "replicas" {
  type    = number
  default = 2
}
variable "secrets" {
  description = "Environment variable to AWS secret ARN or Azure Key Vault secret ID. Include DATABASE_URL, REDIS_URL, TUNNEL_TOKEN and optionally MONGODB_URI."
  type        = map(string)
  validation {
    condition     = alltrue([for k in ["DATABASE_URL", "REDIS_URL", "TUNNEL_TOKEN"] : contains(keys(var.secrets), k)])
    error_message = "Set the three required secret references."
  }
}
locals {
  containers = {
    api    = { image = var.api_image, args = ["serve"] }
    worker = { image = var.api_image, args = ["worker"] }
    web    = { image = var.web_image, args = [] }
    tunnel = { image = var.cloudflared_image, args = ["tunnel", "--no-autoupdate", "run"] }
  }
  bindings = { for name, container in local.containers : name => { for key, id in var.secrets : key => id if(name == "tunnel" ? key == "TUNNEL_TOKEN" : name == "web" ? startswith(key, "PAYLOAD_") : key != "TUNNEL_TOKEN" && !startswith(key, "PAYLOAD_")) } }
}
