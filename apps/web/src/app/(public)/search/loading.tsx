import { PublicLoadingOverlay } from '../../../components/PublicLoadingOverlay';
import { BusinessGridSkeleton } from '../../../components/PublicSkeletons';

export default function SearchLoading() {
  return <main className="search-results"><h1 className="search-results-title">업체 검색</h1><BusinessGridSkeleton /><PublicLoadingOverlay /></main>;
}
