#!/usr/bin/env bash
# ==============================================================================
# Bind Custom Domain & Provision Free Azure Managed TLS Certificate
# ==============================================================================
# Prerequisites:
#   - Azure CLI (`az`) logged in (`az login`) with `containerapp` extension
#   - DNS CNAME and TXT (asuid.<subdomain>) records already propagated
#
# Usage:
#   CUSTOM_DOMAIN=qr-rechnig.slrg-arbon.ch ./infra/bind-custom-domain.sh
# ==============================================================================

set -euo pipefail

AZURE_RESOURCE_GROUP="${AZURE_RESOURCE_GROUP:-rg-swiss-qr-bill-api}"
CONTAINER_APP_NAME="${CONTAINER_APP_NAME:-ca-swiss-qr-bill-api}"
CONTAINER_APP_ENV="${CONTAINER_APP_ENV:-cae-swiss-qr-bill-api}"
CUSTOM_DOMAIN="${CUSTOM_DOMAIN:-qr-rechnig.slrg-arbon.ch}"

echo "==> Checking existing hostnames on ${CONTAINER_APP_NAME}..."
EXISTING="$(az containerapp hostname list \
  --name "$CONTAINER_APP_NAME" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --query "[?name=='${CUSTOM_DOMAIN}'].name" -o tsv)"

if [[ -z "$EXISTING" ]]; then
  echo "==> Adding custom hostname ${CUSTOM_DOMAIN}..."
  az containerapp hostname add \
    --hostname "$CUSTOM_DOMAIN" \
    --name "$CONTAINER_APP_NAME" \
    --resource-group "$AZURE_RESOURCE_GROUP" \
    --output none
else
  echo "==> Hostname ${CUSTOM_DOMAIN} is already added."
fi

echo "==> Binding ${CUSTOM_DOMAIN} with a free Azure Managed TLS certificate (CNAME validation)..."
az containerapp hostname bind \
  --hostname "$CUSTOM_DOMAIN" \
  --name "$CONTAINER_APP_NAME" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --environment "$CONTAINER_APP_ENV" \
  --validation-method CNAME \
  --output none

echo "==> Verifying HTTPS endpoint: https://${CUSTOM_DOMAIN}/health"
curl -sf "https://${CUSTOM_DOMAIN}/health" && echo ""
echo "Custom domain https://${CUSTOM_DOMAIN} is live with Managed TLS!"
