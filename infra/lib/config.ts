/**
 * Settings for the AWS setup. deploy/setup.sh and deploy/deploy.sh pass them in from
 * deploy/settings.env, and the Deploy workflow from the repository's variables.
 */
export interface DeployConfig {
  /** AWS Region for everything. New AWS accounts from India are given Asia Pacific (Sydney). */
  region: string;
  /** The site's own address, like togetherplan.nikhilamin.com. Empty means only the amplifyapp.com address. */
  siteDomain: string;
  /** Folder in SSM Parameter Store that holds MONGO_URL. */
  parameterPath: string;
  /** The Firebase project that signs people in; the API accepts only its sign-in tokens. */
  firebaseProjectId: string;
  /** GitHub repository allowed to deploy, as owner/name. */
  githubRepo: string;
  /** The branch whose merges are deployed. */
  githubBranch: string;
  /** Set to "true" when the AWS account already has GitHub's sign-in provider (OIDC). */
  githubOidcProviderExists: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): DeployConfig {
  const siteDomain = (env.SITE_DOMAIN ?? 'togetherplan.nikhilamin.com').trim().toLowerCase();
  if (siteDomain && !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(siteDomain)) {
    throw new Error(`SITE_DOMAIN is "${siteDomain}". Use a name like togetherplan.nikhilamin.com, with no https:// or path.`);
  }
  const parameterPath = env.SSM_PARAMETER_PATH || '/together-plan/';
  if (!/^\/[\w.-]+(\/[\w.-]+)*\/$/.test(parameterPath)) {
    throw new Error('SSM_PARAMETER_PATH must start and end with a slash, like /together-plan/.');
  }
  const firebaseProjectId = (env.FIREBASE_PROJECT_ID ?? 'togetherplan').trim();
  if (!/^[a-z0-9-]{4,40}$/.test(firebaseProjectId)) {
    throw new Error(`FIREBASE_PROJECT_ID is "${firebaseProjectId}". Use the project ID from Firebase console > Project settings.`);
  }
  return {
    region: env.AWS_REGION || env.CDK_DEFAULT_REGION || 'ap-southeast-2',
    siteDomain,
    parameterPath,
    firebaseProjectId,
    githubRepo: env.GITHUB_REPO || 'nikhil-amin/together-plan',
    githubBranch: env.GITHUB_BRANCH || 'master',
    githubOidcProviderExists: env.GITHUB_OIDC_PROVIDER_EXISTS === 'true',
  };
}
