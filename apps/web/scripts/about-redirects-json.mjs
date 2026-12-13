// Writes the load balancer's About redirect rules (infra/terraform/modules/load-balancer/about-redirects.json)
// from src/features/about/about-redirects.ts. Run by hand after changing the table: node scripts/about-redirects-json.mjs
// (Node 24 strips the TypeScript types). test/about/redirects.test.ts fails while the two differ.
import { writeFileSync } from 'node:fs';
import { ABOUT_LB_RULES } from '../src/features/about/about-redirects.ts';

const file = new URL('../../../infra/terraform/modules/load-balancer/about-redirects.json', import.meta.url);
writeFileSync(file, `${JSON.stringify(ABOUT_LB_RULES, null, 2)}\n`);
console.log(`about-redirects: ${ABOUT_LB_RULES.rules.length} rules written`);
