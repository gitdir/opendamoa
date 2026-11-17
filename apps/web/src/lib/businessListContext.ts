export type BusinessListContext = {
  list: string;
  page: number;
  query: string;
  apiPath: string;
};

type RawQuery = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => typeof value === 'string' ? value.trim() : '';

export function businessListContext(raw: RawQuery): BusinessListContext {
  const requestedList = first(raw.list);
  const list = requestedList === 'signs' || requestedList === 'search' || /^category:[a-z0-9_-]{1,60}$/.test(requestedList)
    ? requestedList : 'search';
  const rawPage = first(raw.page);
  const page = /^[1-9]\d*$/.test(rawPage) && Number(rawPage) <= 100000 ? Number(rawPage) : 1;
  const query = new URLSearchParams({ list, page: String(page) });
  for (const key of ['q', 'region', 'district'] as const) {
    const value = first(raw[key]);
    if (value && value.length <= 100 && (key !== 'district' || query.has('region')) && !list.startsWith('category:')) query.set(key, value);
  }
  const key = list === 'signs' ? 'type' : list === 'search' ? 'category' : null;
  if (key) {
    const values = Array.isArray(raw[key]) ? raw[key] : raw[key] ? [raw[key]] : [];
    for (const value of [...new Set(values.map(item => item.trim()))].slice(0, 20)) {
      if (value && value.length <= 60) query.append(key, value);
    }
  }
  const filters = new URLSearchParams({ page: String(page), pageSize: '12' });
  if (list === 'signs') filters.set('category', 'signs');
  if (list.startsWith('category:')) filters.set('category', list.slice('category:'.length));
  for (const filter of ['q', 'region', 'district', 'type', 'category']) {
    for (const value of query.getAll(filter)) {
      if (filter === 'type' && list !== 'signs' || filter === 'category' && list !== 'search') continue;
      filters.append(filter, value);
    }
  }
  return { list, page, query: query.toString(), apiPath: `/businesses${query.has('q') ? '/search' : ''}?${filters}` };
}
