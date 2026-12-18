#!/usr/bin/env bash
# ==============================================================================
# Azure Container Apps Provisioning Script (Scale-to-Zero for Azure Nonprofit)
# ==============================================================================
# ZERO-CREDENTIALS POLICY:
# - Never hardcode real secrets, IBANs, tokens, or Azure subscription/tenant IDs
#   in this file.
# - Pass configuration via environment variables or enter interactively at runtime.
#
# Prerequisites:
#   - Azure CLI (`az`) logged in (`az login`)
#   - Container Apps extension installed (`az extension add --name containerapp --upgrade`)
# ==============================================================================

set -euo pipefail

# --- Non-secret defaults (override via environment variables) ---
AZURE_LOCATION="${AZURE_LOCATION:-switzerlandnorth}"
AZURE_RESOURCE_GROUP="${AZURE_RESOURCE_GROUP:-rg-swiss-qr-bill-api}"
LOG_ANALYTICS_WORKSPACE="${LOG_ANALYTICS_WORKSPACE:-law-swiss-qr-bill-api}"
CONTAINER_APP_ENV="${CONTAINER_APP_ENV:-cae-swiss-qr-bill-api}"
CONTAINER_APP_NAME="${CONTAINER_APP_NAME:-ca-swiss-qr-bill-api}"
GITHUB_OWNER="${GITHUB_OWNER:-<YOUR_GITHUB_OWNER>}"
GITHUB_REPO="${GITHUB_REPO:-swiss-qr-bill-api}"
GHCR_IMAGE="${GHCR_IMAGE:-ghcr.io/${GITHUB_OWNER,,}/${GITHUB_REPO,,}:latest}"
OIDC_APP_NAME="${OIDC_APP_NAME:-sp-github-${CONTAINER_APP_NAME}}"
ALLOWED_ORIGINS="${ALLOWED_ORIGINS:-}"
ENABLE_DOCS="${ENABLE_DOCS:-true}"

if [[ "$GITHUB_OWNER" == "<YOUR_GITHUB_OWNER>" ]]; then
  echo "ERROR: Please set GITHUB_OWNER (e.g. export GITHUB_OWNER=my-org) before running." >&2
  exit 1
fi

# --- Prompt for sensitive / deployment-specific values if not set in env ---
prompt_secret() {
  local var_name="$1"
  local prompt_text="$2"
  if [[ -z "${!var_name:-}" ]]; then
    read -r -s -p "${prompt_text}: " value
    echo ""
    printf -v "$var_name" '%s' "$value"
  fi
}

prompt_value() {
  local var_name="$1"
  local prompt_text="$2"
  local default_val="${3:-}"
  if [[ -z "${!var_name:-}" ]]; then
    if [[ -n "$default_val" ]]; then
      read -r -p "${prompt_text} [${default_val}]: " value
      value="${value:-$default_val}"
    else
      read -r -p "${prompt_text}: " value
    fi
    printf -v "$var_name" '%s' "$value"
  fi
}

prompt_secret API_TOKEN "Enter production API_TOKEN (min 24 random chars)"
if [[ "${#API_TOKEN}" -lt 24 ]]; then
  echo "ERROR: API_TOKEN must be at least 24 characters long." >&2
  exit 1
fi

prompt_secret CREDITOR_IBAN "Enter CREDITOR_IBAN (CH/LI IBAN or QR-IBAN)"
prompt_value CREDITOR_NAME "Enter CREDITOR_NAME"
prompt_value CREDITOR_STREET "Enter CREDITOR_STREET (optional)" ""
prompt_value CREDITOR_HOUSE_NUMBER "Enter CREDITOR_HOUSE_NUMBER (optional)" ""
prompt_value CREDITOR_POSTAL_CODE "Enter CREDITOR_POSTAL_CODE"
prompt_value CREDITOR_CITY "Enter CREDITOR_CITY"
prompt_value CREDITOR_COUNTRY_CODE "Enter CREDITOR_COUNTRY_CODE" "CH"

SUBSCRIPTION_ID="$(az account show --query id -o tsv)"
TENANT_ID="$(az account show --query tenantId -o tsv)"

echo "==> Ensuring Azure Container Apps provider & extension..."
az provider register --namespace Microsoft.App --wait
az provider register --namespace Microsoft.OperationalInsights --wait
az extension add --name containerapp --upgrade --only-show-errors

echo "==> Creating Resource Group: ${AZURE_RESOURCE_GROUP} (${AZURE_LOCATION})..."
az group create \
  --name "$AZURE_RESOURCE_GROUP" \
  --location "$AZURE_LOCATION" \
  --output none

echo "==> Creating Log Analytics Workspace: ${LOG_ANALYTICS_WORKSPACE}..."
az monitor log-analytics workspace create \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --workspace-name "$LOG_ANALYTICS_WORKSPACE" \
  --location "$AZURE_LOCATION" \
  --retention-time 30 \
  --output none

LAW_ID="$(az monitor log-analytics workspace show \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --workspace-name "$LOG_ANALYTICS_WORKSPACE" \
  --query customerId -o tsv)"
LAW_KEY="$(az monitor log-analytics workspace get-shared-keys \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --workspace-name "$LOG_ANALYTICS_WORKSPACE" \
  --query primarySharedKey -o tsv)"

