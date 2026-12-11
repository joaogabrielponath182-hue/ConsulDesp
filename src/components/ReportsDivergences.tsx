/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState, useEffect } from 'react';
import { Service, Expense, SubCategory, Client } from '../types';
import {
  AlertTriangle,
  Calendar,
  Search,
  Filter,
  CheckCircle2,
  Coins,
  Layers,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  Tag
} from 'lucide-react';
import { normalizePlate, getPlateVariants, plateMatchesSearch } from '../utils/plateMatcher';
import { formatDateBR } from '../utils/dateFormatter';
import { getClientWithPhone } from '../utils/phoneFormatter';

interface ReportsDivergencesProps {
  services: Service[];
  expenses: Expense[];
  subCategories: SubCategory[];
  clients?: Client[];
}

interface DivergenceRecord {
  id: string;
  serviceId: string;
  date: string;
  client: string;
  phone?: string;
  plate: string;
  plateKey: string;
  categoryDisplay: string;
  canonicalCategory: string;
  value: number;
  paymentMethod: string;
  status: string;
  description: string;
  operator?: string;
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

const formatCurrency = (val: number) => currencyFormatter.format(val);

const normalizeCat = (name?: string | null): string =>
  (name || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const normalizeForExclusion = (name?: string | null): string =>
  normalizeCat(name)
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const EXCLUDED_DIVERGENCE_CATEGORIES = new Set<string>([
  'ERRO CAIXA',
  'ERRO DE CAIXA',
  'ACERTO CAIXA',
  'ACERTO DE CAIXA',
  'ANTT',
  'BX COMUNICADO DE VENDA',
  'BAIXA COMUNICADO DE VENDA',
  'CANCELAMENTO ATPV E',
  'CANCELAMENTO ATPVE',
  'CANCELAMENTO ATPV',
  'CONSULTA VEICULAR',
  'DEPOSITO',
  'DEPOSITOS',
  'SERVICOS DE TERCEIROS',
  'SERVICO DE TERCEIROS',
  'SERVICOS DE TERCEIRO',
  'SERVICO DE TERCEIRO',
  'SUPORTE DE PLACAS',
  'SUPORTE DE PLACA'
]);

const isExcludedDivergenceCategory = (name?: string | null): boolean => {
  const cleaned = normalizeForExclusion(name);
  if (!cleaned) return false;
  if (EXCLUDED_DIVERGENCE_CATEGORIES.has(cleaned)) return true;
  if (cleaned.includes('ERRO') && cleaned.includes('CAIXA')) return true;
  if (cleaned.includes('ACERTO') && cleaned.includes('CAIXA')) return true;
  if (cleaned === 'ANTT' || cleaned.startsWith('ANTT ')) return true;
  if (cleaned.includes('COMUNICADO DE VENDA')) return true;
  if (cleaned.includes('CANCELAMENTO') && cleaned.includes('ATPV')) return true;
  if (cleaned.includes('CONSULTA VEICULAR')) return true;
  if (cleaned === 'DEPOSITO' || cleaned === 'DEPOSITOS' || cleaned.startsWith('DEPOSITO ')) return true;
  if (cleaned.includes('SERVICO') && cleaned.includes('TERCEIRO')) return true;
  if (cleaned.includes('SUPORTE') && cleaned.includes('PLACA')) return true;
  return false;
};

const getCanonicalPlateKey = (plate?: string | null): string => {
  const variants = getPlateVariants(plate);
  if (variants.length === 0) return '';
  return [...variants].sort()[0];
};

const isPlateEmptyOrNinfo = (plate?: string | null): boolean => {
  const clean = normalizePlate(plate);
  return !clean || clean === 'NINFO' || clean === 'SEMPLACA';
};

const extractPlatesFromText = (text?: string | null): string[] => {
  if (!text) return [];
  const matches = text.toUpperCase().match(/[A-Z]{3}[-\s]?[0-9][A-Z0-9][0-9]{2}/g);
  return matches ? matches.map(m => normalizePlate(m)).filter(Boolean) : [];
};

const getTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDateNDaysAgoStr = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const dateDiffDays = (d1: string, d2: string): number => {
  const t1 = new Date(`${d1.substring(0, 10)}T12:00:00Z`).getTime();
  const t2 = new Date(`${d2.substring(0, 10)}T12:00:00Z`).getTime();
  if (isNaN(t1) || isNaN(t2)) return 99999;
  return Math.round(Math.abs(t1 - t2) / 86400000);
};

const DIVERGENCES_FILTERS_STORAGE_KEY = 'dep_reports_divergences_filters_v1';

interface DivergencesFiltersStorage {
  search?: string;
  startDate?: string;
  endDate?: string;
  selectedCategory?: string;
  selectedStatus?: 'PAGO' | 'PENDENTE' | 'all';
  selectedOperator?: string;
  includeNoPlate?: boolean;
  sortOrder?: 'newest' | 'oldest' | 'highest';
  pageSize?: number;
}

const loadSavedDivergencesFilters = (): DivergencesFiltersStorage => {
  try {
    const raw = localStorage.getItem(DIVERGENCES_FILTERS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Erro ao carregar filtros salvos do relatório de divergências:', e);
  }
  return {};
};

export default function ReportsDivergences({
  services,
  expenses,
  subCategories,
  clients = []
}: ReportsDivergencesProps) {
  const initialFilters = useMemo(() => loadSavedDivergencesFilters(), []);

  // Filter states persisted in localStorage
  const [search, setSearch] = useState(initialFilters.search || '');
  const [startDate, setStartDate] = useState(initialFilters.startDate || '');
  const [endDate, setEndDate] = useState(initialFilters.endDate || '');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialFilters.selectedCategory || 'all');
  const [selectedStatus, setSelectedStatus] = useState<'PAGO' | 'PENDENTE' | 'all'>(initialFilters.selectedStatus || 'PAGO');
  const [selectedOperator, setSelectedOperator] = useState<string>(initialFilters.selectedOperator || 'all');
  const [includeNoPlate, setIncludeNoPlate] = useState<boolean>(Boolean(initialFilters.includeNoPlate));
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'highest'>(initialFilters.sortOrder || 'newest');

  // Pagination state
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(initialFilters.pageSize || 50);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, startDate, endDate, selectedCategory, selectedStatus, selectedOperator, includeNoPlate, sortOrder, pageSize]);

