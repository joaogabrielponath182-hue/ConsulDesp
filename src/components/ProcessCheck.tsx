/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Service, Expense, Client, ProcessCheckConfig } from '../types';
import { saveProcessCheckConfig, subscribeProcessCheckConfig } from '../lib/db';
import { getPlateVariants, plateMatchesSearch } from '../utils/plateMatcher';
import { formatDateBR } from '../utils/dateFormatter';
import {
  Search,
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Plus,
  Calendar,
  EyeOff,
  Clock
} from 'lucide-react';

interface ProcessCheckProps {
  services: Service[];
  expenses: Expense[];
  clients: Client[];
  onNavigate: (tab: string) => void;
  dbUserId: string;
  isCloudConnected: boolean;
}

type TrackedCategory = 'TAXA DETRAN' | 'VISTORIA' | 'PLACA' | 'ASS DIGITAL';
type ViewTab = 'unpaid' | 'unreceived' | 'all' | 'dismissed';

interface EntryRecord {
  id: string;
  date: string;
  value: number;
  client: string;
  description: string;
  paymentMethod: string;
  status: string;
  operator: string;
  rawPlate: string;
}

interface ExpenseRecord {
  id: string;
  date: string;
  value: number;
  description: string;
  paymentMethod: string;
  operator: string;
  rawPlate: string;
}

interface PlateGroup {
  key: string; // `${category}::${plateKey}`
  category: TrackedCategory;
  plateKey: string;
  displayPlate: string;
  entries: EntryRecord[];
  exits: ExpenseRecord[];
  totalIn: number;
  totalOut: number;
  diff: number; // totalIn - totalOut
  countIn: number;
  countOut: number;
  latestDate: string;
  oldestUnresolvedDate: string;
  daysOpen: number;
  status: 'unpaid' | 'unreceived' | 'ok';
  reason: string;
}

interface StoredCheckConfig {
  cutoffDate: string;
  taxaTolerance: number;
  includePending: boolean;
  dismissedKeys: string[];
}

const STORAGE_KEY = 'consuldesp_process_check_v1';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});
const formatCurrency = (v: number) => currencyFormatter.format(v);

const normalizeText = (text?: string | null): string =>
  (text || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const detectTrackedCategory = (rawName?: string | null): TrackedCategory | null => {
  const norm = normalizeText(rawName);
  if (!norm) return null;
  if (norm.includes('TAXA') && norm.includes('DETRAN')) return 'TAXA DETRAN';
  if (norm.includes('SUPORTE') && norm.includes('PLACA')) return null;
  if (norm === 'VISTORIA' || norm === 'VISTORIAS' || norm.startsWith('VISTORIA')) return 'VISTORIA';
  if (norm === 'PLACA' || norm === 'PLACAS' || norm.startsWith('PLACA')) return 'PLACA';
  if (norm.includes('ASS') && norm.includes('DIGITAL')) return 'ASS DIGITAL';
  if (norm.includes('ASSINATURA') && norm.includes('DIGITAL')) return 'ASS DIGITAL';
  return null;
};

const getCanonicalPlateKey = (plate?: string | null): string => {
  const variants = getPlateVariants(plate);
  if (variants.length === 0) return '';
  return [...variants].sort()[0];
};

const PLATE_REGEX = /[A-Z]{3}[-\s]?[0-9][A-Z0-9][0-9]{2}/gi;

const extractPlatesFromText = (text?: string | null): string[] => {
  if (!text) return [];
  const matches = text.toUpperCase().match(PLATE_REGEX);
  if (!matches) return [];
  return Array.from(new Set(matches.map(m => m.replace(/[^A-Z0-9]/g, ''))));
};

const getMonthStartIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const getDaysAgoIso = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const calcDaysSince = (dateStr: string): number => {
  if (!dateStr || dateStr.length < 10) return 0;
  const [y, m, d] = dateStr.substring(0, 10).split('-').map(Number);
  if (!y || !m || !d) return 0;
  const then = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today.getTime() - then.getTime()) / 86400000));
};

const loadConfig = (): { config: StoredCheckConfig; hasStoredLocal: boolean } => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        hasStoredLocal: true,
        config: {
          cutoffDate: typeof parsed.cutoffDate === 'string' ? parsed.cutoffDate : getMonthStartIso(),
          taxaTolerance: typeof parsed.taxaTolerance === 'number' ? parsed.taxaTolerance : 10,
          includePending: Boolean(parsed.includePending),
          dismissedKeys: Array.isArray(parsed.dismissedKeys) ? parsed.dismissedKeys : []
        }
      };
    }
  } catch {
    // ignore
  }
  return {
    hasStoredLocal: false,
    config: {
      cutoffDate: getMonthStartIso(),
      taxaTolerance: 10,
      includePending: false,
      dismissedKeys: []
    }
  };
};