echo "==> Creating Container Apps Environment: ${CONTAINER_APP_ENV}..."
az containerapp env create \
  --name "$CONTAINER_APP_ENV" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --location "$AZURE_LOCATION" \
  --logs-workspace-id "$LAW_ID" \
  --logs-workspace-key "$LAW_KEY" \
  --output none

echo "==> Creating/Updating Container App (scale-to-zero, 0.25 CPU, 0.5Gi RAM)..."
az containerapp create \
  --name "$CONTAINER_APP_NAME" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --environment "$CONTAINER_APP_ENV" \
  --image "$GHCR_IMAGE" \
  --target-port 8080 \
  --ingress external \
  --min-replicas 0 \
  --max-replicas 3 \
  --cpu 0.25 \
  --memory 0.5Gi \
  --secrets \
    "api-token=${API_TOKEN}" \
    "creditor-iban=${CREDITOR_IBAN}" \
  --env-vars \
    "NODE_ENV=production" \
    "PORT=8080" \
    "API_TOKEN=secretref:api-token" \
    "CREDITOR_IBAN=secretref:creditor-iban" \
    "CREDITOR_NAME=${CREDITOR_NAME}" \
    "CREDITOR_STREET=${CREDITOR_STREET}" \
    "CREDITOR_HOUSE_NUMBER=${CREDITOR_HOUSE_NUMBER}" \
    "CREDITOR_POSTAL_CODE=${CREDITOR_POSTAL_CODE}" \
    "CREDITOR_CITY=${CREDITOR_CITY}" \
    "CREDITOR_COUNTRY_CODE=${CREDITOR_COUNTRY_CODE}" \
    "ALLOWED_ORIGINS=${ALLOWED_ORIGINS}" \
    "ENABLE_DOCS=${ENABLE_DOCS}" \
    "TRUST_PROXY=1" \
  --output none

echo "==> Configuring Microsoft Entra ID App & GitHub Actions OIDC Federated Credential..."
APP_ID="$(az ad app list --display-name "$OIDC_APP_NAME" --query '[0].appId' -o tsv)"
if [[ -z "$APP_ID" ]]; then
  APP_ID="$(az ad app create --display-name "$OIDC_APP_NAME" --query appId -o tsv)"
fi

SP_OBJECT_ID="$(az ad sp list --filter "appId eq '${APP_ID}'" --query '[0].id' -o tsv)"
if [[ -z "$SP_OBJECT_ID" ]]; then
  SP_OBJECT_ID="$(az ad sp create --id "$APP_ID" --query id -o tsv)"
fi

az role assignment create \
  --assignee-object-id "$SP_OBJECT_ID" \
  --assignee-principal-type ServicePrincipal \
  --role Contributor \
  --scope "/subscriptions/${SUBSCRIPTION_ID}/resourceGroups/${AZURE_RESOURCE_GROUP}" \
  --output none

FEDERATED_NAME="github-main-oidc"
if ! az ad app federated-credential show --id "$APP_ID" --federated-credential-id "$FEDERATED_NAME" >/dev/null 2>&1; then
  az ad app federated-credential create \
    --id "$APP_ID" \
    --parameters "{
      \"name\": \"${FEDERATED_NAME}\",
      \"issuer\": \"https://token.actions.githubusercontent.com\",
      \"subject\": \"repo:${GITHUB_OWNER}/${GITHUB_REPO}:ref:refs/heads/main\",
      \"description\": \"GitHub Actions OIDC deployment from main branch\",
      \"audiences\": [\"api://AzureADTokenExchange\"]
    }" \
    --output none
fi

FQDN="$(az containerapp show \
  --name "$CONTAINER_APP_NAME" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --query properties.configuration.ingress.fqdn -o tsv)"

VERIFICATION_ID="$(az containerapp show \
  --name "$CONTAINER_APP_NAME" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --query properties.customDomainVerificationId -o tsv)"

echo ""
echo "=============================================================================="
echo "Azure Container Apps setup complete!"
echo "Service URL: https://${FQDN}"
echo ""
echo "Custom Domain DNS Records (add these at your DNS provider, then run ./infra/bind-custom-domain.sh):"
echo "  Type: CNAME | Host: <subdomain>       | Value: ${FQDN}"
echo "  Type: TXT   | Host: asuid.<subdomain> | Value: ${VERIFICATION_ID}"
echo ""
echo "Configure these GitHub Actions Secrets in ${GITHUB_OWNER}/${GITHUB_REPO}:"
echo "  AZURE_CLIENT_ID       = ${APP_ID}"
echo "  AZURE_TENANT_ID       = ${TENANT_ID}"
echo "  AZURE_SUBSCRIPTION_ID = ${SUBSCRIPTION_ID}"
echo ""
echo "Configure these GitHub Actions Variables in ${GITHUB_OWNER}/${GITHUB_REPO}:"
echo "  AZURE_RESOURCE_GROUP       = ${AZURE_RESOURCE_GROUP}"
echo "  AZURE_CONTAINER_APP_NAME   = ${CONTAINER_APP_NAME}"
echo "=============================================================================="