  useEffect(() => {
    try {
      const toSave: DivergencesFiltersStorage = {
        search,
        startDate,
        endDate,
        selectedCategory,
        selectedStatus,
        selectedOperator,
        includeNoPlate,
        sortOrder,
        pageSize
      };
      localStorage.setItem(DIVERGENCES_FILTERS_STORAGE_KEY, JSON.stringify(toSave));
    } catch (e) {
      console.error('Erro ao salvar filtros do relatório de divergências:', e);
    }
  }, [search, startDate, endDate, selectedCategory, selectedStatus, selectedOperator, includeNoPlate, sortOrder, pageSize]);

  // 1. Determine all coincident subcategories (present in both RECEITA and GASTO)
  const { coincidentCanonicals, canonicalizeCategory } = useMemo(() => {
    const receitaRaw = new Set<string>();
    const gastoRaw = new Set<string>();

    subCategories.forEach(sub => {
      const norm = normalizeCat(sub.name);
      if (!norm) return;
      if ((sub.type || 'RECEITA') === 'GASTO') {
        gastoRaw.add(norm);
      } else {
        receitaRaw.add(norm);
      }
    });

    services.forEach(srv => {
      srv.items?.forEach(it => {
        const norm = normalizeCat(it.name);
        if (norm) receitaRaw.add(norm);
      });
    });

    expenses.forEach(exp => {
      const catNorm = normalizeCat(exp.category);
      if (catNorm) gastoRaw.add(catNorm);
      exp.items?.forEach(it => {
        const itemNorm = normalizeCat(it.name);
        if (itemNorm) gastoRaw.add(itemNorm);
      });
    });

    const canonicalize = (norm: string): string => {
      if (!norm) return '';
      if (norm.endsWith('S') && norm.length > 3) {
        const singular = norm.slice(0, -1);
        if (receitaRaw.has(singular) || gastoRaw.has(singular)) {
          return singular;
        }
      }
      // Word-level singular fallback (e.g. TAXAS DETRAN <-> TAXA DETRAN)
      const wordSingular = norm
        .split(/\s+/)
        .map(w => (w.length > 3 && w.endsWith('S') ? w.slice(0, -1) : w))
        .join(' ');
      if (wordSingular !== norm && (receitaRaw.has(wordSingular) || gastoRaw.has(wordSingular))) {
        return wordSingular;
      }
      return norm;
    };

    const canonReceita = new Set<string>();
    receitaRaw.forEach(r => canonReceita.add(canonicalize(r)));

    const canonGasto = new Set<string>();
    gastoRaw.forEach(g => canonGasto.add(canonicalize(g)));

    const coincident = new Set<string>();
    canonReceita.forEach(c => {
      if (canonGasto.has(c) && !isExcludedDivergenceCategory(c)) {
        coincident.add(c);
      }
    });

    return {
      coincidentCanonicals: Array.from(coincident).sort(),
      canonicalizeCategory: canonicalize
    };
  }, [subCategories, services, expenses]);

