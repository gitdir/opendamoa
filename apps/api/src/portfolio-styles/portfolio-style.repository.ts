import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { randomBytes } from 'node:crypto';

export type StyleOption={idx:number;groupIdx:number;value:string;label:string;displayOrder:number;isEnabled:number};
export type StyleGroup={idx:number;name:string;displayOrder:number;isEnabled:number;options:StyleOption[]};

@Injectable()
export class PortfolioStyleRepository {
  constructor(private readonly database:DatabaseService) {}
  private get db(){return this.database.db;}
  async groups():Promise<StyleGroup[]> {
    const groups=(await sql<Omit<StyleGroup,'options'>>`SELECT idx,name,display_order AS displayOrder,is_enabled AS isEnabled FROM portfolio_style_groups ORDER BY display_order,idx`.execute(this.db)).rows;
    const options=(await sql<StyleOption>`SELECT idx,group_idx AS groupIdx,value,label,display_order AS displayOrder,is_enabled AS isEnabled FROM portfolio_style_options ORDER BY display_order,idx`.execute(this.db)).rows;
    return groups.map(group=>({...group,options:options.filter(option=>Number(option.groupIdx)===Number(group.idx))}));
  }
  async labels():Promise<Map<string,string>> {const groups=await this.groups();return new Map(groups.flatMap(group=>group.options.map(option=>[option.value,option.label] as const)));}
  async groupForCategory(code:string):Promise<StyleGroup|null> {
    const id=(await sql<{idx:number}>`SELECT m.portfolio_style_group_idx AS idx FROM menu_items m JOIN categories c ON c.idx=m.category_idx JOIN portfolio_style_groups g ON g.idx=m.portfolio_style_group_idx AND g.is_enabled=1 WHERE m.parent_idx IS NULL AND m.group_code='business' AND c.code=${code} LIMIT 1`.execute(this.db)).rows[0]?.idx;
    return (await this.groups()).find(group=>Number(group.idx)===Number(id))??null;
  }
  async groupForBusiness(businessIdx:number):Promise<StyleGroup|null> {
    // 업체가 여러 업종에 속하면 메뉴 순서가 앞선 최상위 업체 메뉴를 사용한다.
    let id=(await sql<{idx:number}>`SELECT m.portfolio_style_group_idx AS idx FROM business_categories bc JOIN menu_items m ON m.category_idx=bc.category_idx AND m.parent_idx IS NULL AND m.group_code='business' JOIN portfolio_style_groups g ON g.idx=m.portfolio_style_group_idx AND g.is_enabled=1 WHERE bc.business_idx=${businessIdx} ORDER BY m.display_order,m.idx LIMIT 1`.execute(this.db)).rows[0]?.idx;
    if(!id)id=(await sql<{idx:number}>`SELECT m.portfolio_style_group_idx AS idx FROM legacy_sign_mappings lm JOIN categories c ON c.code='signs' JOIN menu_items m ON m.category_idx=c.idx AND m.parent_idx IS NULL AND m.group_code='business' JOIN portfolio_style_groups g ON g.idx=m.portfolio_style_group_idx AND g.is_enabled=1 WHERE lm.business_idx=${businessIdx} AND lm.source_table='gg5_write_sign' LIMIT 1`.execute(this.db)).rows[0]?.idx;
    return (await this.groups()).find(group=>Number(group.idx)===Number(id))??null;
  }
  async groupExists(idx:number){return !!(await sql`SELECT idx FROM portfolio_style_groups WHERE idx=${idx} AND is_enabled=1 LIMIT 1`.execute(this.db)).rows.length;}
  async createGroup(name:string){await sql`INSERT INTO portfolio_style_groups (name,display_order) SELECT ${name},COALESCE(MAX(display_order),0)+1 FROM portfolio_style_groups`.execute(this.db);}
  async updateGroup(idx:number,name:string,enabled:number,order:number){return sql`UPDATE portfolio_style_groups SET name=${name},is_enabled=${enabled},display_order=${order} WHERE idx=${idx}`.execute(this.db);}
  async deleteGroup(idx:number){return this.db.transaction().execute(async trx=>{const referenced=(await sql`SELECT idx FROM menu_items WHERE portfolio_style_group_idx=${idx} LIMIT 1`.execute(trx)).rows.length;const options=(await sql`SELECT idx FROM portfolio_style_options WHERE group_idx=${idx} LIMIT 1`.execute(trx)).rows.length;if(referenced||options)return false;const result=await sql`DELETE FROM portfolio_style_groups WHERE idx=${idx}`.execute(trx);return Number(result.numAffectedRows)>0;});}
  async createOption(groupIdx:number,label:string){const value=`opt_${randomBytes(12).toString('hex')}`;await sql`INSERT INTO portfolio_style_options (group_idx,value,label,display_order) SELECT ${groupIdx},${value},${label},COALESCE(MAX(display_order),0)+1 FROM portfolio_style_options WHERE group_idx=${groupIdx}`.execute(this.db);}
  async updateOption(idx:number,label:string,enabled:number,order:number){return sql`UPDATE portfolio_style_options SET label=${label},is_enabled=${enabled},display_order=${order} WHERE idx=${idx}`.execute(this.db);}
  async moveOption(idx:number,direction:-1|1){return this.db.transaction().execute(async trx=>{const item=(await sql<{groupIdx:number}>`SELECT group_idx AS groupIdx FROM portfolio_style_options WHERE idx=${idx} FOR UPDATE`.execute(trx)).rows[0];if(!item)return false;const rows=(await sql<{idx:number;displayOrder:number}>`SELECT idx,display_order AS displayOrder FROM portfolio_style_options WHERE group_idx=${item.groupIdx} ORDER BY display_order,idx FOR UPDATE`.execute(trx)).rows;const position=rows.findIndex(row=>Number(row.idx)===idx),other=rows[position+direction];if(!other)return true;const reordered=[...rows];[reordered[position],reordered[position+direction]]=[reordered[position+direction],reordered[position]];for(let order=0;order<reordered.length;order++)await sql`UPDATE portfolio_style_options SET display_order=${order} WHERE idx=${reordered[order].idx}`.execute(trx);return true;});}
  async deleteOption(idx:number){return this.db.transaction().execute(async trx=>{const option=(await sql<{value:string}>`SELECT value FROM portfolio_style_options WHERE idx=${idx} FOR UPDATE`.execute(trx)).rows[0];if(!option)return false;const referenced=(await sql`SELECT idx FROM business_portfolios WHERE JSON_CONTAINS(style_tags,JSON_QUOTE(${option.value})) LIMIT 1`.execute(trx)).rows.length;if(referenced)return false;await sql`DELETE FROM portfolio_style_options WHERE idx=${idx}`.execute(trx);return true;});}
}
