import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { NavigationRepository, type MenuInput, type PageInput } from './navigation.repository';
import { categoryPath } from '../../categories/category-path';
import { CmsHtmlError, readCmsContent, readCmsHtml, validCmsHtmlPath } from '../../config/cms-html-storage';

const safeInternal = (url: string) => /^\/(?!\/)[a-z0-9/_-]*$/.test(url) && !url.includes('..') && !url.startsWith('/admin') && !url.startsWith('/odadmin');
const safeExternal = (url: string) => { try { const parsed = new URL(url); return ['http:', 'https:'].includes(parsed.protocol) && !!parsed.hostname && !parsed.username && !parsed.password; } catch { return false; } };
const duplicate = (error: unknown) => !!error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY';
const numberField = (value: unknown, max = 1_000_000) => { const n = Number(value); if (!Number.isSafeInteger(n) || n < 0 || n > max) throw new BadRequestException('숫자 입력값을 확인하세요.'); return n; };
const idField = (value: unknown) => { const n = numberField(value, Number.MAX_SAFE_INTEGER); if (n < 1) throw new BadRequestException('식별 번호를 확인하세요.'); return n; };
const optionalText = (value: unknown, max: number) => { if (value === null || value === undefined || value === '') return null; if (typeof value !== 'string' || value.length > max) throw new BadRequestException('텍스트 입력값을 확인하세요.'); return value.trim() || null; };

