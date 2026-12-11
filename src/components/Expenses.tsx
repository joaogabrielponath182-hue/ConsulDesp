/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Expense, ExpenseCategory, SubCategory, ExpenseItem, PaymentMethod } from '../types';
import { 
  Trash2, 
  Plus, 
  DollarSign, 
  Calendar, 
  Search, 
  Filter, 
  Clipboard, 
  AlertCircle, 
  Coins, 
  Pencil, 
  ChevronDown, 
  ChevronUp, 
  Tag,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { plateMatchesSearch } from '../utils/plateMatcher';
import { expenseMatchesReportSearch, textMatchesExact } from '../utils/reportSearch';
import { formatDateBR } from '../utils/dateFormatter';

interface ExpensesProps {
  expenses: Expense[];
  subCategories: SubCategory[];
  onAddSubCategory: (name: string, defaultValue: number, type: 'RECEITA' | 'GASTO') => void;
  onAddExpense: (description: string, category: ExpenseCategory, value: number, date: string, plate?: string, paymentMethod?: 'DINHEIRO' | 'PIX', items?: any[], id?: string) => void;
  onRemoveExpense: (id: string) => void;
  onEditExpense?: (updated: Expense) => void;
  viewMode?: 'form' | 'list';
  onRedirectToForm?: () => void;
}

interface MultiSelectOption {
  id: string;
  name: string;
  categoryGroup?: 'SERVIÇOS' | 'PESSOAIS' | 'OUTROS';
}

interface MultiSelectProps {
  label: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (values: string[]) => void;
  allLabel: string;
}

function MultiSelect({ label, options, selected, onChange, allLabel }: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggle = (value: string) => {
    if (value === 'all') {
      onChange(['all']);
    } else if (value === 'none') {
      onChange(['none']);
    } else if (value === 'SERVIÇOS' || value === 'PESSOAIS' || value === 'OUTROS') {
      const groupIds = options
        .filter(o => (o.categoryGroup || 'SERVIÇOS') === value)
        .map(o => o.id);
      onChange(groupIds.length > 0 ? groupIds : ['none']);
    } else {
      let currentSelected: string[] = [];
      if (selected.includes('all')) {
        currentSelected = options.map(o => o.id);
      } else if (selected.includes('none')) {
        currentSelected = [];
      } else {
        currentSelected = [...selected];
      }

      if (currentSelected.includes(value)) {
        currentSelected = currentSelected.filter(v => v !== value);
      } else {
        currentSelected.push(value);
      }

      if (currentSelected.length === 0) {
        onChange(['none']);
      } else if (currentSelected.length === options.length) {
        onChange(['all']);
      } else {
        onChange(currentSelected);
      }
    }
  };

  const isGroupSelected = (group: 'SERVIÇOS' | 'PESSOAIS' | 'OUTROS') => {
    if (selected.includes('all') || selected.includes('none')) return false;
    const groupOptions = options.filter(o => (o.categoryGroup || 'SERVIÇOS') === group);
    if (groupOptions.length === 0) return false;
    const groupIds = groupOptions.map(o => o.id);
    const selectedNonGroup = selected.filter(id => !groupIds.includes(id));
    const allGroupSelected = groupIds.every(id => selected.includes(id));
    return allGroupSelected && selectedNonGroup.length === 0;
  };

  const getDisplayText = () => {
    if (selected.includes('all')) return allLabel;
    if (selected.includes('none')) return 'NENHUM';
    if (isGroupSelected('SERVIÇOS')) return 'SERVIÇOS';
    if (isGroupSelected('PESSOAIS')) return 'PESSOAIS';
    if (isGroupSelected('OUTROS')) return 'OUTROS';

    const selectedLabels = selected.map(val => {
      const opt = options.find(o => o.id === val);
      return opt ? opt.name : val;
    });

    if (selectedLabels.length === 0) return 'NENHUM';
    if (selectedLabels.length <= 2) return selectedLabels.join(', ');
    return `${selectedLabels.length} SELECIONADOS`;
  };

  return (
    <div ref={dropdownRef} className="relative w-full">
      <label className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1.5">{label}</label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-3 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-xs text-left focus:outline-none focus:border-rose-500 text-slate-200 font-bold uppercase cursor-pointer select-none truncate h-[38px]"
      >
        <span className="truncate mr-2">{getDisplayText()}</span>
        <svg 
          xmlns="http://www.w3.org/2000/svg" 
          width="12" 
          height="12" 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="2" 
          strokeLinecap="round" 
          strokeLinejoin="round" 
          className={`text-slate-400 size-3 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        >
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-1.5 w-full min-w-[220px] bg-[#11141B] border border-slate-800 rounded-xl shadow-2xl z-50 max-h-72 overflow-y-auto p-2 space-y-1 scrollbar-thin">
          <div className="text-[9px] font-black text-slate-500 uppercase tracking-wider px-2 pt-1 pb-0.5">
            Filtros Rápidos
          </div>

          <div className="grid grid-cols-2 gap-1">
            {/* TODAS */}
            <div
              onClick={() => handleToggle('all')}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer select-none transition-colors ${
                selected.includes('all') 
                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30' 
                  : 'text-slate-300 hover:bg-slate-800 border border-transparent'
              }`}
            >
              <div className={`size-3 rounded border flex items-center justify-center transition-all ${
                selected.includes('all')
                  ? 'border-rose-500 bg-rose-600'
                  : 'border-slate-700 bg-[#0F1115]'
              }`}>
                {selected.includes('all') && (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-2 text-white">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </div>
              <span>{allLabel}</span>
            </div>

            {/* NENHUM */}
            <div
              onClick={() => handleToggle('none')}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer select-none transition-colors ${
                selected.includes('none') 
                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30' 
                  : 'text-slate-300 hover:bg-slate-800 border border-transparent'
              }`}
            >
              <div className={`size-3 rounded border flex items-center justify-center transition-all ${
                selected.includes('none')
                  ? 'border-rose-500 bg-rose-600'
                  : 'border-slate-700 bg-[#0F1115]'
              }`}>
                {selected.includes('none') && (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-2 text-white">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </div>
              <span>NENHUM</span>
            </div>
          </div>

          <div className="text-[9px] font-black text-slate-500 uppercase tracking-wider px-2 pt-1.5 pb-0.5">
            Por Categoria
          </div>

          <div className="space-y-0.5">
            {/* SERVIÇOS */}
            <div
              onClick={() => handleToggle('SERVIÇOS')}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer select-none transition-colors ${
                isGroupSelected('SERVIÇOS')
                  ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                  : 'text-slate-300 hover:bg-slate-800 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className={`size-3 rounded border flex items-center justify-center transition-all ${
                  isGroupSelected('SERVIÇOS')
                    ? 'border-blue-500 bg-blue-600'
                    : 'border-slate-700 bg-[#0F1115]'
                }`}>
                  {isGroupSelected('SERVIÇOS') && (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-2 text-white">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </div>
                <span>SERVIÇOS</span>
              </div>
              <span className="text-[9px] text-blue-400 bg-blue-950/40 px-1.5 py-0.5 rounded font-mono">
                {options.filter(o => (o.categoryGroup || 'SERVIÇOS') === 'SERVIÇOS').length}
              </span>
            </div>

            {/* PESSOAIS */}
            <div
              onClick={() => handleToggle('PESSOAIS')}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer select-none transition-colors ${
                isGroupSelected('PESSOAIS')
                  ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                  : 'text-slate-300 hover:bg-slate-800 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className={`size-3 rounded border flex items-center justify-center transition-all ${
                  isGroupSelected('PESSOAIS')
                    ? 'border-purple-500 bg-purple-600'
                    : 'border-slate-700 bg-[#0F1115]'
                }`}>
                  {isGroupSelected('PESSOAIS') && (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-2 text-white">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </div>
                <span>PESSOAIS</span>
              </div>
              <span className="text-[9px] text-purple-400 bg-purple-950/40 px-1.5 py-0.5 rounded font-mono">
                {options.filter(o => (o.categoryGroup || 'SERVIÇOS') === 'PESSOAIS').length}
              </span>
            </div>

            {/* OUTROS */}
            <div
              onClick={() => handleToggle('OUTROS')}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer select-none transition-colors ${
                isGroupSelected('OUTROS')
                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                  : 'text-slate-300 hover:bg-slate-800 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className={`size-3 rounded border flex items-center justify-center transition-all ${
                  isGroupSelected('OUTROS')
                    ? 'border-amber-500 bg-amber-600'
                    : 'border-slate-700 bg-[#0F1115]'
                }`}>
                  {isGroupSelected('OUTROS') && (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-2 text-white">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </div>
                <span>OUTROS</span>
              </div>
              <span className="text-[9px] text-amber-400 bg-amber-950/40 px-1.5 py-0.5 rounded font-mono">
                {options.filter(o => (o.categoryGroup || 'SERVIÇOS') === 'OUTROS').length}
              </span>
            </div>
          </div>

          <div className="h-px bg-slate-800 my-1.5" />

          <div className="text-[9px] font-black text-slate-500 uppercase tracking-wider px-2 pb-1">
            Todas ({options.length})
          </div>

          {options.map(opt => {
            const isChecked = selected.includes('all') || selected.includes(opt.id);
            const group = opt.categoryGroup || 'SERVIÇOS';
            return (
              <div
                key={opt.id}
                onClick={() => handleToggle(opt.id)}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer select-none transition-colors ${
                  isChecked 
                    ? 'bg-rose-500/10 text-rose-400' 
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 truncate pr-2">
                  <div className={`size-3 rounded border flex items-center justify-center transition-all shrink-0 ${
                    isChecked
                      ? 'border-rose-500 bg-rose-600'
                      : 'border-slate-700 bg-[#0F1115]'
                  }`}>
                    {isChecked && (
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-2 text-white">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </div>
                  <span className="truncate">{opt.name}</span>
                </div>
                <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 font-mono ${
                  group === 'PESSOAIS'
                    ? 'text-purple-400 bg-purple-950/40 border border-purple-900/30'
                    : group === 'OUTROS'
                    ? 'text-amber-400 bg-amber-950/40 border border-amber-900/30'
                    : 'text-blue-400 bg-blue-950/40 border border-blue-900/30'
                }`}>
                  {group}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

// Helper to get formatted YYYY-MM-DD for today
const getTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper to get formatted YYYY-MM-DD for N days ago
const getDateNDaysAgoStr = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const EXPENSES_REPORT_FILTERS_KEY = 'dep_reports_expenses_filters_v1';

interface ExpensesFiltersStorage {
  search?: string;
  selectedCategories?: string[];
  startDate?: string;
  endDate?: string;
  selectedPaymentMethod?: string;
  sortOrder?: 'oldest' | 'newest';
  pageSize?: number;
}

const loadSavedExpensesFilters = (): ExpensesFiltersStorage => {
  try {
    const raw = localStorage.getItem(EXPENSES_REPORT_FILTERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Erro ao carregar filtros salvos do relatório de saídas:', e);
  }
  return {};
};

function Expenses({
  expenses,
  subCategories,
  onAddSubCategory,
  onAddExpense,
  onRemoveExpense,
  onEditExpense,
  viewMode = 'form',
  onRedirectToForm
}: ExpensesProps) {
  const expenseCategories = React.useMemo(() => {
    // 1. Filter only 'GASTO' subcategories
    const filteredSubs = subCategories.filter(sub => (sub.type || 'RECEITA') === 'GASTO');

    // 2. Count usage frequency of the subcategory name in existing expenses
    const usageCounts: Record<string, number> = {};
    expenses.forEach(exp => {
      if (exp.category) {
        const catUpper = exp.category.toUpperCase().trim();
        usageCounts[catUpper] = (usageCounts[catUpper] || 0) + 1;
      }
    });

    // 3. Sort subcategories based on usage counts (descending) and name (alphabetical)
    const sortedSubs = [...filteredSubs].sort((a, b) => {
      const countA = usageCounts[a.name.toUpperCase().trim()] || 0;
      const countB = usageCounts[b.name.toUpperCase().trim()] || 0;
      if (countB !== countA) {
        return countB - countA;
      }
      return a.name.localeCompare(b.name);
    });

    const list = sortedSubs.map(sub => sub.name);

    // Fallback categories if empty
    if (list.length === 0) {
      return ['ALUGUEL', 'MATERIAIS', 'TRANSPORTE', 'IMPOSTOS', 'SISTEMAS / SOFTWARE', 'MARKETING', 'OUTROS'];
    }
    return list;
  }, [subCategories, expenses]);

  const initialFilters = React.useMemo(
    () => (viewMode === 'list' ? loadSavedExpensesFilters() : {}),
    [viewMode]
  );

  // Filters state (persisted in localStorage when in list mode)
  const [search, setSearch] = useState(initialFilters.search || '');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(initialFilters.selectedCategories || ['all']);
  const [startDate, setStartDate] = useState<string>(initialFilters.startDate || '');
  const [endDate, setEndDate] = useState<string>(initialFilters.endDate || '');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>(initialFilters.selectedPaymentMethod || 'all');
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>(initialFilters.sortOrder || 'newest');

  // Pagination state (50 items per page for instant zero-lag DOM rendering)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(initialFilters.pageSize || 50);

  // Save report filters whenever any filter changes in list mode
  React.useEffect(() => {
    if (viewMode !== 'list') return;
    try {
      const filtersToSave: ExpensesFiltersStorage = {
        search,
        selectedCategories,
        startDate,
        endDate,
        selectedPaymentMethod,
        sortOrder,
        pageSize
      };
      localStorage.setItem(EXPENSES_REPORT_FILTERS_KEY, JSON.stringify(filtersToSave));
    } catch (e) {
      console.error('Erro ao salvar filtros do relatório de saídas:', e);
    }
  }, [viewMode, search, selectedCategories, startDate, endDate, selectedPaymentMethod, sortOrder, pageSize]);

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
    setSelectedCategories(['all']);
    setStartDate('');
    setEndDate('');
    setSelectedPaymentMethod('all');
    setCurrentPage(1);
    if (viewMode === 'list') {
      try {
        localStorage.removeItem(EXPENSES_REPORT_FILTERS_KEY);
      } catch {}
    }
  };

  // Reset page to 1 whenever any filter or search changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCategories, startDate, endDate, selectedPaymentMethod, sortOrder, pageSize]);

  const expenseCategoryOptions = React.useMemo(() => {
    return expenseCategories.map(cat => {
      const matchedSub = subCategories.find(
        s => s.name.toUpperCase() === cat.toUpperCase() && (s.type || 'RECEITA') === 'GASTO'
      );
      return {
        id: cat,
        name: cat,
        categoryGroup: matchedSub?.categoryGroup || 'SERVIÇOS'
      };
    });
  }, [expenseCategories, subCategories]);

  // Editing State
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // New Expense form state
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('');
  const [plate, setPlate] = useState('');
  const [val, setVal] = useState<number | ''>('');
  const [paymentMethod, setPaymentMethod] = useState<'DINHEIRO' | 'PIX'>('PIX');
  const [date, setDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [errorMsg, setErrorMsg] = useState('');

  // Multi plate item addition state
  const [expenseItems, setExpenseItems] = useState<ExpenseItem[]>([]);
  const [itemError, setItemError] = useState('');

  // Expanded card rows state (for detailing lists)
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  // State to track last launched expense
  const [lastLaunchedExpenseId, setLastLaunchedExpenseId] = useState<string | null>(() => localStorage.getItem('lastLaunchedExpenseId'));

  React.useEffect(() => {
    if (lastLaunchedExpenseId) {
      localStorage.setItem('lastLaunchedExpenseId', lastLaunchedExpenseId);
    } else {
      localStorage.removeItem('lastLaunchedExpenseId');
    }
  }, [lastLaunchedExpenseId]);

  // Inline Category Creator state
  const [newCatName, setNewCatName] = useState('');
  const [catSuccessMsg, setCatSuccessMsg] = useState('');
  const [catErrorMsg, setCatErrorMsg] = useState('');

  // Sync category state default when dynamic categories load
  React.useEffect(() => {
    if (expenseCategories.length > 0 && !category) {
      const firstCat = expenseCategories[0];
      setCategory(firstCat);
      const sub = subCategories.find(s => s.name.toUpperCase() === firstCat.toUpperCase() && (s.type || 'RECEITA') === 'GASTO');
      if (sub && sub.defaultValue !== undefined && sub.defaultValue > 0) {
        setVal(sub.defaultValue);
      }
    }
  }, [expenseCategories, category, subCategories]);

  const handleCategoryChange = (selectedCat: string) => {
    setCategory(selectedCat);
    const sub = subCategories.find(s => s.name.toUpperCase() === selectedCat.toUpperCase() && (s.type || 'RECEITA') === 'GASTO');
    if (sub && sub.defaultValue !== undefined && sub.defaultValue > 0) {
      setVal(sub.defaultValue);
    } else {
      setVal('');
    }
  };

  const formatCurrency = (v: number) => currencyFormatter.format(v);

  // Add plate item helper ("NOVA PLACA")
  const handleAddPlateItem = (e: React.MouseEvent) => {
    e.preventDefault();
    setItemError('');

    const finalPlateName = plate.trim().toUpperCase() || 'NINFO';

    if (val === '' || Number(val) <= 0) {
      setItemError('Informe um valor acima de zero.');
      return;
    }

    const newItem: ExpenseItem = {
      id: `plate-exp-${Date.now()}-${Math.random()}`,
      plate: finalPlateName,
      value: Number(val)
    };

    setExpenseItems([...expenseItems, newItem]);
    setPlate('');
    setVal('');
  };

  const handleRemovePlateItem = (idToDelete: string) => {
    setExpenseItems(expenseItems.filter(item => item.id !== idToDelete));
  };

  const startEditingExpense = (expense: Expense) => {
    const originalExpense = expenses.find(e => e.id === expense.id) || expense;
    setEditingExpense(originalExpense);
    setDesc(originalExpense.description);
    setCategory(originalExpense.category);
    setPaymentMethod(originalExpense.paymentMethod || 'PIX');
    setDate(originalExpense.date);
    if (originalExpense.items && originalExpense.items.length > 0) {
      setExpenseItems(originalExpense.items);
      setPlate('');
      setVal('');
    } else {
      setExpenseItems([]);
      setPlate(originalExpense.plate || '');
      setVal(originalExpense.value);
    }
    setErrorMsg('');
    setItemError('');
    // No redirection from list view to allow inline overlay editing
    setTimeout(() => {
      const inputEl = document.getElementById('exp-desc');
      if (inputEl) {
        inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        inputEl.focus();
      }
    }, 60);
  };

  const cancelEditingExpense = () => {
    setEditingExpense(null);
    setDesc('');
    setPlate('');
    setVal('');
    setExpenseItems([]);
    setPaymentMethod('PIX');
    setErrorMsg('');
    setItemError('');
    const today = new Date();
    setDate(today.toISOString().split('T')[0]);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!desc.trim()) {
      setErrorMsg('Por favor, informe a descrição da despesa.');
      return;
    }

    const activeCat = category || expenseCategories[0] || 'OUTROS';

    if (!date) {
      setErrorMsg('Por favor, indique a data da despesa.');
      return;
    }

    // Determine final list of items and total value
    let finalItems = expenseItems.length > 0 ? expenseItems : undefined;
    let finalValue = 0;
    let finalPlate: string | undefined = undefined;

    if (finalItems) {
      finalValue = finalItems.reduce((acc, curr) => acc + curr.value, 0);
    } else {
      if (val === '' || Number(val) <= 0) {
        // user might have filled plate/val but forgot to click Nova Placa. Let's make it easy:
        if (val !== '' && Number(val) > 0) {
          finalValue = Number(val);
          finalPlate = plate.trim().toUpperCase() || 'NINFO';
        } else {
          setErrorMsg('Por favor, informe um valor de despesa maior que zero ou adicione placas.');
          return;
        }
      } else {
        finalValue = Number(val);
        finalPlate = plate.trim().toUpperCase() || 'NINFO';
      }
    }

    if (editingExpense) {
      if (onEditExpense) {
        onEditExpense({
          ...editingExpense,
          description: desc.trim(),
          category: activeCat,
          value: finalValue,
          date,
          plate: finalPlate,
          paymentMethod,
          items: finalItems
        });
      }
      setEditingExpense(null);
      setLastLaunchedExpenseId(editingExpense.id);
    } else {
      const generatedId = `exp-${Date.now()}`;
      onAddExpense(desc.trim(), activeCat, finalValue, date, finalPlate, paymentMethod, finalItems, generatedId);
      setLastLaunchedExpenseId(generatedId);
    }

    // Reset fields
    setDesc('');
    setVal('');
    setPlate('');
    setExpenseItems([]);
    setPaymentMethod('PIX');
    const today = new Date();
    setDate(today.toISOString().split('T')[0]);
  };

  const handleCreateCategory = () => {
    setCatSuccessMsg('');
    setCatErrorMsg('');

    if (!newCatName.trim()) {
      setCatErrorMsg('Informe o nome da categoria.');
      return;
    }

    const clean = newCatName.trim().toUpperCase();

    // Check if it already exists as GASTO in subcategories
    const exists = subCategories.some(sub => sub.name.toUpperCase() === clean && (sub.type || 'RECEITA') === 'GASTO');
    if (exists) {
      setCatErrorMsg('Essa categoria já existe.');
      return;
    }

    // Call onAddSubCategory as GASTO
    onAddSubCategory(clean, 0, 'GASTO');
    setCatSuccessMsg(`Categoria "${clean}" criada com sucesso!`);
    setNewCatName('');
    
    // Auto select newly created category in dropdown
    setCategory(clean);
  };

  // Toggle row expanded card details
  const toggleRow = (id: string) => {
    setExpandedRows(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Filter accounts details
  const filteredExpenses = React.useMemo(() => {
    if (viewMode === 'form') return [];
    const list = expenses
      .map(e => {
        // If there is an active search filter, and the expense has items,
        // clone the expense keeping only the items matching the plate if search is a plate,
        // or keeping all items if search matches description.
        if (search && search.trim() && e.items && e.items.length > 0) {
          const trimmed = search.trim();
          const hasPlateMatch = e.items.some(it => plateMatchesSearch(it.plate, trimmed));
          const hasDescMatch = textMatchesExact(e.description, trimmed);

          if (hasPlateMatch) {
            const matchingItems = e.items.filter(it => plateMatchesSearch(it.plate, trimmed));
            return {
              ...e,
              items: matchingItems,
              value: matchingItems.reduce((sum, item) => sum + item.value, 0)
            };
          } else if (hasDescMatch) {
            return e;
          } else {
            return null;
          }
        }
        return e;
      })
      .filter((e): e is Expense => e !== null)
      .filter(exp => {
        // 1. Date Interval
        // Se houver busca por texto/placa ativa, pesquisa em todo o histórico sem barrar datas antigas
        const isSearching = Boolean(search && search.trim());
        if (!isSearching) {
          const matchesStartDate = !startDate || exp.date >= startDate;
          const matchesEndDate = !endDate || exp.date <= endDate;
          if (!matchesStartDate || !matchesEndDate) return false;
        }

        // 2. Category
        const matchesCategory = 
          selectedCategories.includes('all') ||
          (!selectedCategories.includes('none') &&
            selectedCategories.some(sel => sel.toUpperCase() === exp.category.toUpperCase()));
        if (!matchesCategory) return false;

        // 3. Payment Method
        const matchesPaymentMethod = selectedPaymentMethod === 'all' || exp.paymentMethod === selectedPaymentMethod;
        if (!matchesPaymentMethod) return false;

        // 4. Text Search (Matches strictly: PLACA or DESCRIÇÃO)
        if (search && search.trim()) {
          if (!expenseMatchesReportSearch(exp, search)) return false;
        }

        return true;
      });

    return list.sort((a, b) => {
      if (sortOrder === 'oldest') {
        return a.date.localeCompare(b.date);
      } else {
        return b.date.localeCompare(a.date);
      }
    });
  }, [expenses, search, selectedCategories, startDate, endDate, selectedPaymentMethod, sortOrder, viewMode]);

  // Pagination calculation
  const totalItems = filteredExpenses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  // Paginated items slice (strictly limits DOM nodes to pageSize rows for instant performance)
  const paginatedExpenses = React.useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredExpenses.slice(start, start + pageSize);
  }, [filteredExpenses, validCurrentPage, pageSize]);

  const totalFilteredValue = React.useMemo(() => {
    return filteredExpenses.reduce((acc, curr) => acc + curr.value, 0);
  }, [filteredExpenses]);
  
  // Live balance values inside the registry form
  const liveFormValue = expenseItems.length > 0 
    ? expenseItems.reduce((acc, curr) => acc + curr.value, 0)
    : (val === '' ? 0 : Number(val));

  // Retrieve the last launched/created expense for confirmation on the same screen
  const lastLaunchedExpense = React.useMemo(() => {
    if (!lastLaunchedExpenseId) return null;
    return expenses.find(exp => exp.id === lastLaunchedExpenseId);
  }, [expenses, lastLaunchedExpenseId]);

  const lastLaunchedExpensePanel = lastLaunchedExpense && (
    <div className="bg-[#161B22] border border-rose-500/25 rounded-2xl p-5 shadow-lg animate-fadeIn text-left space-y-4">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
          <h3 className="text-xs font-black text-white uppercase tracking-widest font-sans">
            Último Gasto Lançado Realizado
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setLastLaunchedExpenseId(null)}
          className="text-[9px] text-slate-400 hover:text-slate-200 uppercase font-bold tracking-wider px-2 py-0.5 rounded border border-slate-800 bg-[#0F1115] cursor-pointer"
        >
          Esconder
        </button>
      </div>

      <div className="space-y-3">
        {/* General group information */}
        <div className="bg-[#0F1115] border border-slate-850 rounded-xl p-3.5 space-y-1 text-xs">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide">Categoria</span>
              <span className="block text-xs font-black text-rose-450 mt-0.5 uppercase tracking-wider">{lastLaunchedExpense.category}</span>
            </div>
            <div className="text-right">
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide">Data</span>
              <span className="block text-[10px] font-bold text-slate-300 font-mono flex items-center justify-end gap-1 mt-0.5">
                <Calendar size={10} className="text-slate-400" />
                {formatDateBR(lastLaunchedExpense.date)}
              </span>
            </div>
          </div>
          
          <div className="pt-2 border-t border-slate-850/60 mt-1.5 font-sans">
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide">Descrição</span>
            <p className="text-[11px] text-slate-350 mt-0.5">{lastLaunchedExpense.description}</p>
          </div>

          {lastLaunchedExpense.plate && (
            <div className="pt-2 border-t border-slate-850/60 mt-1.5 flex justify-between items-center font-sans">
              <div>
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide">Placa Associada</span>
                <span className="block text-[10px] font-black px-1.5 py-0.5 mt-0.5 bg-slate-850 text-white border border-slate-700 rounded-md font-mono tracking-wider w-fit">
                  {lastLaunchedExpense.plate}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide">Forma de Pagamento</span>
                <span className="block text-[9px] font-black tracking-wider text-slate-300 uppercase mt-0.5">
                  {lastLaunchedExpense.paymentMethod || 'PIX'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Detailed breakdown / multi plate if items exists */}
        {lastLaunchedExpense.items && lastLaunchedExpense.items.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                Detalhes por Veículo ({lastLaunchedExpense.items.length}):
              </span>
              <button
                type="button"
                onClick={() => toggleRow(`last-${lastLaunchedExpense.id}`)}
                className="text-[9px] text-slate-400 hover:text-slate-205 flex items-center gap-1 cursor-pointer select-none"
              >
                {expandedRows[`last-${lastLaunchedExpense.id}`] ? 'Recolher' : 'Expandir'}
                {expandedRows[`last-${lastLaunchedExpense.id}`] ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
              </button>
            </div>

            {expandedRows[`last-${lastLaunchedExpense.id}`] && (
              <div className="bg-[#0F1115] border border-slate-850 rounded-xl overflow-hidden p-3.5 space-y-1.5 animate-fadeIn">
                <div className="space-y-1 bg-[#161B22] border border-slate-850 rounded-lg p-2 font-mono text-[11px] text-slate-300">
                  {lastLaunchedExpense.items.map(item => (
                    <div key={item.id} className="flex justify-between items-center py-0.5 border-b border-slate-850/60 last:border-0 last:pb-0">
                      <span>Placa: <strong className="text-white uppercase font-bold">{item.plate}</strong></span>
                      <span className="font-semibold text-rose-400 font-mono">-{formatCurrency(item.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action controls (Edit, Delete) and Total sum */}
        <div className="border-t border-slate-800 pt-3 flex justify-between items-center">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => startEditingExpense(lastLaunchedExpense)}
              className="px-3 py-1.5 text-[10px] uppercase font-bold rounded-xl bg-slate-850 hover:bg-slate-800 text-slate-300 hover:text-emerald-400 border border-slate-755 hover:border-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil size={10} />
              Editar Gasto
            </button>
            <button
              type="button"
              onClick={() => {
                onRemoveExpense(lastLaunchedExpense.id);
                setLastLaunchedExpenseId(null);
              }}
              className="px-3 py-1.5 text-[10px] uppercase font-bold rounded-xl bg-[#0F1115] hover:bg-rose-955/20 text-slate-400 hover:text-rose-450 border border-slate-800 hover:border-rose-900/30 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={10} />
              Remover
            </button>
          </div>

          <div className="text-right font-sans text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <span>SOMA EXTRATO GASTO:</span>
            <span className="text-rose-450 font-mono text-xs font-black">
              -{formatCurrency(lastLaunchedExpense.value)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const expenseForm = (
    <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm h-fit space-y-6 text-left">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-rose-400">
            {editingExpense ? <Pencil size={18} /> : <DollarSign size={18} />}
            <h2 className="text-md font-bold text-white">
              {editingExpense ? 'Editar Gasto' : 'Novo Gasto'}
            </h2>
          </div>
          {editingExpense && (
            <button 
              type="button" 
              onClick={cancelEditingExpense}
              className="text-[10px] text-rose-450 hover:text-rose-400 font-bold uppercase tracking-wider bg-rose-500/10 px-2.5 py-1 rounded-md border border-rose-500/20 cursor-pointer"
            >
              Fechar
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400 mb-5">Informe as especificações do gasto comercial para debitar no balanço geral.</p>

        <form onSubmit={handleCreate} className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-950/30 border border-rose-900/30 rounded-xl text-xs text-rose-400 font-medium font-sans">
              {errorMsg}
            </div>
          )}

          <div>
            <label htmlFor="exp-desc" className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wide">
              Descrição do Gasto
            </label>
            <input
              id="exp-desc"
              type="text"
              value={desc}
              onChange={e => setDesc(e.target.value)}
              placeholder="Ex: Vagas do Dia, Despesa Cartório, Vistoria"
              className="w-full px-3.5 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-sm placeholder-slate-650 focus:outline-none focus:border-rose-500 text-white transition-all duration-200"
            />
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="exp-category" className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wide">
                Categoria
              </label>
              <select
                id="exp-category"
                value={category || (expenseCategories[0] || 'OUTROS')}
                onChange={e => handleCategoryChange(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-xs focus:outline-none focus:border-rose-500 text-slate-200 font-bold cursor-pointer uppercase text-ellipsis overflow-hidden"
              >
                {expenseCategories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-pay-method" className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wide">
                Pagam. por
              </label>
              <select
                id="exp-pay-method"
                value={paymentMethod}
                onChange={e => setPaymentMethod(e.target.value as any)}
                className="w-full px-3 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-xs focus:outline-none focus:border-rose-500 text-slate-200 font-bold cursor-pointer"
              >
                <option value="PIX">PIX</option>
                <option value="DINHEIRO">DINHEIRO</option>
              </select>
            </div>
          </div>

          {/* DYNAMIC ADDPLETE (MULTIPLE VEHICLES ON SAME GASTO) */}
          <div className="border border-slate-850 rounded-xl p-3 bg-[#0F1115]/50 space-y-2.5">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block font-sans">Vinculação de Veículos (Opcional):</span>
            
            {itemError && (
              <div className="text-[10px] text-rose-455 font-semibold bg-rose-950/20 border border-rose-900/30 p-1 rounded-md animate-fadeIn">
                {itemError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wide mb-1 font-sans">Placa</label>
                <input
                  type="text"
                  value={plate}
                  onChange={e => setPlate(e.target.value)}
                  placeholder="NINFO"
                  className="w-full px-2 py-1.5 bg-[#0F1115] border border-slate-850 rounded-lg text-xs font-mono uppercase text-white shadow-inner animate-fadeIn focus:outline-none focus:border-rose-500 font-bold"
                />
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wide mb-1 font-sans font-bold">Valor Unitário</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={val}
                  onChange={e => {
                    const v = e.target.value;
                    setVal(v === '' ? '' : parseFloat(v));
                  }}
                  placeholder="R$"
                  className="w-full px-2 py-1.5 bg-[#0F1115] border border-slate-850 rounded-lg text-xs font-mono text-white shadow-inner animate-fadeIn focus:outline-none focus:border-rose-500 font-bold"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAddPlateItem}
                className="flex-1 py-1.5 text-center text-[10px] font-black text-rose-400 bg-rose-600/10 hover:bg-rose-600/20 rounded-lg border border-rose-600/20 uppercase transition-all duration-150 cursor-pointer font-sans"
              >
                + Nova Placa
              </button>
            </div>

            {/* Plates listing temporary queue */}
            {expenseItems.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-850 pt-2.5 animate-fadeIn">
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wide font-sans">Placas Vincladas:</span>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {expenseItems.map((item) => (
                    <div key={item.id} className="flex justify-between items-center text-[10px] bg-slate-900 border border-slate-850 rounded px-2 py-1 font-mono">
                      <span className="text-amber-450 font-bold">{item.plate}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-white">{formatCurrency(item.value)}</span>
                        <button
                          type="button"
                          onClick={() => handleRemovePlateItem(item.id)}
                          className="text-rose-400 hover:text-rose-350 p-0.5 rounded cursor-pointer"
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="exp-date" className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wide font-sans">
              Data de Lançamento
            </label>
            <input
              id="exp-date"
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full px-3 py-2 bg-[#0F1115] border border-slate-850 rounded-xl text-xs font-mono focus:outline-none focus:border-rose-500 text-slate-350 cursor-pointer"
            />
          </div>

          <div className="border-t border-slate-850 pt-3 flex justify-between items-center text-xs font-bold text-slate-300 font-sans">
            <span>SAÍDA TOTAL CONTABILIZADA:</span>
            <span className="text-rose-400 font-mono text-sm">{formatCurrency(liveFormValue)}</span>
          </div>

          <button
            id="btn-add-expense"
            type="submit"
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-550 active:bg-rose-700 text-white font-bold text-sm rounded-xl transition-all border border-rose-500/20 shadow-lg shadow-rose-950/20 mt-2 cursor-pointer font-sans"
          >
            {editingExpense ? 'Salvar Edição' : 'Registrar Gasto'}
          </button>
        </form>
      </div>

      <div className="border-t border-slate-805/40 pt-5 pr-1 font-sans">
        <div className="flex items-center gap-1.5 mb-2 text-emerald-450">
          <Plus size={16} className="text-emerald-400" />
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Criar Nova Categoria</h3>
        </div>
        <p className="text-[11px] text-slate-400 mb-3.5 leading-normal">
          Adicione categorias diretamente no seu Registro de Gastos e sincronize-as na aba de Subcategorias.
        </p>

        <div className="flex gap-2 items-center">
          <input
            type="text"
            value={newCatName}
            onChange={e => setNewCatName(e.target.value)}
            placeholder="Exemplo: Marketing, Limpeza"
            className="flex-1 px-3.5 py-2 bg-[#0F1115] border border-slate-855 rounded-xl text-xs placeholder-slate-650 focus:outline-none focus:border-emerald-500 text-white font-bold uppercase transition-all"
          />
          <button
            type="button"
            onClick={handleCreateCategory}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all h-[32px] cursor-pointer shrink-0"
          >
            Adicionar
          </button>
        </div>
        
        {catSuccessMsg && (
          <span className="text-[10px] text-emerald-400 mt-2 block font-medium">✓ {catSuccessMsg}</span>
        )}
        {catErrorMsg && (
          <span className="text-[10px] text-rose-400 mt-2 block font-medium">✗ {catErrorMsg}</span>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Page Header */}
      {viewMode === 'form' && (
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">Registro de Gastos</h1>
            <p className="text-slate-400 text-sm mt-1">Monitore os custos de funcionamento, taxas recolhidas para terceiros e gastos administrativos.</p>
          </div>
        </div>
      )}

      <div className={viewMode === 'form' ? "max-w-xl mx-auto w-full space-y-6" : "w-full"}>
        {/* Register Expense and Create Category combined container */}
        {viewMode === 'form' && expenseForm}

        {/* LAST LAUNCH CONFIRMATION PANEL FOR EXPENSES */}
        {viewMode === 'form' && lastLaunchedExpense && lastLaunchedExpensePanel}

        {/* INLINE EDIT EXPENSE OVERLAY MODAL */}
        {viewMode === 'list' && editingExpense && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs overflow-y-auto">
            <div className="relative max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl rounded-2xl animate-fadeIn">
              {expenseForm}
            </div>
          </div>
        )}

        {/* Expenses List & Filter Column */}
        {viewMode === 'list' && (
          <div className="space-y-5 animate-fadeIn">
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm">
            {/* Filters bar */}
            <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center pb-4 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white block">Movimentação de Saída</h3>
                <p className="text-xs text-slate-400 mt-0.5">Filtre despesas e confira os detalhamentos das despesas listadas</p>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => setSortOrder(prev => prev === 'oldest' ? 'newest' : 'oldest')}
                  className="flex items-center gap-2 px-3 py-1.5 bg-[#0F1115] hover:bg-slate-900 border border-slate-800 hover:border-slate-750 text-xs font-bold text-slate-300 rounded-xl cursor-pointer transition-all shrink-0 select-none"
                >
                  <ArrowUpDown size={13} className="text-emerald-450" />
                  <span>Ordenação: <strong className="text-emerald-400">{sortOrder === 'oldest' ? 'Mais Velho → Mais Novo' : 'Mais Novo → Mais Velho'}</strong></span>
                </button>

                <span className="text-xs font-bold text-rose-455 bg-rose-950/20 border border-rose-900/40 px-3 py-1.5 rounded-lg font-mono">
                  Total Filtrado: -{formatCurrency(totalFilteredValue)}
                </span>
              </div>
            </div>

            {/* Filter selectors */}
            <div className="space-y-4 my-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Search input */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Buscar por Texto</span>
                  <div className="relative">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar por descrição, placa..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-xs placeholder-slate-650 focus:outline-none focus:border-rose-500 text-white font-medium"
                    />
                  </div>
                </div>

                {/* Category selector */}
                <MultiSelect
                  label="Categoria do Gasto"
                  options={expenseCategoryOptions}
                  selected={selectedCategories}
                  onChange={setSelectedCategories}
                  allLabel="TODAS"
                />

                {/* Payment Method selector */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Forma de Pagamento</span>
                  <div className="relative">
                    <Coins size={12} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-405" />
                    <select
                      value={selectedPaymentMethod}
                      onChange={e => setSelectedPaymentMethod(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-xs focus:outline-none focus:border-rose-500 text-slate-300 font-medium cursor-pointer"
                    >
                      <option value="all">Todas as Formas</option>
                      <option value="PIX">PIX</option>
                      <option value="DINHEIRO">DINHEIRO</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Start Date filter */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Data Início</span>
                  <div className="relative">
                    <Calendar size={12} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500 font-medium cursor-pointer"
                    />
                  </div>
                </div>

                {/* End Date filter */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Data Fim</span>
                  <div className="relative">
                    <Calendar size={12} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="date"
                      value={endDate}
                      onChange={e => setEndDate(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-[#0F1115] border border-slate-850 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500 font-medium cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Reset Filters, Date Presets, and Sub-summaries row inside filter box */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/50">
                <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-350 select-none">
                  {search && search.trim() ? (
                    <span className="bg-rose-950/60 text-rose-300 border border-rose-700/60 px-2.5 py-1 rounded-lg font-medium flex items-center gap-1.5 animate-fadeIn">
                      <span className="size-1.5 rounded-full bg-rose-400 animate-ping"></span>
                      Pesquisa global em todo o histórico ({totalItems} encontrados)
                    </span>
                  ) : (
                    <span className="bg-slate-900/80 text-slate-300 border border-slate-800 px-2.5 py-1 rounded-lg font-mono">
                      {(!startDate && !endDate) ? '📅 Todo o Histórico Completo' : `📅 ${startDate ? formatDateBR(startDate, '/') : 'Início'} até ${endDate ? formatDateBR(endDate, '/') : 'Hoje'}`}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSetToday}
                    className={`text-[10px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer select-none ${
                      startDate === getTodayStr() && endDate === getTodayStr()
                        ? 'bg-rose-950/60 text-rose-300 border-rose-700/60' 
                        : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border-slate-800 hover:bg-slate-800/80'
                    }`}
                    title="Filtrar despesas de hoje"
                  >
                    Hoje
                  </button>

                  <button
                    type="button"
                    onClick={handleSetLast15Days}
                    className={`text-[10px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer select-none ${
                      startDate === getDateNDaysAgoStr(15) && endDate === getTodayStr()
                        ? 'bg-rose-950/60 text-rose-300 border-rose-700/60' 
                        : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border-slate-800 hover:bg-slate-800/80'
                    }`}
                    title="Filtrar pelos últimos 15 dias"
                  >
                    Últimos 15 Dias
                  </button>

                  <button
                    type="button"
                    onClick={handleSetCurrentMonth}
                    className={`text-[10px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer select-none ${
                      startDate === `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01` && endDate === getTodayStr()
                        ? 'bg-rose-950/60 text-rose-300 border-rose-700/60'
                        : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border-slate-800 hover:bg-slate-800/80'
                    }`}
                    title="Filtrar por este mês vigente"
                  >
                    Este Mês
                  </button>

                  <button
                    type="button"
                    onClick={handleSetAllTime}
                    className={`text-[10px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer select-none ${
                      !startDate && !endDate 
                        ? 'bg-rose-950/60 text-rose-300 border-rose-700/60' 
                        : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border-slate-800 hover:bg-slate-800/80'
                    }`}
                    title="Visualizar todo o histórico sem filtro de data"
                  >
                    Todo Histórico
                  </button>

                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-[10px] uppercase tracking-wider font-bold text-slate-400 hover:text-rose-455 transition-colors flex items-center gap-1.5 cursor-pointer select-none bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 px-2.5 py-1 rounded-lg ml-1"
                    title="Limpar todos os filtros e pesquisa"
                  >
                    <RefreshCw size={11} />
                    <span>Limpar Filtros</span>
                  </button>
                </div>
              </div>
            </div>

            {/* List */}
            {filteredExpenses.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center border border-dashed border-slate-800 rounded-2xl">
                <Clipboard className="text-slate-600 w-12 h-12 mb-3" />
                <h4 className="font-bold text-slate-400 text-sm">Nenhuma despesa localizada</h4>
                <p className="text-xs text-slate-550 max-w-sm mt-1 mx-4">Insira novas despesas no formulário ao lado ou modifique as opções de pesquisa.</p>
              </div>
            ) : (
              <>
                {/* Pagination Controls (Top) */}
                {totalItems > 0 && (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 select-none text-xs pb-3 pt-1">
                    <div className="text-slate-400 font-medium text-center sm:text-left text-[11px]">
                      Mostrando <strong className="text-white font-mono">{(validCurrentPage - 1) * pageSize + 1}</strong> a <strong className="text-white font-mono">{Math.min(validCurrentPage * pageSize, totalItems)}</strong> de <strong className="text-rose-400 font-mono">{totalItems}</strong> despesas
                      {totalPages > 1 && (
                        <span className="text-slate-500 ml-1.5 font-mono text-[10px]">
                          (Pág. {validCurrentPage} de {totalPages})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <div className="flex items-center gap-1.5 mr-2">
                        <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Por pág:</span>
                        <select
                          value={pageSize}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          className="bg-[#0F1115] border border-slate-800 text-slate-300 text-xs rounded-lg px-2 py-1 font-mono focus:outline-none focus:border-rose-500 cursor-pointer h-7"
                        >
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                          <option value={100}>100</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCurrentPage(1)}
                        disabled={validCurrentPage === 1}
                        className="p-1.5 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all cursor-pointer h-7 w-7 flex items-center justify-center"
                        title="Primeira página"
                      >
                        <ChevronsLeft size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={validCurrentPage === 1}
                        className="px-2.5 py-1 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all flex items-center gap-1 text-[11px] font-bold cursor-pointer h-7"
                        title="Página anterior"
                      >
                        <ChevronLeft size={13} />
                        <span className="hidden sm:inline">Anterior</span>
                      </button>

                      <span className="px-2.5 py-1 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono text-rose-400 font-bold min-w-[54px] text-center h-7 flex items-center justify-center">
                        {validCurrentPage} / {totalPages}
                      </span>

                      <button
                        type="button"
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={validCurrentPage === totalPages}
                        className="px-2.5 py-1 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all flex items-center gap-1 text-[11px] font-bold cursor-pointer h-7"
                        title="Próxima página"
                      >
                        <span className="hidden sm:inline">Próxima</span>
                        <ChevronRight size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setCurrentPage(totalPages)}
                        disabled={validCurrentPage === totalPages}
                        className="p-1.5 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all cursor-pointer h-7 w-7 flex items-center justify-center"
                        title="Última página"
                      >
                        <ChevronsRight size={13} />
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-3 max-h-[580px] overflow-y-auto pr-1">
                <AnimatePresence initial={false}>
                  {paginatedExpenses.map((expense) => {
                    const isExpanded = !!expandedRows[expense.id];
                    const hasItems = expense.items && expense.items.length > 0;
                    return (
                      <motion.div
                        key={expense.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -15, transition: { duration: 0.15 } }}
                        className="bg-[#0F1115] border border-slate-850 hover:border-slate-700 rounded-xl overflow-hidden transition-all shadow-xs animate-fadeIn"
                      >
                        <div 
                          onClick={() => hasItems && toggleRow(expense.id)}
                          className={`p-4 flex items-center justify-between ${hasItems ? 'cursor-pointer hover:bg-slate-900/40' : ''}`}
                        >
                          <div className="space-y-1.5 flex-1 pr-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-850 text-slate-300 border border-slate-750 uppercase tracking-wider font-mono">
                                {expense.category}
                              </span>
                              
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                expense.paymentMethod === 'PIX' 
                                  ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-900/50' 
                                  : 'bg-amber-950/40 text-amber-400 border border-amber-900/50'
                              }`}>
                                {expense.paymentMethod || 'PIX'}
                              </span>

                              {expense.plate && (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-zinc-850 text-amber-400 border border-amber-900/40 uppercase tracking-wider font-mono">
                                  {expense.plate}
                                </span>
                              )}

                              {hasItems && (
                                <>
                                  {expense.items!.length === 1 && (
                                    <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-zinc-850 text-amber-400 border border-amber-900/40 uppercase tracking-wider font-mono">
                                      {expense.items![0].plate}
                                    </span>
                                  )}
                                  <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-rose-955/20 text-rose-400 border border-rose-900/30 uppercase tracking-wider font-mono">
                                    {expense.items?.length} {expense.items?.length === 1 ? 'Veículo' : 'Veículos'}
                                  </span>
                                </>
                              )}

                              {expense.operator && (
                                <span className="text-[9px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700 font-mono select-none" title="Operador responsável">
                                  Op: {expense.operator}
                                </span>
                              )}
                            </div>
                            
                            <h4 className="text-sm font-bold text-white font-sans">{expense.description}</h4>
                            
                            <div className="flex items-center gap-3">
                              <span className="text-[10px] text-slate-450 inline-flex items-center gap-1.5 font-medium">
                                <Calendar size={10} className="text-slate-500" />
                                {formatDateBR(expense.date)}
                              </span>
                              
                              {hasItems && (
                                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                  Ver detalhado {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <span className="text-sm font-bold text-rose-400 font-mono">
                                -{formatCurrency(expense.value)}
                              </span>
                            </div>
                            
                            <div className="flex flex-col gap-1.5">
                              {/* Edit button */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditingExpense(expense);
                                }}
                                className="p-1 rounded bg-slate-850 hover:bg-slate-800 text-slate-305 hover:text-emerald-400 border border-slate-755 transition-all cursor-pointer"
                                title="Editar Gasto"
                              >
                                <Pencil size={11} />
                              </button>

                              {/* Delete button */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveExpense(expense.id);
                                }}
                                className="p-1 rounded bg-slate-850 hover:bg-rose-955/20 text-slate-305 hover:text-rose-450 border border-slate-755 transition-all cursor-pointer"
                                title="Remover Gasto"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Collapsed breakdown of plates if multiple plates exists */}
                        {hasItems && isExpanded && (
                          <div className="px-5 pb-4 pt-2 bg-slate-900/30 border-t border-slate-850 space-y-2 animate-fadeIn">
                            <span className="text-[9px] font-bold text-slate-450 uppercase tracking-widest flex items-center gap-1">
                              <Tag size={11} className="text-rose-450" />
                              Desdobramento de Custos por Veículo:
                            </span>
                            <div className="space-y-1 bg-[#161B22] border border-slate-850 rounded-lg p-2 font-mono text-[11px]">
                              {expense.items?.map((item) => (
                                <div key={item.id} className="flex justify-between items-center text-slate-300 py-0.5 border-b border-slate-850 last:border-0">
                                  <span>Placa: <strong className="text-white uppercase">{item.plate}</strong></span>
                                  <span className="font-semibold text-rose-400">{formatCurrency(item.value)}</span>
                                </div>
                              ))}
                              <div className="flex justify-between items-center text-xs font-bold text-white pt-1.5 border-t border-slate-850 mt-1 font-sans">
                                <span>SOMA CUMULATIVA:</span>
                                <span className="text-rose-400 font-mono">{formatCurrency(expense.value)}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              {/* Pagination Controls (Bottom) */}
              {totalItems > 0 && (
                <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-800/70 mt-3 select-none text-xs">
                  <div className="text-xs text-slate-400 font-medium text-center sm:text-left">
                    Mostrando página <strong className="text-rose-400 font-mono">{validCurrentPage}</strong> de <strong className="text-rose-400 font-mono">{totalPages}</strong> ({totalItems} despesas no total).
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCurrentPage(1)}
                      disabled={validCurrentPage === 1}
                      className="p-1.5 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all cursor-pointer h-7 w-7 flex items-center justify-center"
                      title="Primeira página"
                    >
                      <ChevronsLeft size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={validCurrentPage === 1}
                      className="px-2.5 py-1 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all flex items-center gap-1 text-[11px] font-bold cursor-pointer h-7"
                      title="Página anterior"
                    >
                      <ChevronLeft size={13} />
                      <span>Anterior</span>
                    </button>

                    <span className="px-2.5 py-1 bg-slate-900 border border-slate-800 rounded-lg text-xs font-mono text-rose-400 font-bold min-w-[54px] text-center h-7 flex items-center justify-center">
                      {validCurrentPage} / {totalPages}
                    </span>

                    <button
                      type="button"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={validCurrentPage === totalPages}
                      className="px-2.5 py-1 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all flex items-center gap-1 text-[11px] font-bold cursor-pointer h-7"
                      title="Próxima página"
                    >
                      <span>Próxima</span>
                      <ChevronRight size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setCurrentPage(totalPages)}
                      disabled={validCurrentPage === totalPages}
                      className="p-1.5 rounded-lg border border-slate-800 bg-[#0F1115] text-slate-300 hover:text-white hover:bg-slate-800 hover:border-slate-700 disabled:opacity-25 disabled:cursor-not-allowed transition-all cursor-pointer h-7 w-7 flex items-center justify-center"
                      title="Última página"
                    >
                      <ChevronsRight size={13} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          </div>
          </div>
        )}

      </div>
    </div>
  );
}

const MemoizedExpenses = React.memo(Expenses);
export default MemoizedExpenses;
