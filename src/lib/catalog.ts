import { PRODUCTS } from "@/data/products";
import { getCategory } from "@/data/categories";
import { getMontadora, MONTADORAS } from "@/data/montadoras";
import type { CategorySlug, Product, ProductLine } from "@/types/product";

export type SortKey = "relevancia" | "a-z" | "novidades";

export interface CatalogQuery {
  q?: string;
  categoria?: CategorySlug;
  /** Slug da montadora (ex.: "scania"), quando filtrado */
  montadora?: string;
  linha?: ProductLine;
  ordenar: SortKey;
}

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "relevancia", label: "Relevância" },
  { value: "a-z", label: "Nome (A–Z)" },
  { value: "novidades", label: "Novidades" },
];

export const LINE_LABELS: Record<ProductLine, string> = {
  diesel: "Linha Diesel",
  pesada: "Linha Pesada",
};

const VALID_LINES = Object.keys(LINE_LABELS) as ProductLine[];
const VALID_SORTS = SORT_OPTIONS.map((o) => o.value);

/** Remove acentos e baixa a caixa para busca tolerante. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Slug estável para uma montadora (ex.: "Mercedes-Benz" → "mercedes-benz"). */
export function montadoraSlug(name: string): string {
  return normalize(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Nomes presentes na importação. Limites de palavra evitam associar modelos
// ou trechos de outras palavras a uma marca. Aplicações compartilhadas são mantidas.
const BRAND_ALIASES: Record<string, string[]> = {
  "mercedes-benz": ["mercedes benz", "mercedez benz"],
  "volkswagen": ["volkswagen", "vw"],
  "citroen-peugeot": ["citroen", "peugeot"],
  "dodge-ram": ["dodge", "ram"],
  "sinotruk": ["sinotruk", "sinotruck"],
  "kia": ["kia"],
};
const brandMatchers = MONTADORAS.map((m) => ({
  slug: m.slug,
  patterns: (BRAND_ALIASES[m.slug] ?? [normalize(m.name).replace(/[^a-z0-9]+/g, " ")])
    .map((alias) => new RegExp(`(?:^| )${alias}(?: |$)`)),
}));

/** Marca de aplicação, não o tipo da peça importado no campo principal. */
export function productMontadoras(product: Pick<Product, "montadora" | "ficha">): string[] {
  const identify = (value: string) => {
    const text = normalize(value).replace(/[^a-z0-9]+/g, " ").trim();
    return brandMatchers.filter((m) => m.patterns.some((p) => p.test(text))).map((m) => m.slug);
  };
  const technical = identify(product.ficha.montadora);
  if (technical.length) return technical;
  const group = identify(product.ficha.grupo ?? "");
  return group.length ? group : identify(product.montadora);
}

const productBrands = new Map(PRODUCTS.map((p) => [p.code, productMontadoras(p)]));

export interface MontadoraEntry {
  slug: string;
  name: string;
  /** Nº de produtos cadastrados desta montadora (0 até vir a planilha do ERP) */
  count: number;
}

/**
 * Lista mestre de montadoras atendidas (todas as marcas do catálogo do cliente),
 * com a contagem de produtos já cadastrados de cada uma.
 */
export function listMontadoras(): MontadoraEntry[] {
  const counts = new Map<string, number>();
  for (const p of PRODUCTS) {
    for (const slug of productBrands.get(p.code) ?? []) {
      counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
  }
  return MONTADORAS.map((m) => ({ ...m, count: counts.get(m.slug) ?? 0 }));
}

/** Nome de exibição de uma montadora a partir do slug. */
export function montadoraName(slug: string): string | undefined {
  return getMontadora(slug)?.name;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Interpreta os searchParams da URL em uma consulta de catálogo validada. */
export function parseCatalogParams(params: RawParams): CatalogQuery {
  const q = first(params.q)?.trim() || undefined;

  const categoriaRaw = first(params.categoria);
  const categoria = getCategory(categoriaRaw ?? "")?.slug;

  const montadoraRaw = first(params.montadora);
  const montadora =
    montadoraRaw && getMontadora(montadoraRaw) ? montadoraRaw : undefined;

  const linhaRaw = first(params.linha) as ProductLine | undefined;
  const linha =
    linhaRaw && VALID_LINES.includes(linhaRaw) ? linhaRaw : undefined;

  const ordenarRaw = first(params.ordenar) as SortKey | undefined;
  const ordenar =
    ordenarRaw && VALID_SORTS.includes(ordenarRaw) ? ordenarRaw : "relevancia";

  if (q && exactSkuProducts(q).length) return { q, ordenar };
  return { q, categoria, montadora, linha, ordenar };
}

/** Zeros iniciais são equivalentes apenas em SKUs inteiramente numéricos. */
function numericSku(value: string): string | undefined {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed)
    ? trimmed.replace(/^0+(?=\d)/, "")
    : undefined;
}

function exactSkuProducts(q: string): Product[] {
  const sku = numericSku(q);
  return sku === undefined ? [] : PRODUCTS.filter((p) => numericSku(p.code) === sku);
}

/** O formulário e o servidor compartilham a regra de busca global por SKU. */
export function catalogSearchUrl(search: string, q: string): string {
  const params = new URLSearchParams(search);
  const trimmed = q.trim();
  if (trimmed) params.set("q", trimmed);
  else params.delete("q");
  if (trimmed && exactSkuProducts(trimmed).length) {
    for (const key of ["montadora", "categoria", "linha"]) params.delete(key);
  }
  const qs = params.toString();
  return `/produtos${qs ? `?${qs}` : ""}`;
}

function matchesQuery(product: Product, q: string): boolean {
  const needle = normalize(q);
  const haystack = normalize(
    [
      product.name,
      product.code,
      product.shortDescription,
      product.montadora,
      product.ficha.montadora,
      product.ficha.aplicacao,
      product.ficha.nOriginal ?? "",
      product.ficha.grupo ?? "",
      getCategory(product.category)?.name ?? "",
    ].join(" "),
  );
  return needle.split(/\s+/).every((term) => haystack.includes(term));
}

function sortProducts(products: Product[], sort: SortKey): Product[] {
  const sorted = [...products];
  switch (sort) {
    case "a-z":
      return sorted.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    case "novidades":
      return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "relevancia":
    default:
      return sorted.sort(
        (a, b) =>
          Number(b.featured ?? false) - Number(a.featured ?? false) ||
          a.name.localeCompare(b.name, "pt-BR"),
      );
  }
}

/** Aplica busca, filtros e ordenação sobre o catálogo. */
export function queryProducts(query: CatalogQuery): Product[] {
  let result = PRODUCTS;

  const q = query.q?.trim();
  if (q) {
    const exact = exactSkuProducts(q);
    // Um código interno existente é uma identificação global, não busca parcial.
    if (exact.length) return sortProducts(exact, query.ordenar);
    result = PRODUCTS.filter((p) => matchesQuery(p, q));
  }

  if (query.categoria) {
    result = result.filter((p) => p.category === query.categoria);
  }
  if (query.montadora) {
    result = result.filter((p) => productBrands.get(p.code)?.includes(query.montadora!));
  }
  if (query.linha) {
    result = result.filter((p) => p.lines.includes(query.linha!));
  }
  return sortProducts(result, query.ordenar);
}

/** Produtos relacionados: os declarados + complemento da mesma categoria. */
export function relatedProductsFor(product: Product, max = 8): Product[] {
  const related = product.relatedCodes
    .map((code) => PRODUCTS.find((p) => p.code === code))
    .filter((p): p is Product => Boolean(p));

  const seen = new Set([product.code, ...related.map((p) => p.code)]);
  for (const candidate of PRODUCTS) {
    if (related.length >= max) break;
    if (seen.has(candidate.code)) continue;
    if (candidate.category !== product.category) continue;
    related.push(candidate);
    seen.add(candidate.code);
  }
  return related.slice(0, max);
}