  // 2. Compute all divergences across the database by matching (canonicalCategory, plateKey)
  // within a 12-month window (365 days), handling Saídas registered BEFORE or AFTER Entradas:
  //   Pass 1: 1-to-1 exact value within 12 months (<= 365 days)
  //   Pass 2: Multi-entry sum match (e.g. 455 + 240 = 695) within 12 months (<= 365 days, entry spread <= 45 days)
  //   Pass 3: 1-to-1 closest-date match within 12 months (<= 365 days) for markup categories (e.g. PLACA, VISTORIA)
  const allDivergences = useMemo(() => {
    if (coincidentCanonicals.length === 0) return [] as DivergenceRecord[];
    const coincidentSet = new Set(coincidentCanonicals);

    interface ExpenseToken {
      id: string;
      date: string;
      value: number;
      used: boolean;
    }
    const expensePool = new Map<string, ExpenseToken[]>();

    const addExpenseToken = (canonicalCat: string, plateRaw: string, date: string, value: number, tokenId: string) => {
      if (!coincidentSet.has(canonicalCat)) return;
      if (isPlateEmptyOrNinfo(plateRaw)) return;
      const plateKey = getCanonicalPlateKey(plateRaw);
      if (!plateKey) return;
      const key = `${canonicalCat}::${plateKey}`;
      const arr = expensePool.get(key);
      const token: ExpenseToken = { id: tokenId, date: date || '', value: Number(value) || 0, used: false };
      if (arr) {
        arr.push(token);
      } else {
        expensePool.set(key, [token]);
      }
    };

    expenses.forEach(exp => {
      const expCatCanon = canonicalizeCategory(normalizeCat(exp.category));
      if (exp.items && exp.items.length > 0) {
        exp.items.forEach((it, idx) => {
          const itemCatCanon = it.name ? canonicalizeCategory(normalizeCat(it.name)) : expCatCanon;
          const itemPlate = it.plate || exp.plate || '';
          const extracted = extractPlatesFromText(itemPlate);
          if (extracted.length > 0) {
            extracted.forEach((p, pIdx) => {
              addExpenseToken(itemCatCanon, p, exp.date, it.value, `${exp.id}-${idx}-${pIdx}`);
            });
          } else {
            addExpenseToken(itemCatCanon, itemPlate, exp.date, it.value, `${exp.id}-${idx}`);
          }
        });
      } else {
        const platesFromField = extractPlatesFromText(exp.plate);
        if (platesFromField.length > 0) {
          platesFromField.forEach((p, idx) => {
            addExpenseToken(expCatCanon, p, exp.date, exp.value, `${exp.id}-fld-${idx}`);
          });
        } else {
          const descPlates = extractPlatesFromText(exp.description);
          if (descPlates.length > 0) {
            descPlates.forEach((p, idx) => {
              addExpenseToken(expCatCanon, p, exp.date, exp.value, `${exp.id}-desc-${idx}`);
            });
          } else if (!isPlateEmptyOrNinfo(exp.plate)) {
            addExpenseToken(expCatCanon, exp.plate || '', exp.date, exp.value, exp.id);
          }
        }
      }
    });

    // Collect Entrada items belonging to coincident subcategories
    const candidateEntries: DivergenceRecord[] = [];

    services.forEach(srv => {
      if (!srv.items || srv.items.length === 0) return;
      // Filter by status preference before matching so unpaid services don't consume paid Saída tokens
      if (selectedStatus !== 'all' && srv.status !== selectedStatus) return;

      const hasNoPlate = isPlateEmptyOrNinfo(srv.plate);
      if (hasNoPlate && !includeNoPlate) return;

      const plateKey = hasNoPlate ? '' : getCanonicalPlateKey(srv.plate);

      srv.items.forEach((item, idx) => {
        const rawCat = normalizeCat(item.name);
        const canonCat = canonicalizeCategory(rawCat);
        if (!coincidentSet.has(canonCat)) return;

        candidateEntries.push({
          id: `${srv.id}::${item.id || idx}`,
          serviceId: srv.id,
          date: srv.date,
          client: srv.client || 'NÃO INFORMADO',
          phone: srv.phone,
          plate: (srv.plate || 'NINFO').trim().toUpperCase(),
          plateKey,
          categoryDisplay: (item.name || canonCat).trim().toUpperCase(),
          canonicalCategory: canonCat,
          value: Number(item.value) || 0,
          paymentMethod: srv.paymentMethod || 'PIX',
          status: srv.status || 'PAGO',
          description: srv.description || '',
          operator: srv.operator
        });
      });
    });

    const unmatched: DivergenceRecord[] = [];
    const entriesByGroup = new Map<string, DivergenceRecord[]>();

    candidateEntries.forEach(entry => {
      if (!entry.plateKey) {
        unmatched.push(entry);
        return;
      }
      const key = `${entry.canonicalCategory}::${entry.plateKey}`;
      const list = entriesByGroup.get(key);
      if (list) {
        list.push(entry);
      } else {
        entriesByGroup.set(key, [entry]);
      }
    });

    const VALUE_TOLERANCE = 0.10;
    const MAX_WINDOW_DAYS = 365;
    const TAXA_DETRAN_TOLERANCE = 10;

    entriesByGroup.forEach((groupEntries, key) => {
      const canonUpper = key.split('::')[0] || '';
      const isTaxaDetran = canonUpper.includes('TAXA') && canonUpper.includes('DETRAN');
      const tokens = expensePool.get(key) || [];

      if (tokens.length === 0) {
        if (isTaxaDetran) {
          const totalIn = groupEntries.reduce((sum, e) => sum + e.value, 0);
          if (totalIn > TAXA_DETRAN_TOLERANCE) {
            unmatched.push(...groupEntries);
          }
        } else {
          unmatched.push(...groupEntries);
        }
        return;
      }

      const entryMatched = new Array<boolean>(groupEntries.length).fill(false);

      // PASS 1: 1-to-1 exact value match within 12 months (Saída before or after Entrada), prioritized by closest date
      const exactPairs: Array<{ eIdx: number; xIdx: number; diff: number }> = [];
      for (let eIdx = 0; eIdx < groupEntries.length; eIdx++) {
        for (let xIdx = 0; xIdx < tokens.length; xIdx++) {
          const diff = dateDiffDays(groupEntries[eIdx].date, tokens[xIdx].date);
          if (diff <= MAX_WINDOW_DAYS && Math.abs(groupEntries[eIdx].value - tokens[xIdx].value) <= VALUE_TOLERANCE) {
            exactPairs.push({ eIdx, xIdx, diff });
          }
        }
      }
      exactPairs.sort((a, b) => a.diff - b.diff);

      for (const pair of exactPairs) {
        if (!entryMatched[pair.eIdx] && !tokens[pair.xIdx].used) {
          entryMatched[pair.eIdx] = true;
          tokens[pair.xIdx].used = true;
        }
      }

      // PASS 2: Multi-entry sum match (e.g. TAXA DETRAN 455 + 240 = 695) within 12 months (Saída before or after Entrada)
      for (let xIdx = 0; xIdx < tokens.length; xIdx++) {
        const expToken = tokens[xIdx];
        if (expToken.used || expToken.value <= 0) continue;

        // Gather unused entries within 12 months of this Saída
        const nearIndices: number[] = [];
        for (let eIdx = 0; eIdx < groupEntries.length; eIdx++) {
          if (entryMatched[eIdx]) continue;
          if (groupEntries[eIdx].value <= 0) continue;
          if (dateDiffDays(groupEntries[eIdx].date, expToken.date) <= MAX_WINDOW_DAYS) {
            nearIndices.push(eIdx);
          }
        }

        if (nearIndices.length < 2) continue;

        // Prioritize entries closest in date to the Saída (limit to 18 for fast DFS)
        nearIndices.sort((a, b) =>
          dateDiffDays(groupEntries[a].date, expToken.date) - dateDiffDays(groupEntries[b].date, expToken.date)
        );
        const searchPool = nearIndices.slice(0, 18);

        let bestSubset: number[] | null = null;
        let bestScore = Number.MAX_SAFE_INTEGER;
        const currentSubset: number[] = [];

        const dfs = (pos: number, currentSum: number) => {
          if (currentSum > expToken.value + VALUE_TOLERANCE) return;

          if (currentSubset.length >= 2 && Math.abs(currentSum - expToken.value) <= VALUE_TOLERANCE) {
            let minDate = groupEntries[currentSubset[0]].date;
            let maxDate = groupEntries[currentSubset[0]].date;
            let sumDiff = 0;
            const serviceIds = new Set<string>();

            for (const idx of currentSubset) {
              const ent = groupEntries[idx];
              if (ent.date < minDate) minDate = ent.date;
              if (ent.date > maxDate) maxDate = ent.date;
              sumDiff += dateDiffDays(ent.date, expToken.date);
              serviceIds.add(ent.serviceId);
            }

            const spreadDays = dateDiffDays(minDate, maxDate);
            if (spreadDays <= 45) {
              const score = sumDiff * 10 + spreadDays * 5 + (serviceIds.size - 1) * 3 + currentSubset.length;
              if (score < bestScore) {
                bestScore = score;
                bestSubset = [...currentSubset];
              }
            }
            return;
          }

          if (pos >= searchPool.length) return;

          for (let i = pos; i < searchPool.length; i++) {
            const idx = searchPool[i];
            currentSubset.push(idx);
            dfs(i + 1, currentSum + groupEntries[idx].value);
            currentSubset.pop();
          }
        };

        dfs(0, 0);

        if (bestSubset) {
          expToken.used = true;
          for (const idx of bestSubset) {
            entryMatched[idx] = true;
          }
        }
      }

      if (isTaxaDetran) {
        // Specific rule for TAXA DETRAN:
        // Compare total Entrada sum minus total Saída sum (within 12 months, before or after),
        // and only flag a divergence when (Entrada - Saída) > R$ 10,00.
        const remEntries = groupEntries
          .filter((_, idx) => !entryMatched[idx])
          .sort((a, b) => a.date.localeCompare(b.date));

        if (remEntries.length === 0) return;

        const eligibleRemTokens = tokens.filter(
          t => !t.used && remEntries.some(e => dateDiffDays(e.date, t.date) <= MAX_WINDOW_DAYS)
        );

        const remEntradaSum = remEntries.reduce((sum, e) => sum + e.value, 0);
        const remSaidaSum = eligibleRemTokens.reduce((sum, t) => sum + t.value, 0);
        const netDiff = remEntradaSum - remSaidaSum;

        if (netDiff <= TAXA_DETRAN_TOLERANCE) {
          return;
        }

        if (remSaidaSum <= 0) {
          unmatched.push(...remEntries);
          return;
        }

        // Deduct remaining Saída sum sequentially across remaining Entradas so only the uncovered balance is shown
        let remainingSaidaToDeduct = remSaidaSum;
        for (const entry of remEntries) {
          if (remainingSaidaToDeduct <= 0) {
            unmatched.push(entry);
            continue;
          }
          if (remainingSaidaToDeduct >= entry.value - 0.01) {
            remainingSaidaToDeduct = Math.max(0, remainingSaidaToDeduct - entry.value);
          } else {
            const uncoveredVal = Number((entry.value - remainingSaidaToDeduct).toFixed(2));
            remainingSaidaToDeduct = 0;
            unmatched.push({
              ...entry,
              value: uncoveredVal,
              description: `${entry.description ? entry.description + ' • ' : ''}Soma Entradas: ${formatCurrency(remEntradaSum)} | Saídas: ${formatCurrency(remSaidaSum)} | Dif.: ${formatCurrency(netDiff)}`
            });
          }
        }
        return;
      }

      // PASS 3: Closest-date 1-to-1 match within 12 months (Saída before or after Entrada) for other markup services
      const approxPairs: Array<{ eIdx: number; xIdx: number; diff: number }> = [];
      for (let eIdx = 0; eIdx < groupEntries.length; eIdx++) {
        if (entryMatched[eIdx]) continue;
        for (let xIdx = 0; xIdx < tokens.length; xIdx++) {
          if (tokens[xIdx].used) continue;
          const diff = dateDiffDays(groupEntries[eIdx].date, tokens[xIdx].date);
          if (diff <= MAX_WINDOW_DAYS) {
            approxPairs.push({ eIdx, xIdx, diff });
          }
        }
      }
      approxPairs.sort((a, b) => a.diff - b.diff);

      for (const pair of approxPairs) {
        if (!entryMatched[pair.eIdx] && !tokens[pair.xIdx].used) {
          entryMatched[pair.eIdx] = true;
          tokens[pair.xIdx].used = true;
        }
      }

      for (let eIdx = 0; eIdx < groupEntries.length; eIdx++) {
        if (!entryMatched[eIdx]) {
          unmatched.push(groupEntries[eIdx]);
        }
      }
    });

    return unmatched;
  }, [services, expenses, coincidentCanonicals, canonicalizeCategory, selectedStatus, includeNoPlate]);

