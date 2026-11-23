import { defaultSiteMetadata, SiteDocument } from '../components/SiteDocument';
import NotFound from './not-found';

export const metadata = defaultSiteMetadata;

export default function GlobalNotFound() {
  return <SiteDocument><NotFound /></SiteDocument>;
}