const persistLocalConfig = (cfg: StoredCheckConfig) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
};

const UI_STORAGE_KEY = 'consuldesp_process_check_ui_v1';
const VALID_VIEW_TABS: ViewTab[] = ['unpaid', 'unreceived', 'all', 'dismissed'];
const VALID_CATEGORIES: Array<'ALL' | TrackedCategory> = ['ALL', 'TAXA DETRAN', 'VISTORIA', 'PLACA', 'ASS DIGITAL'];

interface StoredUiState {
  activeTab: ViewTab;
  selectedCategory: 'ALL' | TrackedCategory;
  search: string;
  expandedKeys: Record<string, boolean>;
}

const loadUiState = (): StoredUiState => {
  try {
    const raw = localStorage.getItem(UI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        activeTab: VALID_VIEW_TABS.includes(parsed.activeTab) ? parsed.activeTab : 'unpaid',
        selectedCategory: VALID_CATEGORIES.includes(parsed.selectedCategory) ? parsed.selectedCategory : 'ALL',
        search: typeof parsed.search === 'string' ? parsed.search : '',
        expandedKeys: parsed.expandedKeys && typeof parsed.expandedKeys === 'object' && !Array.isArray(parsed.expandedKeys)
          ? parsed.expandedKeys
          : {}
      };
    }
  } catch {
    // ignore
  }
  return {
    activeTab: 'unpaid',
    selectedCategory: 'ALL',
    search: '',
    expandedKeys: {}
  };
};

