export type PublicCategory = { idx: number; parentIdx: number | null; code: string; name: string; displayOrder: number };
export type PublicImage = { url: string; altText: string; role: string; displayOrder: number };
export type PublicBusiness = {
  businessCode: string;
  legacySign: boolean;
  name: string;
  description: string | null;
  location: { postcode: string | null; address: string | null; addressDetail?: string | null; latitude?: string | null; longitude?: string | null; kakaoPlaceId?: string | null };
  representativeImage: PublicImage | null;
  services: string[];
  categories: PublicCategory[];
  images?: PublicImage[];
  contact?: { phone: string | null; email: string | null; websiteUrl: string | null };
};
export type PaginatedBusinesses = { items: PublicBusiness[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
export type PublicPortfolio = { title: string; description: string | null; images: Array<{ url: string; altText: string; displayOrder: number }> };
export type ListFilters = { category?: string; region?: string; district?: string; keyword?: string; legacySign?: boolean; productionTypes?: string[]; page: number; pageSize: number };
export type SignFilterOptions = { regions: Array<{ name: string; districts: string[] }>; productionTypes: string[] };
