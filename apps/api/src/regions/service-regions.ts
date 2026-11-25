import { BadRequestException } from '@nestjs/common';

export const NATIONWIDE_SERVICE_REGION = '전지역';

export function validateServiceRegions(regions: readonly string[], allowedRegions?: readonly string[]) {
  // 전지역은 개별 시·도 선택을 대신하는 단독 설정이다.
  if (regions.includes(NATIONWIDE_SERVICE_REGION) && regions.length !== 1) {
    throw new BadRequestException('전지역은 다른 서비스지역과 함께 선택할 수 없습니다.');
  }
  if (allowedRegions && regions.some(region => region !== NATIONWIDE_SERVICE_REGION && !allowedRegions.includes(region))) {
    throw new BadRequestException('서비스지역을 확인해 주세요.');
  }
}
