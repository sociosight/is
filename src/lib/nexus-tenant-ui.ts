export function nexusTenantUiEnabled(): boolean {
  return process.env.NEXUS_TENANT_UI_ENABLED === "true";
}
