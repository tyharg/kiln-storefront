terraform {
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
  }
}
provider "azurerm" {
  features {}
}
variable "resource_group" { type = string }
variable "environment_id" { type = string }
variable "identity_id" { type = string }
resource "azurerm_container_app" "app" {
  name                         = var.name
  resource_group_name          = var.resource_group
  container_app_environment_id = var.environment_id
  revision_mode                = "Single"
  identity {
    type         = "UserAssigned"
    identity_ids = [var.identity_id]
  }
  dynamic "secret" {
    for_each = var.secrets
    content {
      name                = replace(lower(secret.key), "_", "-")
      key_vault_secret_id = secret.value
      identity            = var.identity_id
    }
  }
  template {
    min_replicas = var.replicas
    max_replicas = var.replicas
    dynamic "container" {
      for_each = local.containers
      content {
        name   = container.key
        image  = container.value.image
        cpu    = 0.5
        memory = "1Gi"
        args   = length(container.value.args) > 0 ? container.value.args : null
        env {
          name  = "KILN_ENV"
          value = "production"
        }
        env {
          name  = "KILN_AUTO_MIGRATE"
          value = "true"
        }
        dynamic "env" {
          for_each = local.bindings[container.key]
          content {
            name        = env.key
            secret_name = replace(lower(env.key), "_", "-")
          }
        }
      }
    }
  }
}
