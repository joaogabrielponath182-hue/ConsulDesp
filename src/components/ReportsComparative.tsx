/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { Service, Expense, SubCategory, UserSession } from '../types';
import { 
  Calendar, 
  TrendingUp, 
  TrendingDown, 
  Coins, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Layers,
  ArrowRight,
  TrendingUp as TrendingUpIcon,
  Sparkles,
  Printer,
  User,
  Award,
  DollarSign
} from 'lucide-react';

interface ReportsComparativeProps {
  services: Service[];
  expenses: Expense[];
  subCategories: SubCategory[];
  currentSession?: UserSession | null;
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function ReportsComparative({ services, expenses, subCategories, currentSession }: ReportsComparativeProps) {
  const isAdmin = currentSession?.isAdmin === true;
  // Helper to get formatted dates
  const getLocalDateString = (offsetDays = 0) => {
    const d = new Date();
    if (offsetDays !== 0) {
      d.setDate(d.getDate() - offsetDays);
    }
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getMonthStartString = (monthOffset = 0) => {
    const d = new Date();
    if (monthOffset !== 0) {
      d.setMonth(d.getMonth() - monthOffset);
    }
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}-01`;
  };

  const getMonthEndString = (monthOffset = 0) => {
    const d = new Date();
    d.setDate(1);
    if (monthOffset !== 0) {
      d.setMonth(d.getMonth() - monthOffset);
    }
    const nextMonth = new Date(d);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    nextMonth.setDate(0);
    
    const year = nextMonth.getFullYear();
    const month = String(nextMonth.getMonth() + 1).padStart(2, '0');
    const day = String(nextMonth.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getSameDayPreviousMonthString = () => {
    const d = new Date();
    const todayDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    const maxDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const targetDay = Math.min(todayDay, maxDays);
    d.setDate(targetDay);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // State for date ranges
  // Period A defaults: Current month start to today
  const [startDateA, setStartDateA] = useState<string>(getMonthStartString(0));
  const [endDateA, setEndDateA] = useState<string>(getLocalDateString(0));

  // Period B defaults: Previous month start to previous month same day
  const [startDateB, setStartDateB] = useState<string>(getMonthStartString(1));
  const [endDateB, setEndDateB] = useState<string>(getSameDayPreviousMonthString());

  // Helper to get month name in Portuguese from date string YYYY-MM-DD
  const getMonthNameFromDate = (dateStr: string, compareDateStr?: string) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length >= 2) {
      const year = parts[0];
      const monthIndex = parseInt(parts[1], 10) - 1;
      const months = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
      ];
      const monthName = months[monthIndex] || '';
      if (compareDateStr) {
        const compareParts = compareDateStr.split('-');
        if (compareParts.length >= 1 && compareParts[0] !== year) {
          return `${monthName}/${year}`;
        }
      }
      return monthName;
    }
    return '';
  };

  // Dynamic Month Labels based on selected dates
  const labelMonthA = useMemo(() => getMonthNameFromDate(startDateA, startDateB) || 'A', [startDateA, startDateB]);
  const labelMonthB = useMemo(() => getMonthNameFromDate(startDateB, startDateA) || 'B', [startDateB, startDateA]);

  const formatCurrency = (val: number) => currencyFormatter.format(val);

  const formatDateLabel = (dateStr: string) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  // Map subcategory names to their categoryGroup ('SERVIÇOS' | 'PESSOAIS' | 'OUTROS')
  const subCategoryGroupMap = useMemo(() => {
    const map: Record<string, 'SERVIÇOS' | 'PESSOAIS' | 'OUTROS'> = {};
    subCategories.forEach(sub => {
      const name = sub.name.trim().toUpperCase();
      const type = sub.type || 'RECEITA';
      map[`${name}_${type}`] = sub.categoryGroup || 'SERVIÇOS';
      map[name] = sub.categoryGroup || 'SERVIÇOS';
    });
    return map;
  }, [subCategories]);

  // Derive active lists of subcategories by categoryGroup
  const servicosRevenueCats = useMemo(() => {
    const set = new Set<string>();
    subCategories
      .filter(s => (s.categoryGroup || 'SERVIÇOS') === 'SERVIÇOS' && (s.type || 'RECEITA') === 'RECEITA')
      .forEach(s => set.add(s.name.toUpperCase().trim()));
    services.forEach(srv => {
      srv.items?.forEach(it => {
        const name = it.name.toUpperCase().trim();
        if ((subCategoryGroupMap[`${name}_RECEITA`] || subCategoryGroupMap[name] || 'SERVIÇOS') === 'SERVIÇOS') {
          set.add(name);
        }
      });
    });
    return Array.from(set).sort();
  }, [subCategories, services, subCategoryGroupMap]);

  const servicosExpenseCats = useMemo(() => {
    const set = new Set<string>();
    subCategories
      .filter(s => (s.categoryGroup || 'SERVIÇOS') === 'SERVIÇOS' && (s.type || 'RECEITA') === 'GASTO')
      .forEach(s => set.add(s.name.toUpperCase().trim()));
    expenses.forEach(exp => {
      const name = (exp.category || '').toUpperCase().trim();
      if (!name) return;
      if ((subCategoryGroupMap[`${name}_GASTO`] || subCategoryGroupMap[name] || 'SERVIÇOS') === 'SERVIÇOS') {
        set.add(name);
      }
    });
    return Array.from(set).sort();
  }, [subCategories, expenses, subCategoryGroupMap]);

  const pessoaisExpenseCats = useMemo(() => {
    const set = new Set<string>();
    subCategories
      .filter(s => (s.categoryGroup || 'SERVIÇOS') === 'PESSOAIS' && (s.type || 'RECEITA') === 'GASTO')
      .forEach(s => set.add(s.name.toUpperCase().trim()));
    expenses.forEach(exp => {
      const name = (exp.category || '').toUpperCase().trim();
      if (!name) return;
      if ((subCategoryGroupMap[`${name}_GASTO`] || subCategoryGroupMap[name] || 'SERVIÇOS') === 'PESSOAIS') {
        set.add(name);
      }
    });
    return Array.from(set).sort();
  }, [subCategories, expenses, subCategoryGroupMap]);

  const outrosRevenueCats = useMemo(() => {
    const set = new Set<string>();
    subCategories
      .filter(s => (s.categoryGroup || 'SERVIÇOS') === 'OUTROS' && (s.type || 'RECEITA') === 'RECEITA')
      .forEach(s => set.add(s.name.toUpperCase().trim()));
    services.forEach(srv => {
      srv.items?.forEach(it => {
        const name = it.name.toUpperCase().trim();
        if ((subCategoryGroupMap[`${name}_RECEITA`] || subCategoryGroupMap[name] || 'SERVIÇOS') === 'OUTROS') {
          set.add(name);
        }
      });
    });
    return Array.from(set).sort();
  }, [subCategories, services, subCategoryGroupMap]);

  const outrosExpenseCats = useMemo(() => {
    const set = new Set<string>();
    subCategories
      .filter(s => (s.categoryGroup || 'SERVIÇOS') === 'OUTROS' && (s.type || 'RECEITA') === 'GASTO')
      .forEach(s => set.add(s.name.toUpperCase().trim()));
    expenses.forEach(exp => {
      const name = (exp.category || '').toUpperCase().trim();
      if (!name) return;
      if ((subCategoryGroupMap[`${name}_GASTO`] || subCategoryGroupMap[name] || 'SERVIÇOS') === 'OUTROS') {
        set.add(name);
      }
    });
    return Array.from(set).sort();
  }, [subCategories, expenses, subCategoryGroupMap]);

  // Helper to compute metrics for a single period (strictly PAID services as per user request)
  const computePeriodMetrics = (start: string, end: string) => {
    const filteredServices = services.filter(s => s.date >= start && s.date <= end && s.status === 'PAGO');
    const filteredExpenses = expenses.filter(e => e.date >= start && e.date <= end);

    // 1. Core revenues & expenses
    const totalRevenues = filteredServices.reduce((sum, s) => sum + s.totalValue, 0);
    const paidRevenues = totalRevenues; // All filteredServices are PAGO
    const pendingRevenues = 0;
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + e.value, 0);

    // 2. Group-based breakdowns using subCategoryGroupMap ('SERVIÇOS', 'PESSOAIS', 'OUTROS')
    let selectedPaidRevenues = 0; // SERVIÇOS Revenues
    let selectedExpenses = 0;     // SERVIÇOS Expenses
    let personalExpensesTotal = 0; // PESSOAIS Expenses
    let outrosRevenuesTotal = 0;  // OUTROS Revenues
    let outrosExpensesTotal = 0;  // OUTROS Expenses

    const selectedRevenueCatsPaidBreakdown: Record<string, number> = {};
    const selectedExpenseCatsBreakdown: Record<string, number> = {};
    const personalExpensesByCategory: Record<string, number> = {};
    const outrosRevenueCatsBreakdown: Record<string, number> = {};
    const outrosExpenseCatsBreakdown: Record<string, number> = {};

    filteredServices.forEach(srv => {
      if (srv.items) {
        srv.items.forEach(item => {
          const catName = (item.name || '').trim().toUpperCase();
          const group = subCategoryGroupMap[`${catName}_RECEITA`] || subCategoryGroupMap[catName] || 'SERVIÇOS';

          if (group === 'SERVIÇOS') {
            selectedPaidRevenues += item.value;
            selectedRevenueCatsPaidBreakdown[catName] = (selectedRevenueCatsPaidBreakdown[catName] || 0) + item.value;
          } else if (group === 'OUTROS') {
            outrosRevenuesTotal += item.value;
            outrosRevenueCatsBreakdown[catName] = (outrosRevenueCatsBreakdown[catName] || 0) + item.value;
          }
        });
      }
    });

    filteredExpenses.forEach(exp => {
      if (exp.category) {
        const catName = exp.category.trim().toUpperCase();
        const group = subCategoryGroupMap[`${catName}_GASTO`] || subCategoryGroupMap[catName] || 'SERVIÇOS';

          if (group === 'SERVIÇOS') {
            selectedExpenses += exp.value;
            selectedExpenseCatsBreakdown[catName] = (selectedExpenseCatsBreakdown[catName] || 0) + exp.value;
          } else if (group === 'PESSOAIS') {
            personalExpensesTotal += exp.value;
            personalExpensesByCategory[catName] = (personalExpensesByCategory[catName] || 0) + exp.value;
          } else if (group === 'OUTROS') {
            outrosExpensesTotal += exp.value;
            outrosExpenseCatsBreakdown[catName] = (outrosExpenseCatsBreakdown[catName] || 0) + exp.value;
          }
      }
    });

    // Net profit for Lucro Livre (SERVIÇOS)
    const netProfitRealized = selectedPaidRevenues - selectedExpenses;
    const netProfitTotal = netProfitRealized;

    // 3. Segmented payments (Pix vs Cash) for PAGO revenues
    const pixRevenues = filteredServices
      .filter(s => s.paymentMethod === 'PIX')
      .reduce((sum, s) => sum + s.totalValue, 0);
    const cashRevenues = filteredServices
      .filter(s => s.paymentMethod === 'DINHEIRO')
      .reduce((sum, s) => sum + s.totalValue, 0);

    // Segmented payments for Expenses
    const pixExpenses = filteredExpenses
      .filter(e => (e.paymentMethod || 'PIX') === 'PIX')
      .reduce((sum, e) => sum + e.value, 0);
    const cashExpenses = filteredExpenses
      .filter(e => (e.paymentMethod || 'PIX') === 'DINHEIRO')
      .reduce((sum, e) => sum + e.value, 0);

    // 4. Quantitative counts & totals for General Commission (Painel Geral)
    let honorarios = 0;
    let honorariosTotal = 0;
    let honorariosRevenda = 0;
    let honorariosRevendaTotal = 0;
    let placas = 0;
    let placasTotal = 0;
    let placasPedidas = 0;
    let placasPedidasTotal = 0;
    let suportePlacas = 0;
    let suportePlacasTotal = 0;
    let vistorias = 0;
    let vistoriasTotal = 0;
    let vistoriasPedidas = 0;
    let vistoriasPedidasTotal = 0;
    let retCrlve = 0;
    let retCrlveTotal = 0;
    let atpv = 0;
    let atpvTotal = 0;

    filteredServices.forEach(srv => {
      if (srv.items && srv.items.length > 0) {
        srv.items.forEach(item => {
          const name = (item.name || '').trim().toUpperCase();
          const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          const val = Number(item.value) || 0;
          
          if (normalized === "HONORARIO REVENDA" || normalized.startsWith("HONORARIO REVENDA") || normalized.includes("REVENDA")) {
            honorariosRevenda++;
            honorariosRevendaTotal += val;
          } else if (normalized === "HONORARIO" || normalized === "HONORARIOS" || normalized.startsWith("HONORARIO")) {
            honorarios++;
            honorariosTotal += val;
          } else if (normalized === "SUPORTE DE PLACAS" || normalized === "SUPORTE DE PLACA" || normalized.startsWith("SUPORTE DE PLACA") || (normalized.includes("SUPORTE") && normalized.includes("PLACA"))) {
            suportePlacas++;
            suportePlacasTotal += val;
          } else if (normalized === "PLACA" || normalized === "PLACAS" || normalized.startsWith("PLACA")) {
            placas++;
            placasTotal += val;
          } else if (normalized === "VISTORIA" || normalized === "VISTORIAS" || normalized.startsWith("VISTORIA")) {
            vistorias++;
            vistoriasTotal += val;
          } else if (normalized.includes("CRLV")) {
            retCrlve++;
            retCrlveTotal += val;
          } else if (normalized === "ATPV-E" || normalized === "ATPV" || normalized.includes("ATPV")) {
            atpv++;
            atpvTotal += val;
          }
        });
      }
    });

    // Placas Pedidas e Vistorias Pedidas (SAÍDAS - categorias PLACA e VISTORIA)
    filteredExpenses.forEach(exp => {
      const cat = (exp.category || '').trim().toUpperCase();
      const normalizedCat = cat.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const isCatPlaca = normalizedCat === "PLACA" || normalizedCat === "PLACAS" || normalizedCat.startsWith("PLACA");
      const isCatVistoria = normalizedCat === "VISTORIA" || normalizedCat === "VISTORIAS" || normalizedCat.startsWith("VISTORIA");

      if (isCatPlaca) {
        if (exp.items && exp.items.length > 0) {
          exp.items.forEach(item => {
            placasPedidas++;
            placasPedidasTotal += Number(item.value) || 0;
          });
        } else {
          placasPedidas++;
          placasPedidasTotal += Number(exp.value) || 0;
        }
      }

      if (isCatVistoria) {
        if (exp.items && exp.items.length > 0) {
          exp.items.forEach(item => {
            vistoriasPedidas++;
            vistoriasPedidasTotal += Number(item.value) || 0;
          });
        } else {
          vistoriasPedidas++;
          vistoriasPedidasTotal += Number(exp.value) || 0;
        }
      }

      if (exp.items && exp.items.length > 0) {
        exp.items.forEach(item => {
          const name = (item.name || '').trim().toUpperCase();
          const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (!isCatPlaca && (normalized === "PLACA" || normalized === "PLACAS" || normalized.startsWith("PLACA"))) {
            placasPedidas++;
            placasPedidasTotal += Number(item.value) || 0;
          } else if (!isCatVistoria && (normalized === "VISTORIA" || normalized === "VISTORIAS" || normalized.startsWith("VISTORIA"))) {
            vistoriasPedidas++;
            vistoriasPedidasTotal += Number(item.value) || 0;
          }
        });
      }
    });

    const quantitativeAverages = {
      honorarios: honorarios > 0 ? (honorariosTotal - honorarios * 10) / honorarios : 0,
      honorariosRevenda: honorariosRevenda > 0 ? honorariosRevendaTotal / honorariosRevenda : 0,
      placas: placas > 0 ? placasTotal / placas : 0,
      placasPedidas: placasPedidas > 0 ? placasPedidasTotal / placasPedidas : 0,
      suportePlacas: suportePlacas > 0 ? suportePlacasTotal / suportePlacas : 0,
      vistorias: vistorias > 0 ? vistoriasTotal / vistorias : 0,
      vistoriasPedidas: vistoriasPedidas > 0 ? vistoriasPedidasTotal / vistoriasPedidas : 0,
      retCrlve: retCrlve > 0 ? retCrlveTotal / retCrlve : 0,
      atpv: atpv > 0 ? (atpvTotal - atpv * 10) / atpv : 0
    };

    const quantitativeTotals = {
      honorarios: honorariosTotal,
      honorariosRevenda: honorariosRevendaTotal,
      placas: placasTotal,
      placasPedidas: placasPedidasTotal,
      suportePlacas: suportePlacasTotal,
      vistorias: vistoriasTotal,
      vistoriasPedidas: vistoriasPedidasTotal,
      retCrlve: retCrlveTotal,
      atpv: atpvTotal
    };

    // General commission calculations (Painel Geral: todos os usuários):
    // 2.5% em 2026 e 3% a partir de 2027
    const periodYear = parseInt((start || '').substring(0, 4) || (end || '').substring(0, 4), 10) || 2026;
    const periodCommissionRate = periodYear >= 2027 ? 0.03 : 0.025;
    const periodCommissionRateLabel = periodCommissionRate === 0.03 ? '3%' : '2,5%';

    const termosCostGeral = honorarios * 10;
    const honorariosBaseGeral = Math.max(0, honorariosTotal - termosCostGeral);
    const comissaoGeralHonorarios = honorarios > 0 ? honorariosBaseGeral * periodCommissionRate : 0;
    const comissaoGeralRetCrlve = retCrlve > 0 ? retCrlveTotal * periodCommissionRate : 0;
    const comissaoGeralTotal = comissaoGeralHonorarios + comissaoGeralRetCrlve;

    // 5. Revenue and Expense Categories sums
    const revenuesByCategory: Record<string, number> = {};
    filteredServices.forEach(s => {
      if (s.items && s.items.length > 0) {
        s.items.forEach(item => {
          const catName = item.name.trim().toUpperCase() || 'OUTROS';
          revenuesByCategory[catName] = (revenuesByCategory[catName] || 0) + item.value;
        });
      }
    });

    const expensesByCategory: Record<string, number> = {};
    filteredExpenses.forEach(e => {
      const catName = e.category.trim().toUpperCase() || 'OUTROS';
      expensesByCategory[catName] = (expensesByCategory[catName] || 0) + e.value;
    });

    // 6. Metrics exclusively for operator Dinho (services launched by him)
    const dinhoServices = filteredServices.filter(s => (s.operator || '').toLowerCase().includes('dinho'));
    const dinhoTotalValue = dinhoServices.reduce((sum, s) => sum + s.totalValue, 0);
    const dinhoServicesCount = dinhoServices.length;

    const dinhoCashServices = dinhoServices.filter(s => s.paymentMethod === 'DINHEIRO');
    const dinhoCashTotal = dinhoCashServices.reduce((sum, s) => sum + s.totalValue, 0);
    const dinhoCashCount = dinhoCashServices.length;

    const dinhoPixServices = dinhoServices.filter(s => s.paymentMethod === 'PIX');
    const dinhoPixTotal = dinhoPixServices.reduce((sum, s) => sum + s.totalValue, 0);
    const dinhoPixCount = dinhoPixServices.length;

    // Subcategories exclusively launched by Dinho:
    let dinhoHonorariosCount = 0;
    let dinhoHonorariosTotal = 0;
    let dinhoHonorariosCashCount = 0;
    let dinhoHonorariosCashValue = 0;

    let dinhoHonorariosRevendaCount = 0;
    let dinhoHonorariosRevendaTotal = 0;
    let dinhoHonorariosRevendaCashCount = 0;
    let dinhoHonorariosRevendaCashValue = 0;

    let dinhoRetCrlveCount = 0;
    let dinhoRetCrlveTotal = 0;
    let dinhoRetCrlveCashCount = 0;
    let dinhoRetCrlveCashValue = 0;

    let dinhoPlacasCount = 0;
    let dinhoPlacasTotal = 0;
    let dinhoPlacasCashCount = 0;
    let dinhoPlacasCashValue = 0;

    let dinhoAtpvCount = 0;
    let dinhoAtpvTotal = 0;
    let dinhoAtpvCashCount = 0;
    let dinhoAtpvCashValue = 0;

    let dinhoOutrosCount = 0;
    let dinhoOutrosTotal = 0;
    let dinhoOutrosCashCount = 0;
    let dinhoOutrosCashValue = 0;

    const dinhoCategoriesMap: Record<string, {
      count: number;
      total: number;
      cashCount: number;
      cashValue: number;
      pixCount: number;
      pixValue: number;
    }> = {};

    dinhoServices.forEach(srv => {
      const isCash = srv.paymentMethod === 'DINHEIRO';
      const isPix = srv.paymentMethod === 'PIX';

      if (srv.items && srv.items.length > 0) {
        srv.items.forEach(item => {
          const rawName = (item.name || '').trim().toUpperCase();
          const val = Number(item.value) || 0;

          if (rawName) {
            if (!dinhoCategoriesMap[rawName]) {
              dinhoCategoriesMap[rawName] = { count: 0, total: 0, cashCount: 0, cashValue: 0, pixCount: 0, pixValue: 0 };
            }
            dinhoCategoriesMap[rawName].count++;
            dinhoCategoriesMap[rawName].total += val;
            if (isCash) {
              dinhoCategoriesMap[rawName].cashCount++;
              dinhoCategoriesMap[rawName].cashValue += val;
            }
            if (isPix) {
              dinhoCategoriesMap[rawName].pixCount++;
              dinhoCategoriesMap[rawName].pixValue += val;
            }
          }

          const normalized = rawName.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

          if (normalized === "HONORARIO REVENDA" || normalized.startsWith("HONORARIO REVENDA") || normalized.includes("REVENDA")) {
            dinhoHonorariosRevendaCount++;
            dinhoHonorariosRevendaTotal += val;
            if (isCash) {
              dinhoHonorariosRevendaCashCount++;
              dinhoHonorariosRevendaCashValue += val;
            }
          } else if (normalized === "HONORARIO" || normalized === "HONORARIOS" || normalized.startsWith("HONORARIO")) {
            dinhoHonorariosCount++;
            dinhoHonorariosTotal += val;
            if (isCash) {
              dinhoHonorariosCashCount++;
              dinhoHonorariosCashValue += val;
            }
          } else if (normalized === "PLACA" || normalized === "PLACAS" || normalized.startsWith("PLACA")) {
            dinhoPlacasCount++;
            dinhoPlacasTotal += val;
            if (isCash) {
              dinhoPlacasCashCount++;
              dinhoPlacasCashValue += val;
            }
          } else if (normalized.includes("CRLV")) {
            dinhoRetCrlveCount++;
            dinhoRetCrlveTotal += val;
            if (isCash) {
              dinhoRetCrlveCashCount++;
              dinhoRetCrlveCashValue += val;
            }
          } else if (normalized === "ATPV-E" || normalized === "ATPV E" || normalized === "ATPVE" || normalized.includes("ATPV")) {
            dinhoAtpvCount++;
            dinhoAtpvTotal += val;
            if (isCash) {
              dinhoAtpvCashCount++;
              dinhoAtpvCashValue += val;
            }
          } else {
            dinhoOutrosCount++;
            dinhoOutrosTotal += val;
            if (isCash) {
              dinhoOutrosCashCount++;
              dinhoOutrosCashValue += val;
            }
          }
        });
      }
    });

    // Commission calculations for Dinho's launches:
    // 2.5% em 2026 e 3% a partir de 2027
    const dinhoHonorariosTermosCost = dinhoHonorariosCount * 10;
    const dinhoHonorariosBase = Math.max(0, dinhoHonorariosTotal - dinhoHonorariosTermosCost);
    const dinhoHonorariosAvg = dinhoHonorariosCount > 0 ? dinhoHonorariosBase / dinhoHonorariosCount : 0;
    const dinhoComissaoHonorarios = dinhoHonorariosCount > 0 ? dinhoHonorariosBase * periodCommissionRate : 0;

    const dinhoHonorariosRevendaAvg = dinhoHonorariosRevendaCount > 0 ? dinhoHonorariosRevendaTotal / dinhoHonorariosRevendaCount : 0;

    const dinhoRetCrlveAvg = dinhoRetCrlveCount > 0 ? dinhoRetCrlveTotal / dinhoRetCrlveCount : 0;
    const dinhoComissaoRetCrlve = dinhoRetCrlveCount > 0 ? dinhoRetCrlveTotal * periodCommissionRate : 0;

    const dinhoPlacasAvg = dinhoPlacasCount > 0 ? dinhoPlacasTotal / dinhoPlacasCount : 0;
    const dinhoAtpvTermosCost = dinhoAtpvCount * 10;
    const dinhoAtpvAvg = dinhoAtpvCount > 0 ? Math.max(0, dinhoAtpvTotal - dinhoAtpvTermosCost) / dinhoAtpvCount : 0;

    const dinhoComissaoTotal = dinhoComissaoHonorarios + dinhoComissaoRetCrlve;

    return {
      totalRevenues,
      paidRevenues,
      pendingRevenues,
      totalExpenses,
      netProfitRealized,
      netProfitTotal,
      pixRevenues,
      cashRevenues,
      pixExpenses,
      cashExpenses,
      quantitatives: { honorarios, honorariosRevenda, placas, placasPedidas, suportePlacas, vistorias, vistoriasPedidas, retCrlve, atpv },
      quantitativeAverages,
      quantitativeTotals,
      comissaoGeral: {
        rateLabel: periodCommissionRateLabel,
        rate: periodCommissionRate,
        honorariosCount: honorarios,
        honorariosTotal,
        honorariosTermosCost: termosCostGeral,
        honorariosBase: honorariosBaseGeral,
        comissaoHonorarios: comissaoGeralHonorarios,
        retCrlveCount: retCrlve,
        retCrlveTotal,
        comissaoRetCrlve: comissaoGeralRetCrlve,
        totalComissao: comissaoGeralTotal
      },
      revenuesByCategory,
      expensesByCategory,
      rawServicesCount: filteredServices.length,
      rawExpensesCount: filteredExpenses.length,
      personalExpensesTotal,
      personalExpensesByCategory,
      selectedRevenueCatsPaidBreakdown,
      selectedExpenseCatsBreakdown,
      selectedPaidRevenues,
      selectedTotalRevenues: selectedPaidRevenues,
      selectedExpenses,
      outrosRevenuesTotal,
      outrosExpensesTotal,
      outrosBalance: outrosRevenuesTotal - outrosExpensesTotal,
      outrosRevenueCatsBreakdown,
      outrosExpenseCatsBreakdown,
      dinho: {
        totalValue: dinhoTotalValue,
        servicesCount: dinhoServicesCount,
        cashTotal: dinhoCashTotal,
        cashCount: dinhoCashCount,
        pixTotal: dinhoPixTotal,
        pixCount: dinhoPixCount,
        // Honorários
        honorariosCount: dinhoHonorariosCount,
        honorariosValue: dinhoHonorariosTotal,
        honorariosCashCount: dinhoHonorariosCashCount,
        honorariosCashValue: dinhoHonorariosCashValue,
        honorariosTermosCost: dinhoHonorariosTermosCost,
        honorariosAvg: dinhoHonorariosAvg,
        comissaoHonorarios: dinhoComissaoHonorarios,
        // Honorários Revenda
        honorariosRevendaCount: dinhoHonorariosRevendaCount,
        honorariosRevendaValue: dinhoHonorariosRevendaTotal,
        honorariosRevendaCashCount: dinhoHonorariosRevendaCashCount,
        honorariosRevendaCashValue: dinhoHonorariosRevendaCashValue,
        honorariosRevendaAvg: dinhoHonorariosRevendaAvg,
        // Ret. CRLV-E
        retCrlveCount: dinhoRetCrlveCount,
        retCrlveValue: dinhoRetCrlveTotal,
        retCrlveCashCount: dinhoRetCrlveCashCount,
        retCrlveCashValue: dinhoRetCrlveCashValue,
        retCrlveAvg: dinhoRetCrlveAvg,
        comissaoRetCrlve: dinhoComissaoRetCrlve,
        // Placas
        placasCount: dinhoPlacasCount,
        placasValue: dinhoPlacasTotal,
        placasCashCount: dinhoPlacasCashCount,
        placasCashValue: dinhoPlacasCashValue,
        placasAvg: dinhoPlacasAvg,
        // ATPV-E
        atpvCount: dinhoAtpvCount,
        atpvValue: dinhoAtpvTotal,
        atpvCashCount: dinhoAtpvCashCount,
        atpvCashValue: dinhoAtpvCashValue,
        atpvTermosCost: dinhoAtpvTermosCost,
        atpvAvg: dinhoAtpvAvg,
        // Outros
        outrosCount: dinhoOutrosCount,
        outrosValue: dinhoOutrosTotal,
        outrosCashCount: dinhoOutrosCashCount,
        outrosCashValue: dinhoOutrosCashValue,
        // Comissões
        comissaoTotal: dinhoComissaoTotal,
        // Detailed map of all categories launched by Dinho
        categoriesMap: dinhoCategoriesMap
      }
    };
  };

  // Compute metrics for both periods
  const metricsA = useMemo(() => computePeriodMetrics(startDateA, endDateA), [startDateA, endDateA, services, expenses, subCategoryGroupMap]);
  const metricsB = useMemo(() => computePeriodMetrics(startDateB, endDateB), [startDateB, endDateB, services, expenses, subCategoryGroupMap]);

  // Helper to calculate percentage variance
  const getVariance = (valA: number, valB: number) => {
    const diff = valA - valB;
    if (valB === 0) {
      return { diff, pct: valA > 0 ? 100 : valA < 0 ? -100 : 0 };
    }
    const pct = (diff / valB) * 100;
    return { diff, pct };
  };

  // List of all category comparisons
  const revenueCategoriesComparison = useMemo(() => {
    const allCats = new Set([...Object.keys(metricsA.revenuesByCategory), ...Object.keys(metricsB.revenuesByCategory)]);
    return Array.from(allCats).map(cat => {
      const valA = metricsA.revenuesByCategory[cat] || 0;
      const valB = metricsB.revenuesByCategory[cat] || 0;
      const { diff, pct } = getVariance(valA, valB);
      return { category: cat, valA, valB, diff, pct };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA, metricsB]);

  // Comparativo de itens lançados exclusivamente pelo Operador Dinho (modelo idêntico ao comparativo de receitas por item)
  const dinhoItemsComparison = useMemo(() => {
    const mapA = metricsA.dinho.categoriesMap || {};
    const mapB = metricsB.dinho.categoriesMap || {};
    const allNames = new Set([
      ...Object.keys(mapA),
      ...Object.keys(mapB)
    ]);

    return Array.from(allNames).map(name => {
      const dataA = mapA[name] || { count: 0, total: 0, cashCount: 0, cashValue: 0, pixCount: 0, pixValue: 0 };
      const dataB = mapB[name] || { count: 0, total: 0, cashCount: 0, cashValue: 0, pixCount: 0, pixValue: 0 };

      const { diff: diffVal, pct: pctVal } = getVariance(dataA.total, dataB.total);
      const diffCount = dataA.count - dataB.count;
      const { diff: diffCash, pct: pctCash } = getVariance(dataA.cashValue, dataB.cashValue);

      // Check if this item qualifies for Dinho commission (Honorários or Ret. CRLV-E)
      const norm = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
      let comissaoA: number | null = null;
      let comissaoB: number | null = null;

      const rateA = metricsA.comissaoGeral.rate;
      const rateB = metricsB.comissaoGeral.rate;

      if ((norm === "HONORARIO" || norm === "HONORARIOS" || norm.startsWith("HONORARIO")) && !norm.includes("REVENDA")) {
        const baseA = Math.max(0, dataA.total - dataA.count * 10);
        const baseB = Math.max(0, dataB.total - dataB.count * 10);
        comissaoA = dataA.count > 0 ? baseA * rateA : 0;
        comissaoB = dataB.count > 0 ? baseB * rateB : 0;
      } else if (norm.includes("CRLV")) {
        comissaoA = dataA.count > 0 ? dataA.total * rateA : 0;
        comissaoB = dataB.count > 0 ? dataB.total * rateB : 0;
      }

      const comDiff = (comissaoA !== null && comissaoB !== null) ? getVariance(comissaoA, comissaoB) : null;

      return {
        name,
        valA: dataA.total,
        valB: dataB.total,
        countA: dataA.count,
        countB: dataB.count,
        diffCount,
        cashValA: dataA.cashValue,
        cashValB: dataB.cashValue,
        cashCountA: dataA.cashCount,
        cashCountB: dataB.cashCount,
        diffCash,
        pctCash,
        pixValA: dataA.pixValue,
        pixValB: dataB.pixValue,
        pixCountA: dataA.pixCount,
        pixCountB: dataB.pixCount,
        diffVal,
        pctVal,
        comissaoA,
        comissaoB,
        comDiff
      };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA.dinho, metricsB.dinho]);

  const expenseCategoriesComparison = useMemo(() => {
    const allCats = new Set([...Object.keys(metricsA.expensesByCategory), ...Object.keys(metricsB.expensesByCategory)]);
    return Array.from(allCats).map(cat => {
      const valA = metricsA.expensesByCategory[cat] || 0;
      const valB = metricsB.expensesByCategory[cat] || 0;
      const { diff, pct } = getVariance(valA, valB);
      return { category: cat, valA, valB, diff, pct };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA, metricsB]);

  const personalExpenseCategoriesComparison = useMemo(() => {
    const allCats = new Set([...pessoaisExpenseCats, ...Object.keys(metricsA.personalExpensesByCategory), ...Object.keys(metricsB.personalExpensesByCategory)]);
    return Array.from(allCats).map(cat => {
      const valA = metricsA.personalExpensesByCategory[cat] || 0;
      const valB = metricsB.personalExpensesByCategory[cat] || 0;
      const { diff, pct } = getVariance(valA, valB);
      return { category: cat, valA, valB, diff, pct };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA, metricsB, pessoaisExpenseCats]);

  const outrosRevenuesComparison = useMemo(() => {
    const allCats = new Set([...outrosRevenueCats, ...Object.keys(metricsA.outrosRevenueCatsBreakdown), ...Object.keys(metricsB.outrosRevenueCatsBreakdown)]);
    return Array.from(allCats).map(cat => {
      const valA = metricsA.outrosRevenueCatsBreakdown[cat] || 0;
      const valB = metricsB.outrosRevenueCatsBreakdown[cat] || 0;
      const { diff, pct } = getVariance(valA, valB);
      return { category: cat, valA, valB, diff, pct };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA, metricsB, outrosRevenueCats]);

  const outrosExpensesComparison = useMemo(() => {
    const allCats = new Set([...outrosExpenseCats, ...Object.keys(metricsA.outrosExpenseCatsBreakdown), ...Object.keys(metricsB.outrosExpenseCatsBreakdown)]);
    return Array.from(allCats).map(cat => {
      const valA = metricsA.outrosExpenseCatsBreakdown[cat] || 0;
      const valB = metricsB.outrosExpenseCatsBreakdown[cat] || 0;
      const { diff, pct } = getVariance(valA, valB);
      return { category: cat, valA, valB, diff, pct };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA, metricsB, outrosExpenseCats]);

  const lucroLivreRevenuesComparison = useMemo(() => {
    const allCats = new Set([...servicosRevenueCats, ...Object.keys(metricsA.selectedRevenueCatsPaidBreakdown), ...Object.keys(metricsB.selectedRevenueCatsPaidBreakdown)]);
    return Array.from(allCats).map(cat => {
      const valA = metricsA.selectedRevenueCatsPaidBreakdown[cat] || 0;
      const valB = metricsB.selectedRevenueCatsPaidBreakdown[cat] || 0;
      const { diff, pct } = getVariance(valA, valB);
      return { category: cat, valA, valB, diff, pct };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA, metricsB, servicosRevenueCats]);

  const lucroLivreExpensesComparison = useMemo(() => {
    const allCats = new Set([...servicosExpenseCats, ...Object.keys(metricsA.selectedExpenseCatsBreakdown), ...Object.keys(metricsB.selectedExpenseCatsBreakdown)]);
    return Array.from(allCats).map(cat => {
      const valA = metricsA.selectedExpenseCatsBreakdown[cat] || 0;
      const valB = metricsB.selectedExpenseCatsBreakdown[cat] || 0;
      const { diff, pct } = getVariance(valA, valB);
      return { category: cat, valA, valB, diff, pct };
    }).sort((a, b) => b.valA - a.valA);
  }, [metricsA, metricsB, servicosExpenseCats]);  // Generate Portuguese descriptive textual analysis
  const textualAnalysis = useMemo(() => {
    const lucroLivreA = metricsA.selectedPaidRevenues - metricsA.selectedExpenses;
    const lucroLivreB = metricsB.selectedPaidRevenues - metricsB.selectedExpenses;
    const profitVar = getVariance(lucroLivreA, lucroLivreB);
    const revVar = getVariance(metricsA.paidRevenues, metricsB.paidRevenues);
    const expVar = getVariance(metricsA.totalExpenses, metricsB.totalExpenses);

    // Finding top revenue category growth
    const topRevGrowth = [...revenueCategoriesComparison]
      .filter(c => c.diff > 0)
      .sort((a, b) => b.diff - a.diff)[0];

    const topRevShrink = [...revenueCategoriesComparison]
      .filter(c => c.diff < 0)
      .sort((a, b) => a.diff - b.diff)[0];

    // Finding top expense category increase
    const topExpGrowth = [...expenseCategoriesComparison]
      .filter(c => c.diff > 0)
      .sort((a, b) => b.diff - a.diff)[0];

    let summaryText = "";
    summaryText += `No primeiro período selecionado (${formatDateLabel(startDateA)} até ${formatDateLabel(endDateA)} - ${labelMonthA}), as receitas totais lançadas foram de ${formatCurrency(metricsA.totalRevenues)} e as despesas totais somaram ${formatCurrency(metricsA.totalExpenses)}. Considerando apenas as categorias configuradas para o Lucro Livre no painel geral, obtivemos no Período "${labelMonthA}" um total de ${formatCurrency(lucroLivreA)} de Lucro Livre. `;
    
    summaryText += `Em comparação, no segundo período selecionado (${formatDateLabel(startDateB)} até ${formatDateLabel(endDateB)} - ${labelMonthB}), as receitas totais foram de ${formatCurrency(metricsB.totalRevenues)} e as despesas foram de ${formatCurrency(metricsB.totalExpenses)}, gerando em ${labelMonthB} um Lucro Livre de ${formatCurrency(lucroLivreB)}. `;

    if (profitVar.diff > 0) {
      summaryText += `Dessa forma, o período de ${labelMonthA} obteve um Lucro Livre ${formatCurrency(profitVar.diff)} maior (+${profitVar.pct.toFixed(1)}%) em relação a ${labelMonthB}, com base na seleção de categorias ativas. `;
    } else if (profitVar.diff < 0) {
      summaryText += `Dessa forma, o período de ${labelMonthA} obteve um Lucro Livre ${formatCurrency(Math.abs(profitVar.diff))} menor (${profitVar.pct.toFixed(1)}%) em relação a ${labelMonthB}, com base na seleção de categorias ativas. `;
    } else {
      summaryText += `Os dois períodos apresentaram lucros livres equivalentes com base nas categorias selecionadas no painel principal. `;
    }

    // Category insights
    if (topRevGrowth || topRevShrink) {
      summaryText += `\n\n**Análise de Categorias de Entrada**: `;
      if (topRevGrowth) {
        summaryText += `Tivemos um aumento relevante na categoria de receita "${topRevGrowth.category}", que gerou ${formatCurrency(topRevGrowth.diff)} a mais no Período "${labelMonthA}". `;
      }
      if (topRevShrink) {
        summaryText += `Em contrapartida, tivemos um desempenho menor na categoria "${topRevShrink.category}", registrando uma redução de ${formatCurrency(Math.abs(topRevShrink.diff))} no volume financeiro total. `;
      }
    }

    if (topExpGrowth) {
      summaryText += `\n\n**Análise de Gastos/Saídas**: O principal aumento de despesas de um período ao outro ocorreu na categoria "${topExpGrowth.category}", com uma alta de ${formatCurrency(topExpGrowth.diff)} (+${topExpGrowth.pct.toFixed(1)}%). `;
    }

    // Quantitative metrics text
    summaryText += `\n\n**Análise Quantitativa**: `;
    summaryText += `No período de ${formatDateLabel(startDateA)} até ${formatDateLabel(endDateA)} (${labelMonthA}), registramos o lançamento de ${metricsA.quantitatives.honorarios} Honorários (contra ${metricsB.quantitatives.honorarios} em ${labelMonthB}), ${metricsA.quantitatives.placas} Placas (contra ${metricsB.quantitatives.placas}), ${metricsA.quantitatives.placasPedidas} Placas Pedidas (contra ${metricsB.quantitatives.placasPedidas}), ${metricsA.quantitatives.suportePlacas} Suportes de Placas (contra ${metricsB.quantitatives.suportePlacas}), ${metricsA.quantitatives.vistorias} Vistorias (contra ${metricsB.quantitatives.vistorias}), ${metricsA.quantitatives.vistoriasPedidas} Vistorias Pedidas (contra ${metricsB.quantitatives.vistoriasPedidas}), ${metricsA.quantitatives.honorariosRevenda} Honorários de Revenda (contra ${metricsB.quantitatives.honorariosRevenda}), ${metricsA.quantitatives.retCrlve} Retiradas de CRLV-E (contra ${metricsB.quantitatives.retCrlve}) e ${metricsA.quantitatives.atpv} ATPV-E (contra ${metricsB.quantitatives.atpv} em ${labelMonthB}). `;

    // Payment methods
    const pixVar = getVariance(metricsA.pixRevenues, metricsB.pixRevenues);
    summaryText += `Adicionalmente, os recebimentos via PIX foram de ${formatCurrency(metricsA.pixRevenues)} (${labelMonthA}) contra ${formatCurrency(metricsB.pixRevenues)} (${labelMonthB}), indicando uma variação de ${pixVar.diff >= 0 ? '+' : ''}${pixVar.pct.toFixed(1)}% nesta modalidade de pagamento.`;

    // Personal expenses insight
    if (pessoaisExpenseCats.length > 0 || metricsA.personalExpensesTotal > 0 || metricsB.personalExpensesTotal > 0) {
      const personalVar = getVariance(metricsA.personalExpensesTotal, metricsB.personalExpensesTotal);
      summaryText += `\n\n**Análise de Gastos Pessoais**: `;
      summaryText += `Os gastos de caráter pessoal nas categorias selecionadas totalizaram ${formatCurrency(metricsA.personalExpensesTotal)} em ${labelMonthA}, comparado com ${formatCurrency(metricsB.personalExpensesTotal)} em ${labelMonthB}. `;
      if (personalVar.diff > 0) {
        summaryText += `Isso representa um aumento de ${formatCurrency(personalVar.diff)} (+${personalVar.pct.toFixed(1)}%) nas despesas pessoais do primeiro período em relação ao segundo. `;
      } else if (personalVar.diff < 0) {
        summaryText += `Isso representa uma redução de ${formatCurrency(Math.abs(personalVar.diff))} (${personalVar.pct.toFixed(1)}%) nas despesas pessoais do primeiro período em relação ao segundo. `;
      } else {
        summaryText += `As despesas pessoais mantiveram-se estáveis e idênticas em ambos os períodos. `;
      }
    }

    // Movimentações Outros insight
    if (outrosRevenueCats.length > 0 || outrosExpenseCats.length > 0 || metricsA.outrosRevenuesTotal > 0 || metricsA.outrosExpensesTotal > 0 || metricsB.outrosRevenuesTotal > 0 || metricsB.outrosExpensesTotal > 0) {
      const saldoOutrosA = metricsA.outrosBalance;
      const saldoOutrosB = metricsB.outrosBalance;
      const outrosVar = getVariance(saldoOutrosA, saldoOutrosB);
      summaryText += `\n\n**Análise de Movimentações Outros**: `;
      summaryText += `Nas categorias cadastradas como "Outros", o período "${labelMonthA}" registrou ${formatCurrency(metricsA.outrosRevenuesTotal)} em entradas e ${formatCurrency(metricsA.outrosExpensesTotal)} em saídas (saldo líquido de ${formatCurrency(saldoOutrosA)}). Já no período "${labelMonthB}", foram ${formatCurrency(metricsB.outrosRevenuesTotal)} em entradas e ${formatCurrency(metricsB.outrosExpensesTotal)} em saídas (saldo líquido de ${formatCurrency(saldoOutrosB)}). `;
      if (outrosVar.diff > 0) {
        summaryText += `O saldo líquido da categoria Outros foi ${formatCurrency(outrosVar.diff)} maior (+${outrosVar.pct.toFixed(1)}%) em "${labelMonthA}" na comparação com "${labelMonthB}".`;
      } else if (outrosVar.diff < 0) {
        summaryText += `O saldo líquido da categoria Outros foi ${formatCurrency(Math.abs(outrosVar.diff))} menor (${outrosVar.pct.toFixed(1)}%) em "${labelMonthA}" na comparação com "${labelMonthB}".`;
      } else {
        summaryText += `O saldo líquido da categoria Outros foi equivalente em ambos os períodos.`;
      }
    }

    // Sobra insight (Lucro Livre - Gastos Pessoais)
    const sobraA = lucroLivreA - metricsA.personalExpensesTotal;
    const sobraB = lucroLivreB - metricsB.personalExpensesTotal;
    const sobraVar = getVariance(sobraA, sobraB);
    summaryText += `\n\n**Análise da Sobra Comparativa**: `;
    summaryText += `Ao subtrair os Gastos Pessoais do Lucro Livre, a Sobra do período "${labelMonthA}" foi de ${formatCurrency(sobraA)} e no período "${labelMonthB}" foi de ${formatCurrency(sobraB)}. `;
    if (sobraVar.diff > 0) {
      summaryText += `Houve um saldo de sobra ${formatCurrency(sobraVar.diff)} maior (+${sobraVar.pct.toFixed(1)}%) em "${labelMonthA}" em comparação a "${labelMonthB}".`;
    } else if (sobraVar.diff < 0) {
      summaryText += `Houve um saldo de sobra ${formatCurrency(Math.abs(sobraVar.diff))} menor (${sobraVar.pct.toFixed(1)}%) em "${labelMonthA}" em comparação a "${labelMonthB}".`;
    } else {
      summaryText += `A sobra final foi equivalente em ambos os períodos.`;
    }

    // Comissão Geral insight (Painel Geral - Todos os Usuários)
    const comissaoVar = getVariance(metricsA.comissaoGeral.totalComissao, metricsB.comissaoGeral.totalComissao);
    summaryText += `\n\n**Comissão Geral (Painel Geral - Todos os Usuários)**: `;
    summaryText += `Com base nos lançamentos gerais de todos os operadores (conforme apurado no Painel Geral), a comissão total apurada no período "${labelMonthA}" foi de ${formatCurrency(metricsA.comissaoGeral.totalComissao)} (sendo ${formatCurrency(metricsA.comissaoGeral.comissaoHonorarios)} de Honorários e ${formatCurrency(metricsA.comissaoGeral.comissaoRetCrlve)} de Ret. CRLV-E) contra ${formatCurrency(metricsB.comissaoGeral.totalComissao)} no período "${labelMonthB}" (sendo ${formatCurrency(metricsB.comissaoGeral.comissaoHonorarios)} de Honorários e ${formatCurrency(metricsB.comissaoGeral.comissaoRetCrlve)} de Ret. CRLV-E). `;
    if (comissaoVar.diff > 0) {
      summaryText += `Houve um acréscimo de ${formatCurrency(comissaoVar.diff)} (+${comissaoVar.pct.toFixed(1)}%) na comissão geral em "${labelMonthA}" na comparação com "${labelMonthB}". `;
    } else if (comissaoVar.diff < 0) {
      summaryText += `Houve uma redução de ${formatCurrency(Math.abs(comissaoVar.diff))} (${comissaoVar.pct.toFixed(1)}%) na comissão geral em "${labelMonthA}" na comparação com "${labelMonthB}". `;
    } else {
      summaryText += `A comissão geral gerada foi equivalente em ambos os períodos. `;
    }
    summaryText += `Em dinheiro (espécie), os lançamentos do operador Dinho totalizaram ${formatCurrency(metricsA.dinho.cashTotal)} (${metricsA.dinho.cashCount} serviços) em "${labelMonthA}" contra ${formatCurrency(metricsB.dinho.cashTotal)} (${metricsB.dinho.cashCount} serviços) em "${labelMonthB}".`;

    return summaryText;
  }, [metricsA, metricsB, revenueCategoriesComparison, expenseCategoriesComparison, startDateA, endDateA, startDateB, endDateB, pessoaisExpenseCats, outrosRevenueCats, outrosExpenseCats, servicosRevenueCats, servicosExpenseCats, labelMonthA, labelMonthB]);

  // Handle printing
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-8 animate-fadeIn text-slate-100">
      
      {/* Date Selectors Row */}
      <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Calendar size={18} className="text-emerald-400" />
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">Definição dos Períodos para Comparação</h2>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Period A */}
          <div className="space-y-4 p-4 bg-[#0F1115] rounded-xl border border-slate-850/60">
            <span className="text-[10px] font-extrabold text-emerald-400 uppercase tracking-widest block">
              Período "{labelMonthA}"
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">De:</label>
                <input
                  type="date"
                  value={startDateA}
                  onChange={(e) => setStartDateA(e.target.value)}
                  className="w-full bg-[#161B22] border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Até:</label>
                <input
                  type="date"
                  value={endDateA}
                  onChange={(e) => setEndDateA(e.target.value)}
                  className="w-full bg-[#161B22] border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all font-mono"
                />
              </div>
            </div>
          </div>

          {/* Period B */}
          <div className="space-y-4 p-4 bg-[#0F1115] rounded-xl border border-slate-850/60">
            <span className="text-[10px] font-extrabold text-blue-400 uppercase tracking-widest block">
              Período "{labelMonthB}"
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">De:</label>
                <input
                  type="date"
                  value={startDateB}
                  onChange={(e) => setStartDateB(e.target.value)}
                  className="w-full bg-[#161B22] border border-slate-800 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Até:</label>
                <input
                  type="date"
                  value={endDateB}
                  onChange={(e) => setEndDateB(e.target.value)}
                  className="w-full bg-[#161B22] border border-slate-800 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white outline-none transition-all font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Print Button */}
        <div className="flex justify-end pt-2">
          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white font-bold text-xs uppercase rounded-xl transition-all border border-slate-700 cursor-pointer"
          >
            <Printer size={14} />
            Imprimir Relatório
          </button>
        </div>
      </div>

      {isAdmin && (
        <>
          {/* Narrative AI/System Executive Summary Text */}
          <div className="bg-slate-900/50 border-2 border-emerald-500/10 rounded-2xl p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 text-emerald-500/10">
          <Sparkles size={120} />
        </div>
        <div className="relative space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <TrendingUpIcon size={16} />
            </div>
            <h2 className="text-xs font-black text-emerald-400 uppercase tracking-widest">
              Análise Descritiva Comparativa (Demonstrativo Financeiro)
            </h2>
          </div>
          
          <div className="text-slate-300 text-xs sm:text-sm leading-relaxed space-y-4 whitespace-pre-line font-sans">
            {textualAnalysis}
          </div>
        </div>
      </div>

      {/* Main Comparisons (Lucro Livre & Gastos Pessoais Side-by-Side) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Lucro Livre Comparativo Card */}
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 to-indigo-500"></div>
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lucro Livre Comparativo</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <TrendingUpIcon size={16} />
            </div>
          </div>
          
          <div className="space-y-3">
            {(() => {
              const totalLivreA = metricsA.selectedPaidRevenues - metricsA.selectedExpenses;
              const totalLivreB = metricsB.selectedPaidRevenues - metricsB.selectedExpenses;
              const { diff, pct } = getVariance(totalLivreA, totalLivreB);

              return (
                <>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-slate-455">Período "{labelMonthA}":</span>
                    <span className={`text-lg font-black font-mono ${totalLivreA >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatCurrency(totalLivreA)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline border-b border-slate-850 pb-2.5">
                    <span className="text-xs text-slate-455">Período "{labelMonthB}":</span>
                    <span className={`text-sm font-bold font-mono ${totalLivreB >= 0 ? 'text-slate-300' : 'text-rose-450'}`}>
                      {formatCurrency(totalLivreB)}
                    </span>
                  </div>
                  
                  {/* Variance */}
                  <div className="flex justify-between items-center text-xs pt-1 border-b border-slate-850 pb-3">
                    <span className="text-slate-400">Variação:</span>
                    <span className={`font-bold font-mono flex items-center gap-1 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-455'}`}>
                      {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%)
                    </span>
                  </div>
                </>
              );
            })()}

            {/* Category breakdown (Entradas and Saídas Side-by-Side) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 animate-fadeIn">
              {/* ENTRADAS */}
              <div className="space-y-2">
                <span className="text-[9px] font-extrabold text-emerald-400 uppercase tracking-widest block border-b border-slate-800/40 pb-1">Entradas Selecionadas</span>
                {lucroLivreRevenuesComparison.length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic">Nenhuma categoria de entrada selecionada no painel principal.</p>
                ) : (
                  <div className="space-y-2 select-none">
                    {lucroLivreRevenuesComparison.map(item => {
                      const hasA = item.valA > 0;
                      const hasB = item.valB > 0;
                      if (!hasA && !hasB) return null; // skip empty

                      const diffVal = item.valA - item.valB;
                      const trendColor = diffVal >= 0 ? 'text-emerald-400' : 'text-rose-455';
                      const trendIcon = diffVal > 0 ? '🔺' : diffVal < 0 ? '🔻' : '➖';
                      const trendText = diffVal > 0 ? 'Aumentou' : diffVal < 0 ? 'Diminuiu' : 'Estável';

                      return (
                        <div key={item.category} className="p-2 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1">
                          <div className="flex justify-between font-bold text-slate-200 uppercase tracking-wide">
                            <span className="truncate max-w-[120px]" title={item.category}>{item.category}</span>
                            <span className={`${trendColor} flex items-center gap-0.5 text-[10px]`}>
                              {trendText} {trendIcon}
                            </span>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-450 font-medium font-mono">
                            <span>{labelMonthA}: {formatCurrency(item.valA)}</span>
                            <span>{labelMonthB}: {formatCurrency(item.valB)}</span>
                          </div>
                          {diffVal !== 0 && (
                            <div className={`text-[9px] font-mono font-bold ${trendColor} text-right`}>
                              Var: {diffVal > 0 ? '+' : ''}{formatCurrency(diffVal)} ({diffVal > 0 ? '+' : ''}{item.pct.toFixed(1)}%)
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* SAÍDAS */}
              <div className="space-y-2 md:border-l md:border-slate-800/40 md:pl-3">
                <span className="text-[9px] font-extrabold text-rose-455 uppercase tracking-widest block border-b border-slate-800/40 pb-1">Saídas Selecionadas</span>
                {lucroLivreExpensesComparison.length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic">Nenhuma categoria de saída selecionada no painel principal.</p>
                ) : (
                  <div className="space-y-2 select-none">
                    {lucroLivreExpensesComparison.map(item => {
                      const hasA = item.valA > 0;
                      const hasB = item.valB > 0;
                      if (!hasA && !hasB) return null; // skip empty

                      const diffVal = item.valA - item.valB;
                      const trendColor = diffVal <= 0 ? 'text-emerald-400' : 'text-rose-455';
                      const trendIcon = diffVal > 0 ? '🔺' : diffVal < 0 ? '🔻' : '➖';
                      const trendText = diffVal > 0 ? 'Aumentou' : diffVal < 0 ? 'Diminuiu' : 'Estável';

                      return (
                        <div key={item.category} className="p-2 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1">
                          <div className="flex justify-between font-bold text-slate-200 uppercase tracking-wide">
                            <span className="truncate max-w-[120px]" title={item.category}>{item.category}</span>
                            <span className={`${trendColor} flex items-center gap-0.5 text-[10px]`}>
                              {trendText} {trendIcon}
                            </span>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-450 font-medium font-mono">
                            <span>{labelMonthA}: {formatCurrency(item.valA)}</span>
                            <span>{labelMonthB}: {formatCurrency(item.valB)}</span>
                          </div>
                          {diffVal !== 0 && (
                            <div className={`text-[9px] font-mono font-bold ${trendColor} text-right`}>
                              Var: {diffVal > 0 ? '+' : ''}{formatCurrency(diffVal)} ({diffVal > 0 ? '+' : ''}{item.pct.toFixed(1)}%)
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Gastos Pessoais & Sobra Comparativo */}
        <div className="space-y-6">
          {/* Gastos Pessoais Comparativo Card */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-violet-500 to-fuchsia-500"></div>
            <div className="flex justify-between items-start mb-3">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Gastos Pessoais Comparativo</span>
              <div className="p-2 rounded-lg bg-violet-500/10 text-violet-400">
                <User size={16} />
              </div>
            </div>
            
            <div className="space-y-3">
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-slate-450">Período "{labelMonthA}":</span>
                <span className="text-lg font-black text-white font-mono">
                  {formatCurrency(metricsA.personalExpensesTotal)}
                </span>
              </div>
              <div className="flex justify-between items-baseline border-b border-slate-850 pb-2.5">
                <span className="text-xs text-slate-450">Período "{labelMonthB}":</span>
                <span className="text-sm font-bold text-slate-400 font-mono">
                  {formatCurrency(metricsB.personalExpensesTotal)}
                </span>
              </div>
              
              {/* Variance */}
              {(() => {
                const { diff, pct } = getVariance(metricsA.personalExpensesTotal, metricsB.personalExpensesTotal);
                return (
                  <div className="flex justify-between items-center text-xs pt-1 border-b border-slate-850 pb-2.5">
                    <span className="text-slate-400">Variação:</span>
                    <span className={`font-bold font-mono flex items-center gap-1 ${diff <= 0 ? 'text-emerald-400' : 'text-rose-455'}`}>
                      {diff > 0 ? '+' : ''}{formatCurrency(diff)} ({diff > 0 ? '+' : ''}{pct.toFixed(1)}%)
                    </span>
                  </div>
                );
              })()}

              {/* Category-by-category considerations */}
              <div className="space-y-2 pt-1.5 animate-fadeIn">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block border-b border-slate-880/40 pb-1">Considerações por Categoria</span>
                {personalExpenseCategoriesComparison.length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic">Nenhuma categoria de gasto pessoal selecionada no painel principal.</p>
                ) : (
                  <div className="space-y-2 select-none">
                    {personalExpenseCategoriesComparison.map(item => {
                      const hasA = item.valA > 0;
                      const hasB = item.valB > 0;
                      if (!hasA && !hasB) return null; // skip empty categories in both periods

                      const diffVal = item.valA - item.valB;
                      const trendColor = diffVal <= 0 ? 'text-emerald-400' : 'text-rose-455';
                      const trendIcon = diffVal > 0 ? '🔺' : diffVal < 0 ? '🔻' : '➖';
                      const trendText = diffVal > 0 ? 'Aumentou' : diffVal < 0 ? 'Diminuiu' : 'Estável';

                      return (
                        <div key={item.category} className="p-2 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1">
                          <div className="flex justify-between font-bold text-slate-200 uppercase tracking-wide">
                            <span className="truncate max-w-[120px]" title={item.category}>{item.category}</span>
                            <span className={`${trendColor} flex items-center gap-0.5 text-[10px]`}>
                              {trendText} {trendIcon}
                            </span>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-450 font-medium font-mono">
                            <span>{labelMonthA}: {formatCurrency(item.valA)}</span>
                            <span>{labelMonthB}: {formatCurrency(item.valB)}</span>
                          </div>
                          {diffVal !== 0 && (
                            <div className={`text-[9px] font-mono font-bold ${trendColor} text-right`}>
                              Var: {diffVal > 0 ? '+' : ''}{formatCurrency(diffVal)} ({diffVal > 0 ? '+' : ''}{item.pct.toFixed(1)}%)
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Movimentações Outros Comparativo Card */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 to-orange-500"></div>
            <div className="flex justify-between items-start mb-3">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Movimentações Outros Comparativo</span>
                <span className="text-[9px] text-amber-400 font-bold uppercase tracking-wider block mt-0.5">Categorias: OUTROS</span>
              </div>
              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
                <Layers size={16} />
              </div>
            </div>
            
            <div className="space-y-3">
              {/* Saldo Líquido Outros */}
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-slate-450">Saldo Líquido "{labelMonthA}":</span>
                <span className={`text-lg font-black font-mono ${metricsA.outrosBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {formatCurrency(metricsA.outrosBalance)}
                </span>
              </div>
              <div className="flex justify-between items-baseline border-b border-slate-850 pb-2.5">
                <span className="text-xs text-slate-450">Saldo Líquido "{labelMonthB}":</span>
                <span className={`text-sm font-bold font-mono ${metricsB.outrosBalance >= 0 ? 'text-slate-300' : 'text-rose-400'}`}>
                  {formatCurrency(metricsB.outrosBalance)}
                </span>
              </div>
              
              {/* Variance */}
              {(() => {
                const { diff, pct } = getVariance(metricsA.outrosBalance, metricsB.outrosBalance);
                return (
                  <div className="flex justify-between items-center text-xs pt-1 border-b border-slate-850 pb-2.5">
                    <span className="text-slate-400">Variação do Saldo:</span>
                    <span className={`font-bold font-mono flex items-center gap-1 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-455'}`}>
                      {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%)
                    </span>
                  </div>
                );
              })()}

              {/* Totais por Período */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {/* Period A Box */}
                <div className="p-2.5 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1.5">
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                    Período "{labelMonthA}"
                  </span>
                  <div className="flex justify-between text-[10px] text-slate-300 font-mono">
                    <span className="text-slate-400">Entradas:</span>
                    <span className="text-emerald-400 font-bold">{formatCurrency(metricsA.outrosRevenuesTotal)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-300 font-mono">
                    <span className="text-slate-400">Saídas:</span>
                    <span className="text-rose-400 font-bold">{formatCurrency(metricsA.outrosExpensesTotal)}</span>
                  </div>
                  <div className="pt-1 border-t border-slate-800/60 flex justify-between text-[10px] font-mono font-bold">
                    <span className="text-slate-400 uppercase text-[9px]">Saldo:</span>
                    <span className={metricsA.outrosBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {formatCurrency(metricsA.outrosBalance)}
                    </span>
                  </div>
                </div>

                {/* Period B Box */}
                <div className="p-2.5 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1.5">
                  <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider block">
                    Período "{labelMonthB}"
                  </span>
                  <div className="flex justify-between text-[10px] text-slate-300 font-mono">
                    <span className="text-slate-400">Entradas:</span>
                    <span className="text-slate-300 font-bold">{formatCurrency(metricsB.outrosRevenuesTotal)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-300 font-mono">
                    <span className="text-slate-400">Saídas:</span>
                    <span className="text-slate-300 font-bold">{formatCurrency(metricsB.outrosExpensesTotal)}</span>
                  </div>
                  <div className="pt-1 border-t border-slate-800/60 flex justify-between text-[10px] font-mono font-bold">
                    <span className="text-slate-400 uppercase text-[9px]">Saldo:</span>
                    <span className={metricsB.outrosBalance >= 0 ? 'text-slate-200' : 'text-rose-400'}>
                      {formatCurrency(metricsB.outrosBalance)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Category-by-category considerations */}
              <div className="space-y-3 pt-2 animate-fadeIn">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block border-b border-slate-850/40 pb-1">
                  Considerações por Categoria (Outros)
                </span>

                {outrosRevenuesComparison.filter(i => i.valA > 0 || i.valB > 0).length === 0 &&
                 outrosExpensesComparison.filter(i => i.valA > 0 || i.valB > 0).length === 0 ? (
                  <p className="text-[10px] text-slate-500 italic">Nenhuma movimentação da categoria Outros registrada nos períodos selecionados.</p>
                ) : (
                  <div className="space-y-3">
                    {/* Entradas (Outros) */}
                    {outrosRevenuesComparison.some(i => i.valA > 0 || i.valB > 0) && (
                      <div className="space-y-2">
                        <span className="text-[9px] font-extrabold text-emerald-400 uppercase tracking-widest block">
                          Entradas (Outros)
                        </span>
                        <div className="space-y-2 select-none">
                          {outrosRevenuesComparison.map(item => {
                            if (item.valA === 0 && item.valB === 0) return null;
                            const diffVal = item.valA - item.valB;
                            const trendColor = diffVal >= 0 ? 'text-emerald-400' : 'text-rose-455';
                            const trendIcon = diffVal > 0 ? '🔺' : diffVal < 0 ? '🔻' : '➖';
                            const trendText = diffVal > 0 ? 'Aumentou' : diffVal < 0 ? 'Diminuiu' : 'Estável';

                            return (
                              <div key={`rec-${item.category}`} className="p-2 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1">
                                <div className="flex justify-between font-bold text-slate-200 uppercase tracking-wide">
                                  <span className="truncate max-w-[140px]" title={item.category}>{item.category}</span>
                                  <span className={`${trendColor} flex items-center gap-0.5 text-[10px]`}>
                                    {trendText} {trendIcon}
                                  </span>
                                </div>
                                <div className="flex justify-between text-[10px] text-slate-450 font-medium font-mono">
                                  <span>{labelMonthA}: {formatCurrency(item.valA)}</span>
                                  <span>{labelMonthB}: {formatCurrency(item.valB)}</span>
                                </div>
                                {diffVal !== 0 && (
                                  <div className={`text-[9px] font-mono font-bold ${trendColor} text-right`}>
                                    Var: {diffVal > 0 ? '+' : ''}{formatCurrency(diffVal)} ({diffVal > 0 ? '+' : ''}{item.pct.toFixed(1)}%)
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Saídas (Outros) */}
                    {outrosExpensesComparison.some(i => i.valA > 0 || i.valB > 0) && (
                      <div className="space-y-2">
                        <span className="text-[9px] font-extrabold text-rose-400 uppercase tracking-widest block">
                          Saídas (Outros)
                        </span>
                        <div className="space-y-2 select-none">
                          {outrosExpensesComparison.map(item => {
                            if (item.valA === 0 && item.valB === 0) return null;
                            const diffVal = item.valA - item.valB;
                            const trendColor = diffVal <= 0 ? 'text-emerald-400' : 'text-rose-455';
                            const trendIcon = diffVal > 0 ? '🔺' : diffVal < 0 ? '🔻' : '➖';
                            const trendText = diffVal > 0 ? 'Aumentou' : diffVal < 0 ? 'Diminuiu' : 'Estável';

                            return (
                              <div key={`exp-${item.category}`} className="p-2 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1">
                                <div className="flex justify-between font-bold text-slate-200 uppercase tracking-wide">
                                  <span className="truncate max-w-[140px]" title={item.category}>{item.category}</span>
                                  <span className={`${trendColor} flex items-center gap-0.5 text-[10px]`}>
                                    {trendText} {trendIcon}
                                  </span>
                                </div>
                                <div className="flex justify-between text-[10px] text-slate-450 font-medium font-mono">
                                  <span>{labelMonthA}: {formatCurrency(item.valA)}</span>
                                  <span>{labelMonthB}: {formatCurrency(item.valB)}</span>
                                </div>
                                {diffVal !== 0 && (
                                  <div className={`text-[9px] font-mono font-bold ${trendColor} text-right`}>
                                    Var: {diffVal > 0 ? '+' : ''}{formatCurrency(diffVal)} ({diffVal > 0 ? '+' : ''}{item.pct.toFixed(1)}%)
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sobra Comparativo Card */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500"></div>
            <div className="flex justify-between items-start mb-3">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Sobra Comparativo</span>
                <span className="text-[9px] text-slate-500 font-medium">Lucro Livre - Gastos Pessoais</span>
              </div>
              <div className="p-2 rounded-lg bg-teal-500/10 text-teal-400">
                <Coins size={16} />
              </div>
            </div>
            
            <div className="space-y-3">
              {(() => {
                const totalLivreA = metricsA.selectedPaidRevenues - metricsA.selectedExpenses;
                const totalLivreB = metricsB.selectedPaidRevenues - metricsB.selectedExpenses;
                const sobraA = totalLivreA - metricsA.personalExpensesTotal;
                const sobraB = totalLivreB - metricsB.personalExpensesTotal;
                const { diff, pct } = getVariance(sobraA, sobraB);

                return (
                  <>
                    <div className="flex justify-between items-baseline">
                      <span className="text-xs text-slate-450">Período "{labelMonthA}":</span>
                      <span className={`text-lg font-black font-mono ${sobraA >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatCurrency(sobraA)}
                      </span>
                    </div>
                    <div className="flex justify-between items-baseline border-b border-slate-850 pb-2.5">
                      <span className="text-xs text-slate-450">Período "{labelMonthB}":</span>
                      <span className={`text-sm font-bold font-mono ${sobraB >= 0 ? 'text-slate-300' : 'text-rose-400'}`}>
                        {formatCurrency(sobraB)}
                      </span>
                    </div>
                    
                    {/* Variance */}
                    <div className="flex justify-between items-center text-xs pt-1 border-b border-slate-850 pb-2.5">
                      <span className="text-slate-400">Variação:</span>
                      <span className={`font-bold font-mono flex items-center gap-1 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-455'}`}>
                        {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%)
                      </span>
                    </div>

                    {/* Mathematical Formula breakdown for each period */}
                    <div className="space-y-2 pt-1.5 animate-fadeIn">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block border-b border-slate-850/40 pb-1">Detalhamento da Operação</span>
                      
                      {/* Period A Calculation */}
                      <div className="p-2.5 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1.5">
                        <div className="flex justify-between items-center font-bold text-slate-200 uppercase tracking-wide">
                          <span className="text-emerald-400 text-[10px]">Período "{labelMonthA}"</span>
                          <span className={`font-mono text-[10px] ${sobraA >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {sobraA >= 0 ? 'Saldo Positivo' : 'Déficit'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>Lucro Livre: <strong className="text-slate-200">{formatCurrency(totalLivreA)}</strong></span>
                          <span>-</span>
                          <span>Pessoais: <strong className="text-slate-200">{formatCurrency(metricsA.personalExpensesTotal)}</strong></span>
                        </div>
                        <div className="pt-1 border-t border-slate-800/60 flex justify-between items-center text-[10px] font-mono font-bold">
                          <span className="text-slate-400 uppercase text-[9px]">Sobra Final:</span>
                          <span className={sobraA >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{formatCurrency(sobraA)}</span>
                        </div>
                      </div>

                      {/* Period B Calculation */}
                      <div className="p-2.5 bg-[#0F1115] rounded-xl border border-slate-850 text-[11px] space-y-1.5">
                        <div className="flex justify-between items-center font-bold text-slate-200 uppercase tracking-wide">
                          <span className="text-blue-400 text-[10px]">Período "{labelMonthB}"</span>
                          <span className={`font-mono text-[10px] ${sobraB >= 0 ? 'text-slate-300' : 'text-rose-400'}`}>
                            {sobraB >= 0 ? 'Saldo Positivo' : 'Déficit'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>Lucro Livre: <strong className="text-slate-300">{formatCurrency(totalLivreB)}</strong></span>
                          <span>-</span>
                          <span>Pessoais: <strong className="text-slate-300">{formatCurrency(metricsB.personalExpensesTotal)}</strong></span>
                        </div>
                        <div className="pt-1 border-t border-slate-800/60 flex justify-between items-center text-[10px] font-mono font-bold">
                          <span className="text-slate-400 uppercase text-[9px]">Sobra Final:</span>
                          <span className={sobraB >= 0 ? 'text-slate-200' : 'text-rose-400'}>{formatCurrency(sobraB)}</span>
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      </div>

      {/* General Recorded Metrics (Entradas & Saídas stacked vertically) */}
      <div className="space-y-6">
        {/* Entradas Realizadas (PAGO) */}
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 to-emerald-400"></div>
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Entradas Pagas (Realizado)</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <ArrowUpRight size={16} />
            </div>
          </div>
          
          <div className="space-y-3">
            <div className="flex justify-between items-baseline">
              <span className="text-xs text-slate-450">Período "{labelMonthA}":</span>
              <span className="text-lg font-black text-white font-mono">{formatCurrency(metricsA.paidRevenues)}</span>
            </div>
            <div className="flex justify-between items-baseline border-b border-slate-850 pb-2.5">
              <span className="text-xs text-slate-450">Período "{labelMonthB}":</span>
              <span className="text-sm font-bold text-slate-400 font-mono">{formatCurrency(metricsB.paidRevenues)}</span>
            </div>
            
            {/* Variance */}
            {(() => {
              const { diff, pct } = getVariance(metricsA.paidRevenues, metricsB.paidRevenues);
              return (
                <div className="flex justify-between items-center text-xs pt-1">
                  <span className="text-slate-400">Variação:</span>
                  <span className={`font-bold font-mono flex items-center gap-1 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%)
                  </span>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Saídas Totais (Gasto) */}
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-rose-500 to-rose-400"></div>
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Saídas Registradas</span>
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400">
              <ArrowDownLeft size={16} />
            </div>
          </div>
          
          <div className="space-y-3">
            <div className="flex justify-between items-baseline">
              <span className="text-xs text-slate-450">Período "{labelMonthA}":</span>
              <span className="text-lg font-black text-white font-mono">{formatCurrency(metricsA.totalExpenses)}</span>
            </div>
            <div className="flex justify-between items-baseline border-b border-slate-850 pb-2.5">
              <span className="text-xs text-slate-450">Período "{labelMonthB}":</span>
              <span className="text-sm font-bold text-slate-400 font-mono">{formatCurrency(metricsB.totalExpenses)}</span>
            </div>
            
            {/* Variance */}
            {(() => {
              const { diff, pct } = getVariance(metricsA.totalExpenses, metricsB.totalExpenses);
              return (
                <div className="flex justify-between items-center text-xs pt-1">
                  <span className="text-slate-400">Variação:</span>
                  <span className={`font-bold font-mono flex items-center gap-1 ${diff <= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {diff > 0 ? '+' : ''}{formatCurrency(diff)} ({diff > 0 ? '+' : ''}{pct.toFixed(1)}%)
                  </span>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Segmented Payment Methods Comparison Grid */}
      <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Coins size={16} className="text-amber-400" />
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">Faturamento Segmentado por Modalidade (PIX vs Dinheiro)</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* receipts (Entradas) */}
          <div className="space-y-4 p-4 bg-[#0F1115] rounded-xl border border-slate-850">
            <h3 className="text-xs font-extrabold text-emerald-400 uppercase tracking-widest">Entradas Confirmadas</h3>
            <div className="space-y-4">
              {/* PIX Entries */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span>PIX</span>
                  <span className="text-slate-400 font-mono">
                    {labelMonthA}: <span className="text-white font-extrabold">{formatCurrency(metricsA.pixRevenues)}</span> vs {labelMonthB}: <span className="font-bold">{formatCurrency(metricsB.pixRevenues)}</span>
                  </span>
                </div>
                {/* Micro visual bars comparison */}
                <div className="h-2 w-full bg-slate-850 rounded-full overflow-hidden flex">
                  <div 
                    className="bg-emerald-500 h-full transition-all"
                    style={{ width: `${metricsA.pixRevenues + metricsB.pixRevenues > 0 ? (metricsA.pixRevenues / (metricsA.pixRevenues + metricsB.pixRevenues)) * 100 : 50}%` }}
                    title={`Período "${labelMonthA}"`}
                  ></div>
                  <div 
                    className="bg-[#2a303c] h-full transition-all"
                    style={{ width: `${metricsA.pixRevenues + metricsB.pixRevenues > 0 ? (metricsB.pixRevenues / (metricsA.pixRevenues + metricsB.pixRevenues)) * 100 : 50}%` }}
                    title={`Período "${labelMonthB}"`}
                  ></div>
                </div>
                <div className="text-[10px] text-right font-semibold font-mono text-emerald-400">
                  {(() => {
                    const { diff, pct } = getVariance(metricsA.pixRevenues, metricsB.pixRevenues);
                    return `Variação: ${diff >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
                  })()}
                </div>
              </div>

              {/* CASH Entries */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span>DINHEIRO</span>
                  <span className="text-slate-400 font-mono">
                    {labelMonthA}: <span className="text-white font-extrabold">{formatCurrency(metricsA.cashRevenues)}</span> vs {labelMonthB}: <span className="font-bold">{formatCurrency(metricsB.cashRevenues)}</span>
                  </span>
                </div>
                {/* Micro visual bars comparison */}
                <div className="h-2 w-full bg-slate-850 rounded-full overflow-hidden flex">
                  <div 
                    className="bg-teal-500 h-full transition-all"
                    style={{ width: `${metricsA.cashRevenues + metricsB.cashRevenues > 0 ? (metricsA.cashRevenues / (metricsA.cashRevenues + metricsB.cashRevenues)) * 100 : 50}%` }}
                    title={`Período "${labelMonthA}"`}
                  ></div>
                  <div 
                    className="bg-[#2a303c] h-full transition-all"
                    style={{ width: `${metricsA.cashRevenues + metricsB.cashRevenues > 0 ? (metricsB.cashRevenues / (metricsA.cashRevenues + metricsB.cashRevenues)) * 100 : 50}%` }}
                    title={`Período "${labelMonthB}"`}
                  ></div>
                </div>
                <div className="text-[10px] text-right font-semibold font-mono text-teal-400">
                  {(() => {
                    const { diff, pct } = getVariance(metricsA.cashRevenues, metricsB.cashRevenues);
                    return `Variação: ${diff >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
                  })()}
                </div>
              </div>
            </div>
          </div>

          {/* expenses (Saídas) */}
          <div className="space-y-4 p-4 bg-[#0F1115] rounded-xl border border-slate-850">
            <h3 className="text-xs font-extrabold text-rose-450 uppercase tracking-widest">Saídas Detalhadas</h3>
            <div className="space-y-4">
              {/* PIX Expenses */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span>PIX</span>
                  <span className="text-slate-400 font-mono">
                    {labelMonthA}: <span className="text-white font-extrabold">{formatCurrency(metricsA.pixExpenses)}</span> vs {labelMonthB}: <span className="font-bold">{formatCurrency(metricsB.pixExpenses)}</span>
                  </span>
                </div>
                {/* Micro visual bars comparison */}
                <div className="h-2 w-full bg-slate-850 rounded-full overflow-hidden flex">
                  <div 
                    className="bg-rose-500 h-full transition-all"
                    style={{ width: `${metricsA.pixExpenses + metricsB.pixExpenses > 0 ? (metricsA.pixExpenses / (metricsA.pixExpenses + metricsB.pixExpenses)) * 100 : 50}%` }}
                    title={`Período "${labelMonthA}"`}
                  ></div>
                  <div 
                    className="bg-[#2a303c] h-full transition-all"
                    style={{ width: `${metricsA.pixExpenses + metricsB.pixExpenses > 0 ? (metricsB.pixExpenses / (metricsA.pixExpenses + metricsB.pixExpenses)) * 100 : 50}%` }}
                    title={`Período "${labelMonthB}"`}
                  ></div>
                </div>
                <div className="text-[10px] text-right font-semibold font-mono text-rose-400">
                  {(() => {
                    const { diff, pct } = getVariance(metricsA.pixExpenses, metricsB.pixExpenses);
                    return `Variação: ${diff >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
                  })()}
                </div>
              </div>

              {/* CASH Expenses */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span>DINHEIRO</span>
                  <span className="text-slate-400 font-mono">
                    {labelMonthA}: <span className="text-white font-extrabold">{formatCurrency(metricsA.cashExpenses)}</span> vs {labelMonthB}: <span className="font-bold">{formatCurrency(metricsB.cashExpenses)}</span>
                  </span>
                </div>
                {/* Micro visual bars comparison */}
                <div className="h-2 w-full bg-slate-850 rounded-full overflow-hidden flex">
                  <div 
                    className="bg-red-400 h-full transition-all"
                    style={{ width: `${metricsA.cashExpenses + metricsB.cashExpenses > 0 ? (metricsA.cashExpenses / (metricsA.cashExpenses + metricsB.cashExpenses)) * 100 : 50}%` }}
                    title={`Período "${labelMonthA}"`}
                  ></div>
                  <div 
                    className="bg-[#2a303c] h-full transition-all"
                    style={{ width: `${metricsA.cashExpenses + metricsB.cashExpenses > 0 ? (metricsB.cashExpenses / (metricsA.cashExpenses + metricsB.cashExpenses)) * 100 : 50}%` }}
                    title={`Período "${labelMonthB}"`}
                  ></div>
                </div>
                <div className="text-[10px] text-right font-semibold font-mono text-red-400">
                  {(() => {
                    const { diff, pct } = getVariance(metricsA.cashExpenses, metricsB.cashExpenses);
                    return `Variação: ${diff >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quantitative Count metrics Comparison Section */}
      <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Layers size={16} className="text-amber-500" />
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">Quantitativos de Serviços Realizados</h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Honorários', key: 'honorarios', color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
            { label: 'Hon. Revenda', key: 'honorariosRevenda', color: 'text-teal-400', bg: 'bg-teal-500/10' },
            { label: 'Placas', key: 'placas', color: 'text-amber-400', bg: 'bg-amber-500/10' },
            { label: 'Placas Pedidas', key: 'placasPedidas', color: 'text-rose-400', bg: 'bg-rose-500/10' },
            { label: 'Suporte de Placas', key: 'suportePlacas', color: 'text-amber-400', bg: 'bg-amber-500/10', showTotal: true },
            { label: 'Vistoria', key: 'vistorias', color: 'text-sky-400', bg: 'bg-sky-500/10' },
            { label: 'Vistorias Pedidas', key: 'vistoriasPedidas', color: 'text-rose-400', bg: 'bg-rose-500/10' },
            { label: 'CRLV-E', key: 'retCrlve', color: 'text-blue-400', bg: 'bg-blue-500/10' },
            { label: 'ATPV-E', key: 'atpv', color: 'text-indigo-400', bg: 'bg-indigo-500/10' }
          ].map(item => {
            const countA = metricsA.quantitatives[item.key as keyof typeof metricsA.quantitatives] || 0;
            const countB = metricsB.quantitatives[item.key as keyof typeof metricsB.quantitatives] || 0;
            const totalA = metricsA.quantitativeTotals[item.key as keyof typeof metricsA.quantitativeTotals] || 0;
            const totalB = metricsB.quantitativeTotals[item.key as keyof typeof metricsB.quantitativeTotals] || 0;
            const avgA = metricsA.quantitativeAverages[item.key as keyof typeof metricsA.quantitativeAverages] || 0;
            const avgB = metricsB.quantitativeAverages[item.key as keyof typeof metricsB.quantitativeAverages] || 0;
            const diff = countA - countB;
            
            return (
              <div key={item.key} className="p-4 bg-[#0F1115] border border-slate-800 rounded-xl space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">{item.label}</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-lg font-black text-white font-mono">{countA}</span>
                    <span className="text-[10px] text-slate-500 font-mono">vs {countB}</span>
                  </div>
                  {item.showTotal && (
                    <div className="text-[10px] text-slate-400 font-mono mt-1 space-y-0.5">
                      <div>Valor: <span className="text-slate-200 font-semibold">{formatCurrency(totalA)}</span></div>
                      <div className="text-[9px] text-slate-500">vs {formatCurrency(totalB)}</div>
                    </div>
                  )}
                  <div className="text-[10px] text-slate-400 font-mono mt-1 space-y-0.5">
                    <div>Média: <span className="text-slate-200 font-semibold">{formatCurrency(avgA)}</span></div>
                    <div className="text-[9px] text-slate-500">vs {formatCurrency(avgB)}</div>
                  </div>
                </div>
                
                <span className={`text-[10px] font-bold font-mono inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full w-fit ${diff >= 0 ? 'bg-emerald-950/40 text-emerald-400' : 'bg-rose-950/40 text-rose-400'}`}>
                  {diff >= 0 ? `+${diff}` : diff} {diff >= 0 ? '🔺' : '🔻'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
        </>
      )}

      {/* Informativo: Lançamentos e Comissões do Operador Dinho */}
      <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <User size={18} className="text-amber-400" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Lançamentos e Comissões: Operador Dinho
            </h2>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            Dados exclusivos lançados pelo operador Dinho ({labelMonthA} vs {labelMonthB})
          </span>
        </div>

        {/* Resumo Geral de Lançamentos de Dinho */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Valor Total Lançado */}
          {(() => {
            const { diff, pct } = getVariance(metricsA.dinho.totalValue, metricsB.dinho.totalValue);
            return (
              <div className="p-4 bg-[#0F1115] border border-slate-850 rounded-xl space-y-2">
                <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">Valor Total Lançado</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-black text-white font-mono">{formatCurrency(metricsA.dinho.totalValue)}</span>
                  <span className="text-[10px] text-slate-500 font-mono">vs {formatCurrency(metricsB.dinho.totalValue)}</span>
                </div>
                <div className="flex justify-between items-center text-[10px] pt-1 border-t border-slate-800/60 font-mono">
                  <span className="text-slate-400">Variação:</span>
                  <span className={`font-bold flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%) {diff >= 0 ? '🔺' : '🔻'}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Card 2: Lançamentos em Dinheiro (Destaque em Espécie) */}
          {(() => {
            const { diff, pct } = getVariance(metricsA.dinho.cashTotal, metricsB.dinho.cashTotal);
            return (
              <div className="p-4 bg-[#0F1115] border border-amber-500/20 bg-amber-950/10 rounded-xl space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[9px] uppercase font-bold text-amber-400 tracking-wider block">Total em Dinheiro</span>
                  <span className="text-[9px] text-amber-500/80 font-mono">{metricsA.dinho.cashCount} un vs {metricsB.dinho.cashCount} un</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-black text-amber-300 font-mono">{formatCurrency(metricsA.dinho.cashTotal)}</span>
                  <span className="text-[10px] text-slate-500 font-mono">vs {formatCurrency(metricsB.dinho.cashTotal)}</span>
                </div>
                <div className="flex justify-between items-center text-[10px] pt-1 border-t border-slate-800/60 font-mono">
                  <span className="text-slate-400">Var. Dinheiro:</span>
                  <span className={`font-bold flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%) {diff >= 0 ? '🔺' : '🔻'}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Card 3: Total em PIX */}
          {(() => {
            const { diff, pct } = getVariance(metricsA.dinho.pixTotal, metricsB.dinho.pixTotal);
            return (
              <div className="p-4 bg-[#0F1115] border border-slate-850 rounded-xl space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[9px] uppercase font-bold text-teal-400 tracking-wider block">Total em PIX</span>
                  <span className="text-[9px] text-teal-500/80 font-mono">{metricsA.dinho.pixCount} un vs {metricsB.dinho.pixCount} un</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-black text-teal-300 font-mono">{formatCurrency(metricsA.dinho.pixTotal)}</span>
                  <span className="text-[10px] text-slate-500 font-mono">vs {formatCurrency(metricsB.dinho.pixTotal)}</span>
                </div>
                <div className="flex justify-between items-center text-[10px] pt-1 border-t border-slate-800/60 font-mono">
                  <span className="text-slate-400">Var. PIX:</span>
                  <span className={`font-bold flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%) {diff >= 0 ? '🔺' : '🔻'}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Card 4: Quantidade Total de Serviços */}
          {(() => {
            const diff = metricsA.dinho.servicesCount - metricsB.dinho.servicesCount;
            const pct = metricsB.dinho.servicesCount > 0 ? (diff / metricsB.dinho.servicesCount) * 100 : (metricsA.dinho.servicesCount > 0 ? 100 : 0);
            return (
              <div className="p-4 bg-[#0F1115] border border-slate-850 rounded-xl space-y-2">
                <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">Serviços Lançados</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-black text-white font-mono">{metricsA.dinho.servicesCount} un</span>
                  <span className="text-[10px] text-slate-500 font-mono">vs {metricsB.dinho.servicesCount} un</span>
                </div>
                <div className="flex justify-between items-center text-[10px] pt-1 border-t border-slate-800/60 font-mono">
                  <span className="text-slate-400">Variação:</span>
                  <span className={`font-bold flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {diff >= 0 ? `+${diff}` : diff} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%) {diff >= 0 ? '🔺' : '🔻'}
                  </span>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Quantitativos dos Serviços Lançados pelo Operador Dinho (Idênticos ao Painel Geral) */}
        <div className="space-y-3 pt-1 border-t border-slate-800/80">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1 pb-1 border-b border-slate-800/60">
            <span className="text-[11px] font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <Layers size={14} className="text-amber-400" /> Quantitativos de Serviços (Lançados por Dinho)
            </span>
            <span className="text-[9.5px] text-slate-400 font-mono">
              Mesmos quantitativos do Painel Geral apurados exclusivamente para Dinho ({labelMonthA} vs {labelMonthB})
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            {[
              { label: 'Honorários', countA: metricsA.dinho.honorariosCount, countB: metricsB.dinho.honorariosCount, color: 'text-emerald-450' },
              { label: 'Hon. Revenda', countA: metricsA.dinho.honorariosRevendaCount, countB: metricsB.dinho.honorariosRevendaCount, color: 'text-teal-450' },
              { label: 'Placas', countA: metricsA.dinho.placasCount, countB: metricsB.dinho.placasCount, color: 'text-amber-450' },
              { label: 'CRLV-E', countA: metricsA.dinho.retCrlveCount, countB: metricsB.dinho.retCrlveCount, color: 'text-blue-450' },
              { label: 'ATPV-E', countA: metricsA.dinho.atpvCount, countB: metricsB.dinho.atpvCount, color: 'text-indigo-450' }
            ].map(item => {
              const diff = item.countA - item.countB;
              return (
                <div key={item.label} className="p-3.5 bg-[#0F1115] border border-slate-850 rounded-xl space-y-2 flex flex-col justify-between">
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">{item.label}</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-lg font-black text-white font-mono">{item.countA}</span>
                      <span className="text-[10px] text-slate-500 font-mono">vs {item.countB}</span>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold font-mono inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full ${diff >= 0 ? 'bg-emerald-950/40 text-emerald-400' : 'bg-rose-955/40 text-rose-455'}`}>
                    {diff >= 0 ? `+${diff}` : diff} {diff >= 0 ? '🔺' : '🔻'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Comparativo das Comissões: Honorários, Ret. CRLV-E e Total (Geral de Todos os Usuários - Painel Geral) */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1 pb-1.5 border-b border-slate-800/80">
            <span className="text-[11px] font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <Award size={15} /> Comparativo de Comissões (Painel Geral)
            </span>
            <span className="text-[9.5px] text-slate-400 font-mono">
              {metricsA.comissaoGeral.rateLabel === metricsB.comissaoGeral.rateLabel
                ? `${metricsA.comissaoGeral.rateLabel} sobre Honorários (líquido de R$ 10 de termos) e Ret. CRLV-E de todos os usuários (igual ao Painel Geral)`
                : `${metricsA.comissaoGeral.rateLabel} (${labelMonthA}) vs ${metricsB.comissaoGeral.rateLabel} (${labelMonthB}) sobre Honorários e Ret. CRLV-E`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* 1. Comissão Honorários */}
            {(() => {
              const { diff, pct } = getVariance(metricsA.comissaoGeral.comissaoHonorarios, metricsB.comissaoGeral.comissaoHonorarios);
              return (
                <div className="p-4 bg-[#0F1115] border border-slate-850 rounded-xl space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] uppercase font-bold text-emerald-400 tracking-wider block">Comissão Honorários</span>
                    <span className="text-[9px] text-slate-500 font-mono">
                      {metricsA.comissaoGeral.rateLabel === metricsB.comissaoGeral.rateLabel 
                        ? `${metricsA.comissaoGeral.rateLabel} líq.` 
                        : `${metricsA.comissaoGeral.rateLabel} vs ${metricsB.comissaoGeral.rateLabel}`} ({metricsA.comissaoGeral.honorariosCount} vs {metricsB.comissaoGeral.honorariosCount} un)
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-black text-emerald-300 font-mono">{formatCurrency(metricsA.comissaoGeral.comissaoHonorarios)}</span>
                    <span className="text-[10px] text-slate-500 font-mono">vs {formatCurrency(metricsB.comissaoGeral.comissaoHonorarios)}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] pt-1 border-t border-slate-800/60 font-mono">
                    <span className="text-slate-400">Variação:</span>
                    <span className={`font-bold flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%) {diff >= 0 ? '🔺' : '🔻'}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* 2. Comissão Ret. CRLV-E */}
            {(() => {
              const { diff, pct } = getVariance(metricsA.comissaoGeral.comissaoRetCrlve, metricsB.comissaoGeral.comissaoRetCrlve);
              return (
                <div className="p-4 bg-[#0F1115] border border-slate-850 rounded-xl space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] uppercase font-bold text-blue-400 tracking-wider block">Comissão Ret. CRLV-E</span>
                    <span className="text-[9px] text-slate-500 font-mono">
                      {metricsA.comissaoGeral.rateLabel === metricsB.comissaoGeral.rateLabel 
                        ? metricsA.comissaoGeral.rateLabel 
                        : `${metricsA.comissaoGeral.rateLabel} vs ${metricsB.comissaoGeral.rateLabel}`} ({metricsA.comissaoGeral.retCrlveCount} vs {metricsB.comissaoGeral.retCrlveCount} un)
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-black text-blue-300 font-mono">{formatCurrency(metricsA.comissaoGeral.comissaoRetCrlve)}</span>
                    <span className="text-[10px] text-slate-500 font-mono">vs {formatCurrency(metricsB.comissaoGeral.comissaoRetCrlve)}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] pt-1 border-t border-slate-800/60 font-mono">
                    <span className="text-slate-400">Variação:</span>
                    <span className={`font-bold flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%) {diff >= 0 ? '🔺' : '🔻'}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* 3. Comissão Total */}
            {(() => {
              const { diff, pct } = getVariance(metricsA.comissaoGeral.totalComissao, metricsB.comissaoGeral.totalComissao);
              return (
                <div className="p-4 bg-[#0F1115] border border-amber-500/30 bg-amber-950/15 rounded-xl space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[9px] uppercase font-bold text-amber-400 tracking-wider block">Comissão Total (Painel Geral)</span>
                    <span className="text-[9px] text-amber-500/80 font-mono">
                      {metricsA.comissaoGeral.rateLabel === metricsB.comissaoGeral.rateLabel 
                        ? `Taxa: ${metricsA.comissaoGeral.rateLabel}` 
                        : `${metricsA.comissaoGeral.rateLabel} vs ${metricsB.comissaoGeral.rateLabel}`}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-black text-amber-300 font-mono">{formatCurrency(metricsA.comissaoGeral.totalComissao)}</span>
                    <span className="text-[10px] text-slate-500 font-mono">vs {formatCurrency(metricsB.comissaoGeral.totalComissao)}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] pt-1 border-t border-slate-800/60 font-mono">
                    <span className="text-slate-400">Variação:</span>
                    <span className={`font-bold flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {diff >= 0 ? '+' : ''}{formatCurrency(diff)} ({diff >= 0 ? '+' : ''}{pct.toFixed(1)}%) {diff >= 0 ? '🔺' : '🔻'}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Detalhamento por Item: Quantitativo e Total de Lançamentos por Categoria (Op. Dinho) - Modelo Comparativo de Receitas por Item */}
        <div className="space-y-4 pt-2 border-t border-slate-800/80">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1 pb-2 border-b border-slate-800/60">
            <div className="flex items-center gap-2">
              <Layers size={16} className="text-emerald-400" />
              <h3 className="text-xs font-extrabold text-white uppercase tracking-wider">
                Quantitativo e Total de Lançamentos por Categoria (Op. Dinho)
              </h3>
            </div>
            <span className="text-[9px] text-slate-450 lowercase tracking-normal font-mono">
              ordenado por valor total no Período "{labelMonthA}" • total de lançamentos do Op. Dinho
            </span>
          </div>

          {dinhoItemsComparison.length === 0 ? (
            <p className="text-xs text-slate-500 italic py-3 text-center">
              Nenhum item lançado pelo operador Dinho em ambos os períodos.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {dinhoItemsComparison.map(item => (
                <div key={item.name} className="p-3.5 bg-[#0F1115] rounded-xl border border-slate-850/80 space-y-2.5 hover:border-slate-700 transition-colors">
                  {/* Header: Item name + Variação Total */}
                  <div className="flex justify-between items-center pb-1.5 border-b border-slate-850">
                    <span className="text-xs font-bold text-slate-200 uppercase tracking-wide truncate max-w-[170px]" title={item.name}>
                      {item.name}
                    </span>
                    <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded ${item.diffVal >= 0 ? 'bg-emerald-950/40 text-emerald-400' : 'bg-rose-955/40 text-rose-455'}`}>
                      {item.diffVal >= 0 ? '+' : ''}{item.pctVal.toFixed(1)}% {item.diffVal >= 0 ? '🔺' : '🔻'}
                    </span>
                  </div>

                  {/* Quantitativo de Processos Lançados */}
                  <div className="flex justify-between items-center text-[10.5px] font-mono bg-white dark:bg-[#161B22]/70 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/40 shadow-xs dark:shadow-none">
                    <span className="text-slate-500 dark:text-slate-400 uppercase font-semibold text-[9px]">Qtd Processos:</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-900 dark:text-white font-bold">{item.countA} un</span>
                      <span className="text-slate-400 dark:text-slate-500 text-[9px]">vs {item.countB} un</span>
                      <span className={`text-[9px] font-bold ml-1 ${item.diffCount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        ({item.diffCount >= 0 ? `+${item.diffCount}` : item.diffCount})
                      </span>
                    </div>
                  </div>

                  {/* Total de Lançamentos (Geral: Total Lançado Dinheiro + PIX) */}
                  <div className="p-2.5 bg-emerald-950/20 border border-emerald-500/20 rounded-lg space-y-1.5">
                    <div className="flex justify-between items-center text-[10px] font-semibold text-emerald-400 uppercase">
                      <span className="flex items-center gap-1"><Coins size={11} /> Total de Lançamentos:</span>
                      <span className="font-mono text-emerald-300 font-bold">
                        {item.countA} un <span className="text-emerald-500/80 font-normal">vs {item.countB} un</span>
                      </span>
                    </div>
                    <div className="flex justify-between items-baseline text-[11px] font-mono">
                      <span className="text-emerald-300 font-black">{formatCurrency(item.valA)}</span>
                      <span className="text-[10px] text-slate-400">vs {formatCurrency(item.valB)}</span>
                    </div>
                    <div className="flex justify-between items-center text-[9px] font-mono pt-0.5 border-t border-emerald-500/15">
                      <span className="text-slate-400">Var. Total:</span>
                      <span className={item.diffVal >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                        {item.diffVal >= 0 ? '+' : ''}{formatCurrency(item.diffVal)} ({item.diffVal >= 0 ? '+' : ''}{item.pctVal.toFixed(1)}%)
                      </span>
                    </div>
                  </div>

                  {/* Detalhamento por Forma de Pagamento: Dinheiro & PIX */}
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[9.5px] font-mono">
                    <div className="bg-slate-900/60 dark:bg-[#161B22]/60 px-2 py-1 rounded-lg border border-slate-800/60">
                      <span className="text-[8.5px] text-amber-400 block font-semibold uppercase">💵 Dinheiro</span>
                      <span className="text-slate-200 font-bold block">{formatCurrency(item.cashValA)}</span>
                      <span className="text-slate-400 text-[8.5px] block">{item.cashCountA} un <span className="text-slate-500">(vs {formatCurrency(item.cashValB)})</span></span>
                    </div>
                    <div className="bg-slate-900/60 dark:bg-[#161B22]/60 px-2 py-1 rounded-lg border border-slate-800/60">
                      <span className="text-[8.5px] text-teal-400 block font-semibold uppercase">⚡ PIX</span>
                      <span className="text-slate-200 font-bold block">{formatCurrency(item.pixValA)}</span>
                      <span className="text-slate-400 text-[8.5px] block">{item.pixCountA} un <span className="text-slate-500">(vs {formatCurrency(item.pixValB)})</span></span>
                    </div>
                  </div>

                  {/* Comissão do Item (quando aplicável: Honorários ou Ret. CRLV-E) */}
                  {item.comissaoA !== null && item.comissaoB !== null && item.comDiff && (
                    <div className="pt-1.5 border-t border-slate-800/80 space-y-1">
                      <div className="flex justify-between items-baseline text-[10px] font-mono">
                        <span className="text-amber-400 font-semibold">Comissão ({metricsA.comissaoGeral.rateLabel} - {labelMonthA}):</span>
                        <span className="font-bold text-amber-300">{formatCurrency(item.comissaoA)}</span>
                      </div>
                      <div className="flex justify-between items-baseline text-[9.5px] font-mono text-slate-500">
                        <span>Comissão ({metricsB.comissaoGeral.rateLabel} - {labelMonthB}):</span>
                        <span>{formatCurrency(item.comissaoB)}</span>
                      </div>
                      <div className="flex justify-between items-center text-[9px] font-mono pt-0.5">
                        <span className="text-slate-400">Var. Comissão:</span>
                        <span className={item.comDiff.diff >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                          {item.comDiff.diff >= 0 ? '+' : ''}{formatCurrency(item.comDiff.diff)} ({item.comDiff.diff >= 0 ? '+' : ''}{item.comDiff.pct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Revenue Categories Comparison */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-extrabold text-emerald-400 uppercase tracking-wider pb-3 border-b border-slate-800 flex items-center justify-between">
              <span>Comparativo de Receitas por Item</span>
              <span className="text-[9px] text-slate-450 lowercase tracking-normal">ordenado por valor total no Período "{labelMonthA}"</span>
            </h3>

            <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1 select-none scrollbar-thin">
              {revenueCategoriesComparison.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">Nenhuma receita registrada em ambos os períodos.</p>
              ) : (
                revenueCategoriesComparison.map(item => (
                  <div key={item.category} className="p-3 bg-[#0F1115] rounded-xl border border-slate-850/50 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-slate-200 uppercase tracking-wide truncate max-w-[150px]">{item.category}</span>
                      <span className={`text-[10px] font-bold font-mono ${item.diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {item.diff >= 0 ? '+' : ''}{item.pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div>
                        <span className="text-slate-500 block text-[9px] uppercase font-bold">{labelMonthA}:</span>
                        <span className="text-white font-extrabold">{formatCurrency(item.valA)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[9px] uppercase font-bold">{labelMonthB}:</span>
                        <span className="text-slate-400">{formatCurrency(item.valB)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Expense Categories Comparison */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-extrabold text-rose-455 uppercase tracking-wider pb-3 border-b border-slate-800 flex items-center justify-between">
              <span>Comparativo de Gastos por Categoria</span>
              <span className="text-[9px] text-slate-450 lowercase tracking-normal">ordenado por valor total no Período "{labelMonthA}"</span>
            </h3>

            <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1 select-none scrollbar-thin">
              {expenseCategoriesComparison.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">Nenhum gasto registrado em ambos os períodos.</p>
              ) : (
                expenseCategoriesComparison.map(item => (
                  <div key={item.category} className="p-3 bg-[#0F1115] rounded-xl border border-slate-850/50 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-slate-200 uppercase tracking-wide truncate max-w-[150px]">{item.category}</span>
                      <span className={`text-[10px] font-bold font-mono ${item.diff <= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {item.diff > 0 ? '+' : ''}{item.pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                      <div>
                        <span className="text-slate-500 block text-[9px] uppercase font-bold">{labelMonthA}:</span>
                        <span className="text-white font-extrabold">{formatCurrency(item.valA)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[9px] uppercase font-bold">{labelMonthB}:</span>
                        <span className="text-slate-400">{formatCurrency(item.valB)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      )}

    </div>
  );
}

const MemoizedReportsComparative = React.memo(ReportsComparative);
export default MemoizedReportsComparative;