  // Unique operators present in services
  const availableOperators = useMemo(() => {
    const set = new Set<string>();
    services.forEach(s => {
      if (s.operator && s.operator.trim()) {
        set.add(s.operator.trim());
      }
    });
    return Array.from(set).sort();
  }, [services]);

  // 3. Apply UI filters strictly
  const filteredDivergences = useMemo(() => {
    const trimmedSearch = search.trim().toUpperCase();

    const filtered = allDivergences.filter(item => {
      if (startDate && item.date < startDate) return false;
      if (endDate && item.date > endDate) return false;

      if (selectedCategory !== 'all' && item.canonicalCategory !== selectedCategory) {
        return false;
      }

      if (selectedOperator !== 'all') {
        const op = (item.operator || '').trim().toLowerCase();
        if (op !== selectedOperator.toLowerCase()) return false;
      }

      if (trimmedSearch) {
        const matchPlate = plateMatchesSearch(item.plate, trimmedSearch);
        const matchClient = item.client.toUpperCase().includes(trimmedSearch);
        const matchDesc = item.description.toUpperCase().includes(trimmedSearch);
        const matchCat = item.categoryDisplay.toUpperCase().includes(trimmedSearch);
        if (!matchPlate && !matchClient && !matchDesc && !matchCat) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === 'oldest') {
        return a.date.localeCompare(b.date);
      }
      if (sortOrder === 'highest') {
        return b.value - a.value || b.date.localeCompare(a.date);
      }
      return b.date.localeCompare(a.date);
    });
  }, [allDivergences, startDate, endDate, selectedCategory, selectedOperator, search, sortOrder]);

