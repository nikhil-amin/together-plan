import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import { CfnApp, CfnBranch } from 'aws-cdk-lib/aws-amplify';
import type { Construct } from 'constructs';

/** The Amplify branch that serves the live site. */
export const SITE_BRANCH = 'main';

/**
 * The Next.js site (a static export) on AWS Amplify Hosting. The app isn't connected to GitHub: deploy/deploy.sh
 * builds the site (locally or in GitHub Actions) and uploads it, so the API's address can be
 * built in, and the site and the API always go out together.
 */
export class SiteStack extends Stack {
  /** The site's amplifyapp.com address, like https://main.d1abc.amplifyapp.com */
  readonly defaultOrigin: string;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const app = new CfnApp(this, 'App', {
      name: 'together-plan',
      description: 'TogetherPlan website (Next.js static export)',
      platform: 'WEB',
      // Every page is its own folder with an index.html (/checklist/ is checklist/index.html), so
      // Amplify serves them as they are. Addresses with no page get Next.js's 404 page.
      customRules: [{ source: '/<*>', target: '/404.html', status: '404-200' }],
    });

    new CfnBranch(this, 'Branch', {
      appId: app.attrAppId,
      branchName: SITE_BRANCH,
      stage: 'PRODUCTION',
      enableAutoBuild: false,
    });

    this.defaultOrigin = `https://${SITE_BRANCH}.${app.attrDefaultDomain}`;

    new CfnOutput(this, 'AppId', { value: app.attrAppId });
    new CfnOutput(this, 'SiteUrl', { description: "The site's amplifyapp.com address.", value: this.defaultOrigin });
  }
}