export default function ProcessCheck({
  services,
  expenses,
  clients,
  onNavigate,
  dbUserId,
  isCloudConnected
}: ProcessCheckProps) {
  const initialLoad = useMemo(() => loadConfig(), []);
  const initial = initialLoad.config;
  const hasStoredLocalRef = useRef<boolean>(initialLoad.hasStoredLocal);
  const initialUi = useMemo(() => loadUiState(), []);

  const [cutoffDate, setCutoffDate] = useState<string>(initial.cutoffDate);
  const [taxaTolerance, setTaxaTolerance] = useState<number>(initial.taxaTolerance);
  const [includePending, setIncludePending] = useState<boolean>(initial.includePending);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>(initial.dismissedKeys);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ViewTab>(initialUi.activeTab);
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | TrackedCategory>(initialUi.selectedCategory);
  const [search, setSearch] = useState(initialUi.search);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>(initialUi.expandedKeys);

  useEffect(() => {
    try {
      const uiState: StoredUiState = { activeTab, selectedCategory, search, expandedKeys };
      localStorage.setItem(UI_STORAGE_KEY, JSON.stringify(uiState));
    } catch {
      // ignore
    }
  }, [activeTab, selectedCategory, search, expandedKeys]);

  const configRef = useRef<StoredCheckConfig>(initial);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasPendingLocalSaveRef = useRef<boolean>(false);

  const applyConfigState = useCallback((cfg: StoredCheckConfig) => {
    configRef.current = cfg;
    setCutoffDate(cfg.cutoffDate);
    setTaxaTolerance(cfg.taxaTolerance);
    setIncludePending(cfg.includePending);
    setDismissedKeys(cfg.dismissedKeys);
    persistLocalConfig(cfg);
  }, []);

  const flushCloudSave = useCallback((cfg: StoredCheckConfig) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!isCloudConnected) {
      hasPendingLocalSaveRef.current = false;
      return;
    }
    hasPendingLocalSaveRef.current = true;
    saveProcessCheckConfig(dbUserId, cfg)
      .then(() => {
        hasPendingLocalSaveRef.current = false;
        setSyncError(null);
      })
      .catch(() => {
        hasPendingLocalSaveRef.current = false;
        setSyncError('Não foi possível sincronizar a conferência com a nuvem agora. Seus dados continuam salvos localmente.');
      });
  }, [dbUserId, isCloudConnected]);

  const scheduleCloudSave = useCallback((cfg: StoredCheckConfig) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    if (!isCloudConnected) return;
    hasPendingLocalSaveRef.current = true;
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      flushCloudSave(cfg);
    }, 1000);
  }, [flushCloudSave, isCloudConnected]);

  const updateConfig = useCallback((next: StoredCheckConfig, immediate: boolean) => {
    configRef.current = next;
    setCutoffDate(next.cutoffDate);
    setTaxaTolerance(next.taxaTolerance);
    setIncludePending(next.includePending);
    setDismissedKeys(next.dismissedKeys);
    persistLocalConfig(next);
    if (immediate) {
      flushCloudSave(next);
    } else {
      scheduleCloudSave(next);
    }
  }, [flushCloudSave, scheduleCloudSave]);

  // Flush any pending debounced save when leaving the tab
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        if (isCloudConnected) {
          saveProcessCheckConfig(dbUserId, configRef.current).catch(() => {
            // logged inside db.ts
          });
        }
      }
    };
  }, [dbUserId, isCloudConnected]);

  // Realtime sync + zero-data-loss one-time migration from localStorage to Firestore
  useEffect(() => {
    if (!isCloudConnected) return;

    const migratedKey = `consuldesp_process_check_migrated_v1_${dbUserId}`;

    const unsubscribe = subscribeProcessCheckConfig(
      dbUserId,
      (cloudConfig: ProcessCheckConfig | null, hasPendingWrites: boolean) => {
        if (hasPendingWrites) return;
        setSyncError(null);

        const hasMigrated = localStorage.getItem(migratedKey) === '1';
        const localCfg = configRef.current;

        // First time syncing when cloud document does not exist yet: upload local data as-is
        if (!cloudConfig) {
          if (hasStoredLocalRef.current) {
            flushCloudSave(localCfg);
          }
          try {
            localStorage.setItem(migratedKey, '1');
          } catch {
            // ignore
          }
          return;
        }

        const normalizedCloud: StoredCheckConfig = {
          cutoffDate: cloudConfig.cutoffDate,
          taxaTolerance: cloudConfig.taxaTolerance,
          includePending: cloudConfig.includePending,
          dismissedKeys: cloudConfig.dismissedKeys
        };

        // First time this browser connects to an existing cloud doc: safely UNION dismissedKeys
        if (!hasMigrated) {
          const mergedDismissed = Array.from(
            new Set([...normalizedCloud.dismissedKeys, ...localCfg.dismissedKeys])
          );
          const hasLocalOnlyDismissed = mergedDismissed.length !== normalizedCloud.dismissedKeys.length;
          const keepLocalFilters =
            hasStoredLocalRef.current &&
            localCfg.dismissedKeys.length > 0 &&
            normalizedCloud.dismissedKeys.length === 0;

          const merged: StoredCheckConfig = {
            cutoffDate: keepLocalFilters ? localCfg.cutoffDate : normalizedCloud.cutoffDate,
            taxaTolerance: keepLocalFilters ? localCfg.taxaTolerance : normalizedCloud.taxaTolerance,
            includePending: keepLocalFilters ? localCfg.includePending : normalizedCloud.includePending,
            dismissedKeys: mergedDismissed
          };

          applyConfigState(merged);
          try {
            localStorage.setItem(migratedKey, '1');
          } catch {
            // ignore
          }

          if (hasLocalOnlyDismissed || keepLocalFilters) {
            flushCloudSave(merged);
          }
          return;
        }

        // Ongoing sync: don't overwrite a local edit that is still being saved
        if (hasPendingLocalSaveRef.current) return;

        applyConfigState(normalizedCloud);
      },
      () => {
        setSyncError('Erro ao carregar dados de conferência da nuvem. Exibindo cópia local.');
      }
    );

    return () => unsubscribe();
  }, [dbUserId, isCloudConnected, applyConfigState, flushCloudSave]);

  const dismissedSet = useMemo(() => new Set(dismissedKeys), [dismissedKeys]);

  // Client phone lookup map (optional visual aid)
  const clientNameSet = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach(c => {
      if (c.name && c.phone) {
        map.set(c.name.trim().toUpperCase(), c.phone);
      }
    });
    return map;
  }, [clients]);

  // Build grouped analysis strictly for TAXA DETRAN, VISTORIA, PLACA, ASS DIGITAL
  const allGroups = useMemo(() => {
    const map = new Map<string, {
      category: TrackedCategory;
      plateKey: string;
      displayPlate: string;
      entries: EntryRecord[];
      exits: ExpenseRecord[];
    }>();

    const ensureGroup = (category: TrackedCategory, rawPlate: string) => {
      const plateKey = getCanonicalPlateKey(rawPlate);
      if (!plateKey) return null;
      const key = `${category}::${plateKey}`;
      let group = map.get(key);
      if (!group) {
        group = {
          category,
          plateKey,
          displayPlate: rawPlate.toUpperCase().replace(/[^A-Z0-9-]/g, '') || plateKey,
          entries: [],
          exits: []
        };
        map.set(key, group);
      }
      return group;
    };

    // 1. Collect RECEITA entries
    services.forEach(srv => {
      if (!srv.items || srv.items.length === 0) return;
      if (!includePending && srv.status !== 'PAGO') return;
      const srvDate = (srv.date || '').substring(0, 10);
      if (cutoffDate && srvDate < cutoffDate) return;

      const rawPlates = extractPlatesFromText(srv.plate);
      const primaryPlate = rawPlates[0] || (srv.plate || '').trim().toUpperCase();
      if (!primaryPlate) return;

      srv.items.forEach(item => {
        const cat = detectTrackedCategory(item.name);
        if (!cat) return;
        const group = ensureGroup(cat, primaryPlate);
        if (!group) return;
        group.entries.push({
          id: `${srv.id}_${item.id}`,
          date: srvDate,
          value: Number(item.value) || 0,
          client: srv.client || 'Não informado',
          description: srv.description || item.name || '',
          paymentMethod: srv.paymentMethod || 'PIX',
          status: srv.status || 'PAGO',
          operator: srv.operator || 'admin',
          rawPlate: srv.plate || primaryPlate
        });
      });
    });

    // 2. Collect GASTO exits
    expenses.forEach(exp => {
      const expDate = (exp.date || '').substring(0, 10);
      if (cutoffDate && expDate < cutoffDate) return;
      const catFromMain = detectTrackedCategory(exp.category);

      if (exp.items && exp.items.length > 0) {
        const fallbackPlates = extractPlatesFromText(exp.plate);
        const fallbackDescPlates = fallbackPlates.length === 0 ? extractPlatesFromText(exp.description) : [];
        const fallbackPlate = fallbackPlates[0] || fallbackDescPlates[0] || (exp.plate || '').trim().toUpperCase();

        exp.items.forEach(item => {
          const itemNorm = normalizeText(item.name);
          if (itemNorm.includes('SUPORTE') && itemNorm.includes('PLACA')) return;
          const cat = detectTrackedCategory(item.name) || catFromMain;
          if (!cat) return;
          const itemPlates = extractPlatesFromText(item.plate);
          const plate = itemPlates[0] || (item.plate || '').trim().toUpperCase() || fallbackPlate;
          if (!plate) return;
          const group = ensureGroup(cat, plate);
          if (!group) return;
          group.exits.push({
            id: `${exp.id}_${item.id}`,
            date: expDate,
            value: Number(item.value) || 0,
            description: exp.description || item.name || exp.category || '',
            paymentMethod: exp.paymentMethod || 'PIX',
            operator: exp.operator || 'admin',
            rawPlate: plate
          });
        });
      } else {
        if (!catFromMain) return;
        let plates = extractPlatesFromText(exp.plate);
        if (plates.length === 0) {
          plates = extractPlatesFromText(exp.description);
        }
        if (plates.length === 0 && (exp.plate || '').trim()) {
          plates = [(exp.plate || '').trim().toUpperCase()];
        }
        if (plates.length === 0) return;

        // If a single expense mentions multiple plates, split evenly for visibility
        const perPlateVal = plates.length > 1 ? (Number(exp.value) || 0) / plates.length : (Number(exp.value) || 0);
        plates.forEach((plate, idx) => {
          const group = ensureGroup(catFromMain, plate);
          if (!group) return;
          group.exits.push({
            id: `${exp.id}_${idx}`,
            date: expDate,
            value: perPlateVal,
            description:
              plates.length > 1
                ? `${exp.description || exp.category} (dividido entre ${plates.length} placas)`
                : exp.description || exp.category || '',
            paymentMethod: exp.paymentMethod || 'PIX',
            operator: exp.operator || 'admin',
            rawPlate: plate
          });
        });
      }
    });

    // 3. Classify each plate group
    const results: PlateGroup[] = [];
    map.forEach((g, key) => {
      const entries = [...g.entries].sort((a, b) => b.date.localeCompare(a.date));
      const exits = [...g.exits].sort((a, b) => b.date.localeCompare(a.date));
      const totalIn = entries.reduce((sum, e) => sum + e.value, 0);
      const totalOut = exits.reduce((sum, x) => sum + x.value, 0);
      const diff = totalIn - totalOut;
      const countIn = entries.length;
      const countOut = exits.length;

      let status: 'unpaid' | 'unreceived' | 'ok' = 'ok';
      let reason = '';

      if (g.category === 'TAXA DETRAN') {
        if (diff > taxaTolerance) {
          status = 'unpaid';
          reason = countOut === 0
            ? 'Taxa recebida sem saída lançada'
            : `Entrou ${formatCurrency(diff)} a mais que a saída`;
        } else if (diff < -taxaTolerance) {
          status = 'unreceived';
          reason = countIn === 0
            ? 'Taxa paga sem entrada recebida'
            : `Pagou ${formatCurrency(Math.abs(diff))} a mais que a entrada`;
        }
      } else {
        // PLACA, VISTORIA and ASS DIGITAL: count-based because Entrada is typically higher than Saída (profit margin)
        if (countIn > countOut) {
          status = 'unpaid';
          const missing = countIn - countOut;
          reason = g.category === 'PLACA'
            ? `${missing} ${missing === 1 ? 'placa recebida sem pedido' : 'placas recebidas sem pedido'}`
            : g.category === 'ASS DIGITAL'
            ? `${missing} ${missing === 1 ? 'ass. digital recebida sem saída' : 'ass. digitais recebidas sem saída'}`
            : `${missing} ${missing === 1 ? 'vistoria recebida sem saída' : 'vistorias recebidas sem saída'}`;
        } else if (countOut > countIn) {
          status = 'unreceived';
          const extra = countOut - countIn;
          reason = g.category === 'PLACA'
            ? `${extra} ${extra === 1 ? 'placa pedida sem entrada' : 'placas pedidas sem entrada'}`
            : g.category === 'ASS DIGITAL'
            ? `${extra} ${extra === 1 ? 'ass. digital paga sem entrada' : 'ass. digitais pagas sem entrada'}`
            : `${extra} ${extra === 1 ? 'vistoria paga sem entrada' : 'vistorias pagas sem entrada'}`;
        }
      }

      const allDates = [...entries.map(e => e.date), ...exits.map(x => x.date)].filter(Boolean).sort();
      const latestDate = allDates[allDates.length - 1] || '';
      const relevantDates = status === 'unpaid'
        ? entries.map(e => e.date).filter(Boolean).sort()
        : status === 'unreceived'
        ? exits.map(x => x.date).filter(Boolean).sort()
        : allDates;
      const oldestUnresolvedDate = relevantDates[0] || latestDate;

      results.push({
        key,
        category: g.category,
        plateKey: g.plateKey,
        displayPlate: g.displayPlate,
        entries,
        exits,
        totalIn,
        totalOut,
        diff,
        countIn,
        countOut,
        latestDate,
        oldestUnresolvedDate,
        daysOpen: calcDaysSince(oldestUnresolvedDate),
        status,
        reason
      });
    });

    // Sort unresolved oldest/most urgent first
    return results.sort((a, b) => {
      if (a.latestDate !== b.latestDate) return b.latestDate.localeCompare(a.latestDate);
      return Math.abs(b.diff) - Math.abs(a.diff);
    });
  }, [services, expenses, cutoffDate, taxaTolerance, includePending]);

  // Split into categories for counters (respecting the selected category filter above)
  const stats = useMemo(() => {
    let unpaidCount = 0;
    let unpaidValue = 0;
    let unreceivedCount = 0;
    let unreceivedValue = 0;
    let dismissedCount = 0;

    allGroups.forEach(g => {
      if (selectedCategory !== 'ALL' && g.category !== selectedCategory) return;

      if (dismissedSet.has(g.key)) {
        dismissedCount++;
        return;
      }
      if (g.status === 'unpaid') {
        unpaidCount++;
        unpaidValue += g.category === 'TAXA DETRAN' ? Math.max(0, g.diff) : g.totalIn;
      } else if (g.status === 'unreceived') {
        unreceivedCount++;
        unreceivedValue += g.category === 'TAXA DETRAN' ? Math.max(0, -g.diff) : g.totalOut;
      }
    });

    return { unpaidCount, unpaidValue, unreceivedCount, unreceivedValue, dismissedCount };
  }, [allGroups, dismissedSet, selectedCategory]);

  // Filtered list based on tab, category, and search
  const visibleGroups = useMemo(() => {
    const q = search.trim().toUpperCase();
    return allGroups.filter(g => {
      const isDismissed = dismissedSet.has(g.key);

      if (activeTab === 'dismissed') {
        if (!isDismissed) return false;
      } else {
        if (isDismissed) return false;
        if (g.status === 'ok') return false;
        if (activeTab === 'unpaid' && g.status !== 'unpaid') return false;
        if (activeTab === 'unreceived' && g.status !== 'unreceived') return false;
      }

      if (selectedCategory !== 'ALL' && g.category !== selectedCategory) return false;

      if (q) {
        const matchPlate = plateMatchesSearch(g.displayPlate, q) || g.plateKey.includes(q.replace(/[^A-Z0-9]/g, ''));
        const matchEntry = g.entries.some(
          e => e.client.toUpperCase().includes(q) || e.description.toUpperCase().includes(q)
        );
        const matchExit = g.exits.some(x => x.description.toUpperCase().includes(q));
        if (!matchPlate && !matchEntry && !matchExit) return false;
      }

      return true;
    });
  }, [allGroups, dismissedSet, activeTab, selectedCategory, search]);

  const toggleDismiss = (key: string) => {
    const prev = configRef.current.dismissedKeys;
    const nextDismissed = prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key];
    updateConfig({ ...configRef.current, dismissedKeys: nextDismissed }, true);
  };

  const toggleExpand = (key: string) => {
    setExpandedKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const clearAllDismissed = () => {
    updateConfig({ ...configRef.current, dismissedKeys: [] }, true);
  };

  const categoryBadgeStyle = (cat: TrackedCategory) => {
    if (cat === 'TAXA DETRAN') return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
    if (cat === 'VISTORIA') return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    if (cat === 'ASS DIGITAL') return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {syncError && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-between gap-3">
          <span>{syncError}</span>
          <button
            type="button"
            onClick={() => setSyncError(null)}
            className="text-[10px] uppercase font-bold underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Quick Actions */}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => onNavigate('services')}
          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus size={14} />
          Nova Entrada
        </button>
        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus size={14} />
          Nova Saída
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('unpaid')}
          className={`text-left p-5 rounded-2xl bg-[#161B22] border transition-colors cursor-pointer relative overflow-hidden ${
            activeTab === 'unpaid' ? 'border-amber-500/70' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-amber-500" />
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Recebi e não paguei / pedi
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="text-2xl font-black text-white font-mono">{stats.unpaidCount}</span>
                <span className="text-xs text-amber-400 font-mono font-bold">
                  ({formatCurrency(stats.unpaidValue)})
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-1">
                Placas aguardando saída ou pedido
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400">
              <ArrowDownCircle size={20} />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('unreceived')}
          className={`text-left p-5 rounded-2xl bg-[#161B22] border transition-colors cursor-pointer relative overflow-hidden ${
            activeTab === 'unreceived' ? 'border-rose-500/70' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-rose-500" />
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Paguei e não recebi
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="text-2xl font-black text-white font-mono">{stats.unreceivedCount}</span>
                <span className="text-xs text-rose-400 font-mono font-bold">
                  ({formatCurrency(stats.unreceivedValue)})
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-1">
                Saídas sem entrada correspondente
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400">
              <ArrowUpCircle size={20} />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('dismissed')}
          className={`text-left p-5 rounded-2xl bg-[#161B22] border transition-colors cursor-pointer relative overflow-hidden ${
            activeTab === 'dismissed' ? 'border-emerald-500/70' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-500" />
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Conferidos / Ignorados
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="text-2xl font-black text-white font-mono">{stats.dismissedCount}</span>
                <span className="text-xs text-emerald-400 font-semibold">salvos</span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-1">
                Ocultados manualmente (pode restaurar)
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 size={20} />
            </div>
          </div>
        </button>
      </div>

      {/* Filters Panel */}
      <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* Search */}
          <div className="lg:col-span-4 space-y-1.5">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Buscar por Placa, Cliente ou Descrição
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Ex: ABC1234 ou nome do cliente"
                className="w-full pl-9 pr-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Cutoff Date */}
          <div className="lg:col-span-4 space-y-1.5">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Calendar size={12} className="text-emerald-400" />
              Verificar a partir de
            </label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={cutoffDate}
                onChange={e => updateConfig({ ...configRef.current, cutoffDate: e.target.value }, false)}
                className="flex-1 px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
              {cutoffDate && (
                <button
                  type="button"
                  onClick={() => updateConfig({ ...configRef.current, cutoffDate: '' }, true)}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 cursor-pointer"
                  title="Ver todo o histórico"
                >
                  Tudo
                </button>
              )}
            </div>
          </div>

          {/* Tolerance & Pending Toggle */}
          <div className="lg:col-span-4 flex flex-wrap items-center gap-3 justify-between">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Tolerância Taxa (R$)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={taxaTolerance}
                onChange={e => updateConfig({ ...configRef.current, taxaTolerance: Math.max(0, Number(e.target.value) || 0) }, false)}
                className="w-24 px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={includePending}
                onChange={e => updateConfig({ ...configRef.current, includePending: e.target.checked }, true)}
                className="accent-emerald-500 cursor-pointer"
              />
              Incluir entradas pendentes
            </label>
          </div>
        </div>

        {/* Quick date & category filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'ALL', label: 'Todas (4)' },
              { id: 'TAXA DETRAN', label: 'Taxa Detran' },
              { id: 'VISTORIA', label: 'Vistoria' },
              { id: 'PLACA', label: 'Placa' },
              { id: 'ASS DIGITAL', label: 'Ass. Digital' }
            ] as const).map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0F1115] text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-slate-500 font-bold uppercase mr-1">Atalhos:</span>
            {[
              { label: 'Este mês', date: getMonthStartIso() },
              { label: '30 dias', date: getDaysAgoIso(30) },
              { label: '90 dias', date: getDaysAgoIso(90) },
              { label: 'Tudo', date: '' }
            ].map(preset => (
              <button
                key={preset.label}
                type="button"
                onClick={() => updateConfig({ ...configRef.current, cutoffDate: preset.date }, true)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer border transition-colors ${
                  cutoffDate === preset.date
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-[#0F1115] text-slate-400 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap bg-[#161B22] p-1 rounded-xl border border-slate-800 gap-1">
          {[
            { id: 'unpaid' as const, label: `Recebi e falta pagar (${stats.unpaidCount})` },
            { id: 'unreceived' as const, label: `Paguei e falta receber (${stats.unreceivedCount})` },
            { id: 'all' as const, label: `Todos os alertas (${stats.unpaidCount + stats.unreceivedCount})` },
            { id: 'dismissed' as const, label: `Conferidos (${stats.dismissedCount})` }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'dismissed' && dismissedKeys.length > 0 && (
          <button
            type="button"
            onClick={clearAllDismissed}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw size={13} />
            Restaurar todos
          </button>
        )}
      </div>

      {/* Results List */}
      {visibleGroups.length === 0 ? (
        <div className="bg-[#161B22] border border-dashed border-slate-800 rounded-2xl p-12 text-center space-y-2">
          <CheckCircle2 size={32} className="text-emerald-400 mx-auto" />
          <h3 className="text-sm font-bold text-white">
            {activeTab === 'dismissed'
              ? 'Nenhum item marcado como conferido ainda.'
              : 'Nenhuma pendência encontrada nesse filtro!'}
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {cutoffDate
              ? `Mostrando lançamentos a partir de ${formatDateBR(cutoffDate, '/')}. Você pode ajustar a data de corte acima se quiser olhar períodos anteriores.`
              : 'Tudo certo por aqui com Taxa Detran, Vistoria, Placa e Ass. Digital.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleGroups.map(group => {
            const isExpanded = Boolean(expandedKeys[group.key]);
            const isDismissed = dismissedSet.has(group.key);
            const firstClient = group.entries[0]?.client || '';
            const phone = firstClient ? clientNameSet.get(firstClient.trim().toUpperCase()) : undefined;

            return (
              <div
                key={group.key}
                className="bg-[#161B22] border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden transition-colors"
              >
                {/* Main Row */}
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleExpand(group.key)}
                      className="mt-0.5 p-1.5 rounded-lg bg-[#0F1115] border border-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
                      title={isExpanded ? 'Recolher detalhes' : 'Ver entradas e saídas lado a lado'}
                    >
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>

                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black font-mono text-white tracking-wider">
                          {group.displayPlate}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase ${categoryBadgeStyle(group.category)}`}
                        >
                          {group.category}
                        </span>
                        {group.status === 'unpaid' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                            <AlertTriangle size={11} />
                            {group.reason}
                          </span>
                        )}
                        {group.status === 'unreceived' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                            <AlertTriangle size={11} />
                            {group.reason}
                          </span>
                        )}
                        {!isDismissed && group.status !== 'ok' && (
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                              group.daysOpen >= 7
                                ? 'bg-rose-950/60 text-rose-300'
                                : group.daysOpen >= 3
                                ? 'bg-amber-950/60 text-amber-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            <Clock size={10} />
                            {group.daysOpen === 0 ? 'hoje' : `há ${group.daysOpen}d`}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                        {firstClient && (
                          <span>
                            Cliente: <strong className="text-slate-200">{firstClient}</strong>
                            {phone ? <span className="text-slate-500 font-mono ml-1">({phone})</span> : null}
                          </span>
                        )}
                        {group.latestDate && (
                          <span className="font-mono text-[11px] text-slate-500">
                            Última mov.: {formatDateBR(group.latestDate, '/')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Summary Totals + Actions */}
                  <div className="flex flex-wrap items-center gap-3 lg:gap-4 justify-between lg:justify-end">
                    <div className="grid grid-cols-3 gap-3 text-right font-mono text-xs bg-[#0F1115] px-3.5 py-2 rounded-xl border border-slate-800">
                      <div>
                        <span className="text-[9px] text-slate-500 uppercase block font-sans font-bold">
                          Entrada ({group.countIn})
                        </span>
                        <span className="text-emerald-400 font-bold">{formatCurrency(group.totalIn)}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-500 uppercase block font-sans font-bold">
                          Saída ({group.countOut})
                        </span>
                        <span className="text-rose-400 font-bold">{formatCurrency(group.totalOut)}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-500 uppercase block font-sans font-bold">
                          Dif.
                        </span>
                        <span className={`font-black ${group.diff >= 0 ? 'text-white' : 'text-rose-400'}`}>
                          {group.diff >= 0 ? '+' : ''}{formatCurrency(group.diff)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExpand(group.key)}
                        className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        {isExpanded ? 'Fechar' : 'Detalhes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleDismiss(group.key)}
                        className={`px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors border ${
                          isDismissed
                            ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border-emerald-500/30'
                            : 'bg-[#0F1115] hover:bg-emerald-600/20 text-slate-300 hover:text-emerald-300 border-slate-700 hover:border-emerald-500/40'
                        }`}
                        title={isDismissed ? 'Voltar para a lista de pendências' : 'Marcar como conferido e ocultar da lista'}
                      >
                        {isDismissed ? <RotateCcw size={13} /> : <EyeOff size={13} />}
                        {isDismissed ? 'Restaurar' : 'Conferido'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded Side-by-Side Details */}
                {isExpanded && (
                  <div className="border-t border-slate-800 bg-[#0F1115]/50 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Entradas */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                          Entradas Recebidas ({group.entries.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('services')}
                          className="text-[10px] font-bold text-emerald-300 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus size={11} /> Lançar Entrada
                        </button>
                      </div>
                      {group.entries.length === 0 ? (
                        <p className="text-xs text-slate-500 italic p-3 bg-[#161B22] rounded-xl border border-dashed border-slate-800">
                          Nenhuma entrada registrada para esta placa nessa categoria.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {group.entries.map(e => (
                            <div
                              key={e.id}
                              className="p-3 bg-[#161B22] border border-slate-800 rounded-xl text-xs flex justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-bold text-white truncate">{e.client}</div>
                                <div className="text-[11px] text-slate-400 truncate">{e.description}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {formatDateBR(e.date, '/')} • {e.paymentMethod} • {e.status} • Op. {e.operator}
                                </div>
                              </div>
                              <span className="font-mono font-bold text-emerald-400 shrink-0">
                                {formatCurrency(e.value)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Saídas */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                          Saídas / Pedidos ({group.exits.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('expenses')}
                          className="text-[10px] font-bold text-rose-300 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus size={11} /> Lançar Saída
                        </button>
                      </div>
                      {group.exits.length === 0 ? (
                        <p className="text-xs text-slate-500 italic p-3 bg-[#161B22] rounded-xl border border-dashed border-slate-800">
                          Nenhuma saída registrada para esta placa nessa categoria.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {group.exits.map(x => (
                            <div
                              key={x.id}
                              className="p-3 bg-[#161B22] border border-slate-800 rounded-xl text-xs flex justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-bold text-white truncate">{x.description}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {formatDateBR(x.date, '/')} • {x.paymentMethod} • Op. {x.operator}
                                </div>
                              </div>
                              <span className="font-mono font-bold text-rose-400 shrink-0">
                                {formatCurrency(x.value)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
