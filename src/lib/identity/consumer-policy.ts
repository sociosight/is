/** Resolve the deployment's Consumer profile independently of issuance and write gates. */
export function consumerPolicy() {
  const environment = process.env.NEXUS_CONSUMER_ENVIRONMENT;
  if (environment !== 'development' && environment !== 'staging' && environment !== 'production') return null;
  const audience = process.env.NEXUS_CONSUMER_RESOURCE;
  try {
    const origin = new URL(process.env.BETTER_AUTH_URL ?? '');
    if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash ||
        origin.username || origin.password || audience !== origin.origin + '/api/nexus/v1') return null;
    return { issuer: origin.origin + '/api/auth', audience, environment };
  } catch {
    return null;
  }
}

/** Legacy credential incident commands are restricted to local Development. */
export function isDevelopmentCredentialAdministration(environment: string, deployment = process.env.VERCEL_ENV) {
  return environment === 'development' && (deployment === undefined || deployment === 'development');
}

/** A Production issuer may serve separately registered Consumer environments.
 * Other deployments retain their configured cohort and registry isolation.
 */
export function consumerRegistryEnvironments(environment: string, deployment = process.env.VERCEL_ENV) {
  return deployment === 'production'
    ? ['development', 'staging', 'production']
    : [environment];
}