  // Stats
  const totalDivergentValue = useMemo(
    () => filteredDivergences.reduce((sum, item) => sum + item.value, 0),
    [filteredDivergences]
  );

  const uniquePlatesCount = useMemo(() => {
    const set = new Set<string>();
    filteredDivergences.forEach(d => {
      set.add(d.plateKey || d.plate);
    });
    return set.size;
  }, [filteredDivergences]);

  const countByCategory = useMemo(() => {
    const map: Record<string, { count: number; total: number }> = {};
    coincidentCanonicals.forEach(cat => {
      map[cat] = { count: 0, total: 0 };
    });
    filteredDivergences.forEach(d => {
      if (!map[d.canonicalCategory]) {
        map[d.canonicalCategory] = { count: 0, total: 0 };
      }
      map[d.canonicalCategory].count++;
      map[d.canonicalCategory].total += d.value;
    });
    return map;
  }, [filteredDivergences, coincidentCanonicals]);

  // Pagination
  const totalItems = filteredDivergences.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedItems = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredDivergences.slice(start, start + pageSize);
  }, [filteredDivergences, validCurrentPage, pageSize]);

  // Quick date presets
  const handleSetToday = () => {
    const today = getTodayStr();
    setStartDate(today);
    setEndDate(today);
  };

  const handleSetLast15Days = () => {
    setStartDate(getDateNDaysAgoStr(15));
    setEndDate(getTodayStr());
  };

  const handleSetCurrentMonth = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    setStartDate(`${year}-${month}-01`);
    setEndDate(getTodayStr());
  };

  const handleSetAllTime = () => {
    setStartDate('');
    setEndDate('');
  };

  const handleResetFilters = () => {
    setSearch('');
    setStartDate('');
    setEndDate('');
    setSelectedCategory('all');
    setSelectedStatus('PAGO');
    setSelectedOperator('all');
    setIncludeNoPlate(false);
    setSortOrder('newest');
    setCurrentPage(1);
    try {
      localStorage.removeItem(DIVERGENCES_FILTERS_STORAGE_KEY);
    } catch {}
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-10">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Total Divergências */}
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1.5 h-full bg-rose-500"></div>
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Serviços Sem Saída (Divergências)</p>
              <h3 className="text-2xl font-black text-rose-400 mt-1.5 font-mono">
                {filteredDivergences.length}
              </h3>
              <p className="text-[11px] text-slate-400 mt-1">
                Em <strong className="text-slate-200">{uniquePlatesCount}</strong> {uniquePlatesCount === 1 ? 'placa distinta' : 'placas distintas'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400">
              <AlertTriangle size={20} />
            </div>
          </div>
        </div>

        {/* Card 2: Valor Total Recebido s/ Saída */}
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1.5 h-full bg-amber-500"></div>
          <div className="flex justify-between items-start">
            <div>
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Valor Recebido s/ Saída Registrada</p>
              <h3 className="text-2xl font-black text-amber-400 mt-1.5 font-mono">
                {formatCurrency(totalDivergentValue)}
              </h3>
              <p className="text-[11px] text-slate-400 mt-1">
                Soma dos itens de entrada sem baixa em saídas
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400">
              <Coins size={20} />
            </div>
          </div>
        </div>

        {/* Card 3: Subcategorias Coincidentes */}
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-500"></div>
          <div className="flex justify-between items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Subcategorias Coincidentes</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {coincidentCanonicals.length === 0 ? (
                  <span className="text-xs text-slate-500 italic">Nenhuma coincidente encontrada</span>
                ) : (
                  coincidentCanonicals.map(cat => {
                    const stats = countByCategory[cat] || { count: 0, total: 0 };
                    const isSelected = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(prev => (prev === cat ? 'all' : cat))}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                            : stats.count > 0
                            ? 'bg-rose-950/30 text-rose-300 border-rose-500/30 hover:border-rose-400'
                            : 'bg-[#0F1115] text-slate-300 border-slate-800 hover:border-slate-700'
                        }`}
                        title={`Clique para filtrar por ${cat}`}
                      >
                        <span>{cat}</span>
                        <span className={`px-1.5 py-0.2 rounded font-mono text-[9px] ${
                          isSelected
                            ? 'bg-emerald-800 text-white'
                            : stats.count > 0
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}>
                          {stats.count}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0">
              <Layers size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200 uppercase tracking-wider">
            <Filter size={14} className="text-emerald-400" />
            <span>Filtros da Análise por Placa</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleSetToday}
              className="px-2.5 py-1 rounded-lg bg-[#0F1115] hover:bg-slate-800 border border-slate-800 text-[10px] font-bold uppercase text-slate-300 cursor-pointer transition-colors"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={handleSetLast15Days}
              className="px-2.5 py-1 rounded-lg bg-[#0F1115] hover:bg-slate-800 border border-slate-800 text-[10px] font-bold uppercase text-slate-300 cursor-pointer transition-colors"
            >
              Últimos 15 Dias
            </button>
            <button
              type="button"
              onClick={handleSetCurrentMonth}
              className="px-2.5 py-1 rounded-lg bg-[#0F1115] hover:bg-slate-800 border border-slate-800 text-[10px] font-bold uppercase text-slate-300 cursor-pointer transition-colors"
            >
              Este Mês
            </button>
            <button
              type="button"
              onClick={handleSetAllTime}
              className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase cursor-pointer transition-colors ${
                !startDate && !endDate
                  ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0F1115] hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
            >
              Todo Histórico
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1 rounded-lg bg-slate-800/70 hover:bg-slate-700 text-[10px] font-bold uppercase text-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw size={11} />
              Limpar Filtros
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Busca Texto / Placa / Cliente */}
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Buscar Placa ou Cliente
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Ex: ABC1234 ou nome do cliente..."
                className="w-full pl-9 pr-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 h-[38px]"
              />
            </div>
          </div>

          {/* Data Inicial */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Data Inicial
            </label>
            <input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              className="w-full px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 h-[38px]"
            />
          </div>

          {/* Data Final */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Data Final
            </label>
            <input
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
              className="w-full px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500 h-[38px]"
            />
          </div>

          {/* Subcategoria Coincidente */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Subcategoria
            </label>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs text-slate-200 font-bold uppercase focus:outline-none focus:border-emerald-500 h-[38px] cursor-pointer"
            >
              <option value="all">TODAS COINCIDENTES</option>
              {coincidentCanonicals.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Status da Entrada */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Status da Entrada
            </label>
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value as 'PAGO' | 'PENDENTE' | 'all')}
              className="w-full px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs text-slate-200 font-bold uppercase focus:outline-none focus:border-emerald-500 h-[38px] cursor-pointer"
            >
              <option value="PAGO">RECEBIDOS (PAGOS)</option>
              <option value="all">TODOS (PAGO + PEND.)</option>
              <option value="PENDENTE">APENAS PENDENTES</option>
            </select>
          </div>
        </div>

        {/* Secondary filter row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/60">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeNoPlate}
                onChange={e => setIncludeNoPlate(e.target.checked)}
                className="rounded border-slate-700 bg-[#0F1115] text-emerald-500 focus:ring-emerald-500/30"
              />
              <span>Incluir lançamentos sem placa (<span className="font-mono text-slate-400">NINFO</span>)</span>
            </label>

            {availableOperators.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Operador:</span>
                <select
                  value={selectedOperator}
                  onChange={e => setSelectedOperator(e.target.value)}
                  className="px-2.5 py-1 bg-[#0F1115] border border-slate-800 rounded-lg text-[11px] text-slate-200 font-bold uppercase focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="all">Todos</option>
                  {availableOperators.map(op => (
                    <option key={op} value={op}>{op}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown size={13} className="text-slate-400" />
            <select
              value={sortOrder}
              onChange={e => setSortOrder(e.target.value as 'newest' | 'oldest' | 'highest')}
              className="px-2.5 py-1 bg-[#0F1115] border border-slate-800 rounded-lg text-[11px] text-slate-200 font-bold uppercase focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="newest">Mais recentes</option>
              <option value="oldest">Mais antigas</option>
              <option value="highest">Maior valor</option>
            </select>
          </div>
        </div>
      </div>

      {/* Divergences List / Table */}
      <div className="bg-[#161B22] border border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 sm:px-6 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div className="flex items-center gap-2">
            <Tag size={16} className="text-rose-400" />
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                Entradas Recebidas Sem Saída Correspondente
              </h2>
              <p className="text-[10px] text-slate-400">
                Análise no prazo de 12 meses (considerando saídas antes ou depois da entrada, soma de valores e pagamento em Dinheiro ou PIX).
              </p>
            </div>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            {totalItems} {totalItems === 1 ? 'registro encontrado' : 'registros encontrados'}
          </span>
        </div>

        {coincidentCanonicals.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <AlertTriangle size={32} className="mx-auto text-amber-400/70" />
            <p className="text-sm font-bold text-slate-200">
              Nenhuma subcategoria coincidente encontrada
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Para detectar divergências, a mesma subcategoria (por exemplo, PLACA ou VISTORIA) precisa existir tanto em Entradas quanto em Saídas.
            </p>
          </div>
        ) : filteredDivergences.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 size={36} className="mx-auto text-emerald-400" />
            <p className="text-sm font-bold text-white">
              Nenhuma divergência encontrada!
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Todas as entradas filtradas de subcategorias coincidentes já possuem uma saída correspondente registrada para a mesma placa.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#0F1115] border-b border-slate-800 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Placa</th>
                    <th className="py-3 px-4">Cliente</th>
                    <th className="py-3 px-4">Subcategoria / Serviço</th>
                    <th className="py-3 px-4">Pgto / Status</th>
                    <th className="py-3 px-4 text-right">Valor Recebido</th>
                    <th className="py-3 px-4 text-center">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {paginatedItems.map(item => {
                    const clientInfo = getClientWithPhone(item.client, item.phone, clients);
                    return (
                      <tr key={item.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-slate-300">
                          <div className="flex items-center gap-1.5">
                            <Calendar size={12} className="text-slate-500" />
                            <span>{formatDateBR(item.date)}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-[#0F1115] border border-slate-700 text-white font-mono font-black tracking-wider text-xs">
                            {item.plate}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-200 uppercase">{clientInfo}</div>
                          {item.operator && (
                            <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                              Op: {item.operator}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 font-bold text-[10px] uppercase">
                            {item.categoryDisplay}
                          </span>
                          {item.description && (
                            <p className="text-[11px] text-slate-400 mt-1 line-clamp-1" title={item.description}>
                              {item.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-slate-300 uppercase">
                              {item.paymentMethod}
                            </span>
                            <span className={`inline-block w-fit px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              item.status === 'PAGO'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            }`}>
                              {item.status}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono font-extrabold text-emerald-400">
                          {formatCurrency(item.value)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-center">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[10px] font-bold uppercase">
                            <AlertTriangle size={11} />
                            Sem Saída
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3.5 bg-[#0F1115] border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-3">
                <span>
                  Página <strong className="text-white">{validCurrentPage}</strong> de <strong className="text-white">{totalPages}</strong> ({totalItems} itens)
                </span>
                <select
                  value={pageSize}
                  onChange={e => setPageSize(Number(e.target.value))}
                  className="px-2 py-1 bg-[#161B22] border border-slate-800 rounded-lg text-[11px] text-slate-200 font-mono cursor-pointer"
                >
                  <option value={25}>25 / pág</option>
                  <option value={50}>50 / pág</option>
                  <option value={100}>100 / pág</option>
                  <option value={200}>200 / pág</option>
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={validCurrentPage <= 1}
                  onClick={() => setCurrentPage(1)}
                  className="p-1.5 rounded-lg bg-[#161B22] border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Primeira página"
                >
                  <ChevronsLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={validCurrentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg bg-[#161B22] border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Página anterior"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={validCurrentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg bg-[#161B22] border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Próxima página"
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  type="button"
                  disabled={validCurrentPage >= totalPages}
                  onClick={() => setCurrentPage(totalPages)}
                  className="p-1.5 rounded-lg bg-[#161B22] border border-slate-800 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Última página"
                >
                  <ChevronsRight size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