@Injectable()
export class NavigationService {
  constructor(private readonly repository: NavigationRepository) {}
  list() { return this.repository.menus(); }
  async deleteMenuTree(idx: number, childIds: unknown) {
    if (!Array.isArray(childIds) || childIds.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(childIds).size !== childIds.length) {
      throw new BadRequestException('삭제할 하위 메뉴 목록을 확인하세요.');
    }
    await this.repository.deleteMenuTree(idField(idx), childIds);
    return this.list();
  }
  async publicList() {
    const rows = await this.repository.menus();
    const visible = rows.filter(row => row.isVisible && (row.targetType !== 'page' || row.pageStatus === 'published') && (row.targetType !== 'category' || row.categoryStatus === 'active') && (row.targetType !== 'board' || row.boardStatus === 'active'));
    const parents = visible.filter(row => row.parentIdx === null).sort((a,b) => (a.groupCode === b.groupCode ? 0 : a.groupCode === 'business' ? -1 : 1) || a.displayOrder-b.displayOrder || a.idx-b.idx);
    return parents.map(parent => ({ ...parent, href: this.href(parent), children: visible.filter(row => row.parentIdx === parent.idx && row.groupCode === parent.groupCode).sort((a,b) => a.displayOrder-b.displayOrder || a.idx-b.idx).map(child => ({ ...child, href: this.href(child) })) }));
  }
  async homeSections() {
    const rows = await this.repository.menus();
    // 메인 목록 설정은 상단 메뉴 표시 여부와 독립적이며, 활성 업체 카테고리만 공개한다.
    return rows.filter(row => row.parentIdx === null && row.groupCode === 'business' && row.targetType === 'category' && row.isHomeVisible && row.categoryStatus === 'active')
      .map(row => ({ idx: row.idx, label: row.label, categoryIdx: row.categoryIdx, categoryCode: row.categoryCode, href: this.href(row) }));
  }
  href(row: { targetType: string; targetUrl: string | null; categoryCode: string | null; pageSlug: string | null; boardCode?: string | null }) { return row.targetType === 'page' ? `/pages/${row.pageSlug}` : row.targetType === 'board' ? `/boards/${row.boardCode}` : row.targetType === 'category' && row.categoryCode ? categoryPath(row.categoryCode) : row.targetUrl; }
  async saveMenu(body: Record<string, unknown>, idx?: number) {
    const parentIdx = body.parentIdx === null || body.parentIdx === undefined || body.parentIdx === '' ? null : idField(body.parentIdx);
    const parent = parentIdx ? await this.repository.menu(parentIdx) : null;
    if (parentIdx && (!parent || parent.parentIdx !== null || parent.idx === idx)) throw new BadRequestException('하위 메뉴는 2단계까지만 만들 수 있습니다.');
    if (parent?.targetType === 'external') throw new BadRequestException('외부 주소 메뉴에는 하위 메뉴를 둘 수 없습니다.');
    const currentMenu=idx?await this.repository.menu(idx):null;
    if (idx && !currentMenu) throw new NotFoundException('메뉴를 찾을 수 없습니다.');
    if (idx && (await this.repository.menus()).some(item => item.parentIdx === idx) && parentIdx !== null) throw new BadRequestException('하위 메뉴가 있는 항목은 다른 메뉴 아래로 이동할 수 없습니다.');
    const groupCode = body.groupCode;
    const targetType = body.targetType;
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    if (!['business','custom'].includes(String(groupCode)) || !['category','internal','page','external','board'].includes(String(targetType)) || !label || label.length > 100) throw new BadRequestException('메뉴 입력값을 확인하세요.');
    if (parent && parent.groupCode !== groupCode) throw new BadRequestException('상위 메뉴와 분류가 다릅니다.');
    if ((!parentIdx && groupCode === 'business' && targetType !== 'category') || (groupCode === 'custom' && targetType === 'category') || (groupCode === 'business' && targetType === 'board')) throw new BadRequestException('메뉴 분류와 연결 유형을 확인하세요.');
    if (idx && (await this.repository.menus()).some(item => item.parentIdx === idx && item.groupCode !== groupCode)) throw new BadRequestException('하위 메뉴가 있는 항목의 분류는 변경할 수 없습니다.');
    if (idx && targetType === 'external' && (await this.repository.menus()).some(item => item.parentIdx === idx)) throw new BadRequestException('하위 메뉴가 있는 항목은 외부 주소로 변경할 수 없습니다.');
    const categoryIdx = targetType === 'category' ? idField(body.categoryIdx) : null;
    const pageIdx = targetType === 'page' ? idField(body.pageIdx) : null;
    const boardIdx = targetType === 'board' ? idField(body.boardIdx) : null;
    const category = categoryIdx ? await this.repository.category(categoryIdx) : null;
    if (categoryIdx && !category) throw new BadRequestException('활성 카테고리를 선택하세요.');
    if (pageIdx && !(await this.repository.page(pageIdx))) throw new BadRequestException('페이지를 찾을 수 없습니다.');
    if (boardIdx && !(await this.repository.board(boardIdx))) throw new BadRequestException('게시판을 찾을 수 없습니다.');
    if (boardIdx && (await this.repository.menus()).some(item => item.idx !== idx && item.parentIdx === parentIdx && item.boardIdx === boardIdx)) throw new ConflictException('이미 같은 위치에 연결된 게시판입니다.');
    const targetUrl = targetType === 'internal' || targetType === 'external' ? optionalText(body.targetUrl, 500) : targetType === 'category' ? optionalText(body.targetUrl, 500) : null;
    if (targetType === 'internal' && (!targetUrl || !safeInternal(targetUrl))) throw new BadRequestException('내부 주소가 올바르지 않습니다.');
    if (targetType === 'external' && (!targetUrl || !safeExternal(targetUrl))) throw new BadRequestException('외부 주소가 올바르지 않습니다.');
    if (targetType === 'category' && targetUrl && !safeInternal(targetUrl)) throw new BadRequestException('업체 주소가 올바르지 않습니다.');
    if (targetType === 'category' && category) {
      if (targetUrl && targetUrl !== categoryPath(category.code)) throw new BadRequestException('카테고리의 고정 주소를 사용하세요.');
      if (!parentIdx && (await this.repository.menus()).some(item => item.idx !== idx && item.parentIdx === null && item.categoryIdx === categoryIdx)) throw new ConflictException('이미 메뉴에 연결된 카테고리입니다.');
    }
    if (!parentIdx && targetUrl && targetType !== 'page' && (await this.repository.menus()).some(item => item.idx !== idx && item.parentIdx === null && item.targetUrl === targetUrl)) throw new ConflictException('이미 사용 중인 최상위 메뉴 주소입니다.');
    const styleId=body.portfolioStyleGroupIdx==null||body.portfolioStyleGroupIdx===''?null:idField(body.portfolioStyleGroupIdx);
    if(styleId && (parentIdx!==null||groupCode!=='business'||targetType!=='category'))throw new BadRequestException('포트폴리오 스타일은 최상위 업체 메뉴에만 지정할 수 있습니다.');
    if(styleId && Number(currentMenu?.portfolioStyleGroupIdx)!==styleId && !(await this.repository.styleGroupEnabled(styleId)))throw new BadRequestException('사용 가능한 포트폴리오 스타일을 선택해 주세요.');
    const homeVisibility = body.isHomeVisible === undefined ? currentMenu?.isHomeVisible ?? 0 : body.isHomeVisible;
    const isHomeVisible = homeVisibility === true || homeVisibility === 1 ? 1 : homeVisibility === false || homeVisibility === 0 ? 0 : (() => { throw new BadRequestException('메인 페이지 노출 여부를 확인하세요.'); })();
    if (isHomeVisible && (parentIdx !== null || groupCode !== 'business' || targetType !== 'category')) throw new BadRequestException('메인 페이지 노출은 최상위 업체 메뉴에만 설정할 수 있습니다.');
    const input: MenuInput = { parentIdx, groupCode: groupCode as MenuInput['groupCode'], label, targetType: targetType as MenuInput['targetType'], categoryIdx, pageIdx, boardIdx, targetUrl, displayOrder: numberField(body.displayOrder ?? 0), isVisible: body.isVisible === true || body.isVisible === 1 ? 1 : body.isVisible === false || body.isVisible === 0 ? 0 : (() => { throw new BadRequestException('표시 여부를 확인하세요.'); })(), isHomeVisible, isEvent: body.isEvent === true || body.isEvent === 1 ? 1 : body.isEvent === false || body.isEvent === 0 || body.isEvent === undefined ? 0 : (() => { throw new BadRequestException('EVENT 표시 여부를 확인하세요.'); })(), portfolioStyleGroupIdx:styleId };
    await this.repository.saveMenu(input, idx);
    return this.list();
  }
  pages() { return this.repository.pages(); }
  async publicPage(slug: string) {
    const page = await this.repository.pageBySlug(slug);
    if (!page || page.statusCode !== 'published') throw new NotFoundException('페이지를 찾을 수 없습니다.');
    const { htmlFilePath, ...publicPage } = page;
    if (page.contentMode !== 'html_file') return publicPage;
    try { const fragment = await readCmsContent(htmlFilePath ?? ''); return { ...publicPage, content: '', safeHtml: fragment.html, safeCss: fragment.css, cssScope: fragment.scope }; }
    catch { throw new NotFoundException('페이지를 찾을 수 없습니다.'); }
  }
  async savePage(body: Record<string, unknown>, idx?: number) {
    const current = idx ? await this.repository.page(idx) : null;
    if (idx && !current) throw new NotFoundException('페이지를 찾을 수 없습니다.');
    const slug = typeof body.slug === 'string' ? body.slug.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const showTitle = body.showTitle === undefined ? current?.showTitle ?? 1 : body.showTitle === true || body.showTitle === 1 ? 1 : body.showTitle === false || body.showTitle === 0 ? 0 : null;
    // 이전 편집기 자료는 DB에 남겨 두고 HTML 파일 등록만 새 공개 방식으로 사용한다.
    const content = current?.content ?? '';
    const htmlFilePath = optionalText(body.htmlFilePath, 255);
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) || (current && current.slug !== slug) || !title || title.length > 150 || showTitle === null || !['draft','published'].includes(String(body.statusCode))) throw new BadRequestException('페이지 입력값을 확인하세요.');
    if (body.contentMode !== undefined && body.contentMode !== 'html_file') throw new BadRequestException('HTML 파일 방식만 저장할 수 있습니다.');
    if (htmlFilePath && !validCmsHtmlPath(htmlFilePath)) throw new BadRequestException('HTML 파일 경로는 저장소 안의 상대 .html 경로여야 합니다.');
    if (!htmlFilePath) throw new BadRequestException('HTML 파일 경로를 입력하세요.');
    try { await readCmsHtml(htmlFilePath); }
    catch (error) { throw new BadRequestException(error instanceof CmsHtmlError ? error.message : 'HTML 파일을 확인하세요.'); }
    const input: PageInput = { slug, title, showTitle, content, contentMode: 'html_file', htmlFilePath, imageUrl: current?.imageUrl ?? null, seoTitle: optionalText(body.seoTitle, 150), seoDescription: optionalText(body.seoDescription, 300), statusCode: body.statusCode as PageInput['statusCode'] };
    try { await this.repository.savePage(input, idx); return this.pages(); }
    catch (error) { if (duplicate(error)) throw new ConflictException('이미 사용 중인 페이지 주소입니다.'); throw error; }
  }
}
