import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { RegionRepository } from '../regions/region.repository';
import { PortfolioStyleRepository } from '../portfolio-styles/portfolio-style.repository';
import { PublicPortfolioRepository } from './public-portfolio.repository';

@Injectable()
export class PublicPortfolioService {
  constructor(private readonly repository:PublicPortfolioRepository,private readonly regions:RegionRepository,private readonly styles:PortfolioStyleRepository) {}

  private category(value:unknown){if(value===undefined||value==='signs')return 'signs';if(value==='pos')return 'pos';throw new BadRequestException('포트폴리오 메뉴를 확인해 주세요.');}
  async filters(categoryInput?:string) { const group=await this.styles.groupForCategory(this.category(categoryInput));return {regions:await this.regions.regions(),concepts:group?.options.filter(option=>option.isEnabled).map(option=>({value:option.value,label:option.label}))??[],groupName:group?.name??null}; }

  async list(query:Record<string,unknown>) {
    const pageInput=query.page??'1',page=Number(pageInput);
    const keyword=query.q??'',regionInput=query.region??'',district=query.district??'';
    const category=this.category(query.category);
    const group=await this.styles.groupForCategory(category),available=group?.options.filter(option=>option.isEnabled)??[];
    const requested=query.concept===undefined?[]:Array.isArray(query.concept)?query.concept:[query.concept];
    if(typeof pageInput!=='string'||!/^[1-9]\d*$/.test(pageInput)||!Number.isSafeInteger(page)||page>100000||typeof keyword!=='string'||keyword.trim().length>100||typeof regionInput!=='string'||regionInput.length>100||typeof district!=='string'||district.length>100||requested.length>available.length||requested.some(value=>typeof value!=='string'||!available.some(option=>option.value===value))) throw new BadRequestException('검색 조건을 확인해 주세요.');
    const regions=await this.regions.regions();
    const region=regions.find(item=>[item.code,item.name,item.displayName,...item.aliases].includes(regionInput));
    if((regionInput&&!region)||(district&&(!region||!region.districts.includes(district))))throw new BadRequestException('지역 조건을 확인해 주세요.');
    const result=await this.repository.list({page,keyword:keyword.trim(),region:region?.name??'',district,concepts:[...new Set(requested as string[])],category});
    const ownerIds=[...new Set(result.items.map(item=>Number(item.ownerBusinessIdx)))];
    const ownerGroups=new Map(await Promise.all(ownerIds.map(async id=>[id,await this.styles.groupForBusiness(id)] as const)));
    const historicalLabels=await this.styles.labels();
    return {...result,items:result.items.map(({ownerBusinessIdx,...item})=>{
      // 저장된 값은 소유 업체의 스타일 그룹에서만 라벨을 찾고, 레거시 문자열은 원문을 유지한다.
      const labels=new Map(ownerGroups.get(Number(ownerBusinessIdx))?.options.map(option=>[option.value,option.label])??[]);
      return {...item,styleTags:Array.isArray(item.styleTags)?item.styleTags.map(tag=>labels.get(tag)??(tag.startsWith('opt_')?historicalLabels.get(tag):undefined)??tag):[]};
    })};
  }

  async detail(code:string,categoryInput?:string) {
    if(!/^[A-Za-z0-9]{12}$/.test(code))throw new NotFoundException();
    const category=this.category(categoryInput);
    const item=await this.repository.detail(code,category);
    if(!item)throw new NotFoundException();
    const {ownerBusinessIdx,customerAddress,...publicItem}=item;
    const group=await this.styles.groupForBusiness(Number(ownerBusinessIdx));
    const labels=new Map(group?.options.map(option=>[option.value,option.label])??[]);
    const historicalLabels=await this.styles.labels();
    // 상세 주소는 공개 응답에서 제외하고, 중앙 지역 목록과 일치하는 시/도·시/군/구만 시공지역으로 표시한다.
    const [provinceName,...addressParts]=customerAddress?.trim().split(/\s+/)??[];
    const province=(await this.regions.regions()).find(region=>[region.code,region.name,region.displayName,...region.aliases].includes(provinceName));
    const districtName=addressParts.slice(0,2).filter(part=>/^[가-힣]{1,10}[시군구]$/.test(part)).at(-1);
    const constructionRegion=province?[province.displayName,districtName].filter(Boolean).join(' '):null;
    return {...publicItem,constructionRegion,styleTags:Array.isArray(item.styleTags)?item.styleTags.map(tag=>labels.get(tag)??(tag.startsWith('opt_')?historicalLabels.get(tag):undefined)??tag):[]};
  }
  async related(code:string,categoryInput?:string) {
    if(!/^[A-Za-z0-9]{12}$/.test(code))throw new NotFoundException();
    return this.repository.related(code,this.category(categoryInput));
  }
  async businessGallery(code:string,categoryInput?:string) {
    if(!/^[A-Za-z0-9]{12}$/.test(code))throw new NotFoundException();
    return this.repository.businessGallery(code,this.category(categoryInput));
  }
}
