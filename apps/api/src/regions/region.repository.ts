import { BadRequestException, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';

export type Province = { code: string; name: string; sortOrder: number };
export type Region = Province & { displayName: string; aliases: string[]; districts: string[] };

// 주소에 남아 있는 공식·이전 행정구역 명칭을 기존 지역 코드에 연결한다. 선택지와 순서는 DB가 결정한다.
const addressAliases: Record<string,string> = {
  서울특별시:'seoul', 경기도:'gyeonggi', 인천광역시:'incheon', 부산광역시:'busan',
  대구광역시:'daegu', 광주광역시:'gwangju', 대전광역시:'daejeon', 울산광역시:'ulsan',
  세종특별자치시:'sejong', 강원도:'gangwon', 강원특별자치도:'gangwon',
  충청북도:'chungbuk', 충청남도:'chungnam', 전라북도:'jeonbuk', 전북특별자치도:'jeonbuk',
  전라남도:'jeonnam', 전남광주통합특별시:'jeonnam', 경상북도:'gyeongbuk',
  경상남도:'gyeongnam', 제주도:'jeju', 제주특별자치도:'jeju',
};
function codeForName(name: string, provinces: Province[]): string | undefined {
  return provinces.find(item => item.name===name || item.code===name)?.code ?? addressAliases[name];
}

@Injectable()
export class RegionRepository {
  constructor(private readonly database: DatabaseService) {}

  async provinces(): Promise<Province[]> {
    const result = await sql<Province>`SELECT code, name, sort_order AS sortOrder FROM region_provinces ORDER BY sort_order, idx`.execute(this.database.db);
    return result.rows;
  }

  async regions(): Promise<Region[]> {
    const [provinces, addresses] = await Promise.all([
      this.provinces(),
      sql<{ address: string }>`SELECT DISTINCT address FROM businesses WHERE approval_status='approved' AND publication_status='published' AND operational_status='active' AND address IS NOT NULL`.execute(this.database.db),
    ]);
    const districts = new Map<string, Set<string>>();
    // 기존 검색과 동일하게 공개 업체 주소의 첫 두 토큰을 시도·시군구로 해석한다.
    for (const row of addresses.rows) {
      const [name, district] = row.address.trim().split(/\s+/);
      // 주소의 긴 행정구역 명칭과 기존 서비스지역의 짧은 명칭을 같은 시도에 연결한다.
      if (!codeForName(name,provinces)) continue;
      if (!districts.has(name)) districts.set(name, new Set());
      if (district && /[시군구읍면]$/.test(district)) districts.get(name)!.add(district);
    }
    return provinces.flatMap(item => {
      const names = [...districts.keys()].filter(name => codeForName(name,provinces)===item.code);
      if (!names.length) names.push(item.name);
      const aliases = Object.entries(addressAliases).filter(([,code]) => code===item.code).map(([name]) => name);
      return names.map(name => ({ ...item, name, displayName:item.name, aliases, districts:[...districts.get(name) ?? []].sort((a,b) => a.localeCompare(b,'ko')) }));
    });
  }

  async saveOrder(codes: unknown): Promise<Province[]> {
    if (!Array.isArray(codes) || codes.some(code => typeof code !== 'string')) throw new BadRequestException('지역 순서를 확인해 주세요.');
    await this.database.db.transaction().execute(async trx => {
      const existing = (await sql<{ code: string }>`SELECT code FROM region_provinces ORDER BY idx FOR UPDATE`.execute(trx)).rows.map(row => row.code);
      if (codes.length !== existing.length || new Set(codes).size !== existing.length || codes.some(code => !existing.includes(code))) throw new BadRequestException('지역 순서에 누락 또는 중복이 있습니다.');
      for (let index = 0; index < codes.length; index++) await sql`UPDATE region_provinces SET sort_order=${index + 1} WHERE code=${codes[index]}`.execute(trx);
    });
    return this.provinces();
  }

  async serviceRegionNames(): Promise<string[]> {
    const regions = await this.regions();
    return [...new Set(regions.flatMap(item => [item.code,item.name,item.displayName,...item.aliases]))];
  }

  async validOpeningRegion(value: string): Promise<boolean> {
    const regions = await this.regions();
    return regions.some(region => region.districts.length ? region.districts.some(district => value === `${region.name} ${district}`) : value === region.name);
  }
}
