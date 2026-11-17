export type BusinessInput = {
  name: string; description: string | null; phone: string | null; email: string | null; websiteUrl: string | null;
  postcode: string | null; address: string | null; addressDetail: string | null;
  latitude: number | null; longitude: number | null; kakaoPlaceId: string | null;
  approvalStatus: 'pending' | 'approved' | 'rejected'; publicationStatus: 'hidden' | 'published';
  categoryIds: number[]; services: string[];
  images: { url: string; altText: string; role: 'representative' | 'gallery'; displayOrder: number }[];
  contactMobile?: string | null; serviceRegions?: string[]; keywords?: string[]; snsLinks?: string[];
};
