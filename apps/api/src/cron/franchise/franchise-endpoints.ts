import { brandAllotmentsCollector } from './collectors/brand-allotments.collector';
import { brandListCollector } from './collectors/brand-list.collector';
import { headquartersCollector } from './collectors/headquarters.collector';
import { operatingCostsCollector } from './collectors/operating-costs.collector';
import { startupCostsCollector } from './collectors/startup-costs.collector';
import { storeStatusCollector } from './collectors/store-status.collector';

export interface FranchiseEndpoint {
  path: string;
  year: 'jngBizCrtraYr' | 'yr';
  defaultYear: string;
  requiredId?: 'jnghdqrtrsMnno' | 'brandMnno';
}

export const franchiseEndpoints = {
  brands: brandListCollector,
  headquarters: headquartersCollector,
  'startup-costs': startupCostsCollector,
  stores: storeStatusCollector,
  'operating-costs': operatingCostsCollector,
  'brand-allotments': brandAllotmentsCollector,
} as const satisfies Record<string, FranchiseEndpoint>;
