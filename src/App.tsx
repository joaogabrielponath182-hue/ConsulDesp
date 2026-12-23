/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Services from './components/Services';
import SubCategories from './components/SubCategories';
import Expenses from './components/Expenses';
import Reports from './components/Reports';
import ReportsComparative from './components/ReportsComparative';
import Clients from './components/Clients';
import Operators from './components/Operators';
import ConsulPDF from './components/ConsulPDF';
import ProcessCheck from './components/ProcessCheck';
import { ErrorBoundary } from './components/ErrorBoundary';
import SystemLogo from './components/SystemLogo';

import { SubCategory, Service, Expense, ExpenseCategory, PersonalExpense, Client, InternalUser, UserSession } from './types';
import { 
  DEFAULT_SUBCATEGORIES, 
  DEFAULT_SERVICES, 
  DEFAULT_EXPENSES,
  getDefaultsForUser
} from './mockData';
import { Menu, X, Coins, Bell, Users, Sun, Moon, LogOut, Calendar } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Firebase core & auth configuration
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './lib/firebase';
import { 
  fetchUserData, 
  syncLocalDataToFirestore,
  saveService, 
  deleteService, 
  saveExpense, 
  deleteExpense, 
  saveSubCategory, 
  deleteSubCategory,
  savePersonalExpense,
  deletePersonalExpense,
  saveClient,
  deleteClient,
  fetchInternalUsers,
  saveInternalUser,
  deleteInternalUser,
  cleanAndDeduplicateSubcategories,
  normalizeSubCategoryName
} from './lib/db';
import AuthModal from './components/AuthModal';
import LoginScreen from './components/LoginScreen';

const getDbUserId = (username?: string | null): string => {
  if (!username) return 'joao.desp';
  const lower = username.toLowerCase();
  if (lower === 'user' || lower === 'user-demo-default' || lower === 'user-demo') {
    return username;
  }
  return 'joao.desp';
};

export default function App() {

  const [currentTab, setCurrentTab] = useState('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('dep_theme');
    return (saved === 'light' || saved === 'dark') ? saved : 'dark';
  });

  useEffect(() => {
    localStorage.setItem('dep_theme', theme);
    const root = window.document.documentElement;
    if (theme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [theme]);

  // States
  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);
  const subCategoriesRef = useRef<SubCategory[]>([]);
  const rawCloudSubCategoriesRef = useRef<SubCategory[]>([]);
  useEffect(() => {
    subCategoriesRef.current = subCategories;
  }, [subCategories]);
  const [services, setServices] = useState<Service[]>([]);
  const servicesRef = useRef<Service[]>([]);
  useEffect(() => {
    servicesRef.current = services;
  }, [services]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [personalExpenses, setPersonalExpenses] = useState<PersonalExpense[]>([]);
  const [clients, setClients] = useState<Client[]>([]);

  // Safe date helper for ISO conversion and YYYY-MM-DD prefix matching
  const safeDatePrefix = (d?: any): string => {
    if (!d) return '';
    if (typeof d === 'string') {
      const trimmed = d.trim();
      if (trimmed.includes('/')) {
        const parts = trimmed.split('/');
        if (parts.length === 3 && parts[2]?.length >= 4) {
          return `${parts[2].substring(0, 4)}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
      return trimmed.substring(0, 10);
    }
    if (typeof d === 'number') {
      try { return new Date(d).toISOString().substring(0, 10); } catch { return ''; }
    }
    if (d && typeof d.seconds === 'number') {
      try { return new Date(d.seconds * 1000).toISOString().substring(0, 10); } catch { return ''; }
    }
    return '';
  };

  const safeIsoDate = (d?: any): string => {
    if (!d) return new Date().toISOString();
    if (typeof d === 'string') {
      const trimmed = d.trim();
      if (trimmed.includes('/')) {
        const parts = trimmed.split('/');
        if (parts.length === 3 && parts[2]?.length >= 4) {
          const iso = `${parts[2].substring(0, 4)}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}T12:00:00.000Z`;
          const dt = new Date(iso);
          if (!isNaN(dt.getTime())) return dt.toISOString();
        }
      }
      const dt = new Date(trimmed);
      if (!isNaN(dt.getTime())) return dt.toISOString();
    }
    if (typeof d === 'number') {
      const dt = new Date(d);
      if (!isNaN(dt.getTime())) return dt.toISOString();
    }
    if (d && typeof d.seconds === 'number') {
      return new Date(d.seconds * 1000).toISOString();
    }
    return new Date().toISOString();
  };

  // Clean any legacy detran process data from localStorage
  try {
    localStorage.removeItem('dep_detran_processes');
  } catch {}

  // Firebase auth & syncing states
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isCloudLoading, setIsCloudLoading] = useState(false);
  const [isBackupReminderOpen, setIsBackupReminderOpen] = useState(false);
  const [initialStatusFilter, setInitialStatusFilter] = useState<string>('all');

  // Payment date modal states for toggling service status from PENDENTE to PAGO
  const [pendingStatusToggleId, setPendingStatusToggleId] = useState<string | null>(null);
  const [togglePaymentDate, setTogglePaymentDate] = useState<string>('');

  // Auto-Backup state variables
  const [autoBackupFileName, setAutoBackupFileName] = useState<string | null>(() => {
    return localStorage.getItem('dep_auto_backup_file_name');
  });
  const [lastAutoBackupDate, setLastAutoBackupDate] = useState<string | null>(() => {
    return localStorage.getItem('dep_last_auto_backup_date');
  });
  const [isSuggestAutoBackupOpen, setIsSuggestAutoBackupOpen] = useState(false);
  const [autoBackupStatusToast, setAutoBackupStatusToast] = useState<{
    show: boolean;
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(() => {
    const stored = localStorage.getItem('dep_cloud_connected');
    return stored === null ? true : stored === 'true';
  });

  useEffect(() => {
    localStorage.setItem('dep_cloud_connected', String(isCloudConnected));
  }, [isCloudConnected]);

  // Force pull the latest data from the Firebase cloud for a logged-in user
  const handleFetchAndSyncOnLogin = async (session: UserSession) => {
    if (!isCloudConnected) return;
    setIsCloudLoading(true);
    try {
      // The business database is shared under the primary company account 'joao.desp'
      const isDemo = session.username.toLowerCase() === 'user' || session.username === 'user-demo-default' || session.username === 'user-demo';
      const dbUserId = isDemo ? session.username : 'joao.desp';
      const cloudData = await fetchUserData(dbUserId, session.isAdmin);
      setServices(cloudData.services);
      setExpenses(cloudData.expenses);

      // Make sure default subcategories exist ONLY if truly absent in Firestore (never overwrite saved values)
      const defaults = getDefaultsForUser(dbUserId);
      const userSubs = [...cloudData.subCategories];

      for (const defSub of defaults) {
        const defNormName = normalizeSubCategoryName(defSub.name);
        const foundIndex = userSubs.findIndex(sub =>
          normalizeSubCategoryName(sub.name) === defNormName &&
          (sub.type || 'RECEITA') === defSub.type
        );
        if (foundIndex === -1) {
          const newSub: SubCategory = {
            id: `${dbUserId}_${defSub.id}`,
            name: defNormName,
            defaultValue: defSub.defaultValue,
            type: defSub.type,
            categoryGroup: defSub.categoryGroup || 'SERVIÇOS',
            operator: dbUserId
          };
          userSubs.push(newSub);
          try {
            await saveSubCategory(dbUserId, newSub);
          } catch (e) {
            console.error("Erro ao inicializar subcategoria no Firestore:", e);
          }
        }
      }

      rawCloudSubCategoriesRef.current = userSubs;
      const cleanedSubs = cleanAndDeduplicateSubcategories(userSubs, dbUserId);
      subCategoriesRef.current = cleanedSubs;
      setSubCategories(cleanedSubs);
      setPersonalExpenses(cloudData.personalExpenses || []);
      setClients(cloudData.clients || []);

      localStorage.setItem('dep_services', JSON.stringify(cloudData.services));
      localStorage.setItem('dep_expenses', JSON.stringify(cloudData.expenses));
      localStorage.setItem('dep_subcategories', JSON.stringify(cleanedSubs));
      localStorage.setItem('dep_personal_expenses', JSON.stringify(cloudData.personalExpenses || []));
      localStorage.setItem('dep_clients', JSON.stringify(cloudData.clients || []));

      console.log(`Dados para ${session.username} (Empresa: ${dbUserId}) sincronizados com sucesso da nuvem!`);
    } catch (err) {
      console.error("Erro ao puxar dados da nuvem para o usuário:", err);
    } finally {
      setIsCloudLoading(false);
    }
  };

  // Internal custom user session states
  const [internalUsers, setInternalUsers] = useState<InternalUser[]>([]);
  const [currentSession, setCurrentSession] = useState<UserSession | null>(null);
  const [welcomeUser, setWelcomeUser] = useState<string | null>(null);

  // Derived state: shared company database across administrator (joao.desp) and all registered operators
  const filteredServices = React.useMemo(() => {
    if (!currentSession) return [];
    const isDemo = currentSession.username.toLowerCase() === 'user' || currentSession.username === 'user-demo-default' || currentSession.username === 'user-demo';
    if (isDemo) {
      return services.filter(s => s.operator === 'user' || s.operator === 'user-demo-default' || s.operator === 'user-demo' || s.operator?.toLowerCase() === 'user');
    }
    // Entire company data is shared
    return services;
  }, [services, currentSession]);

  const filteredExpenses = React.useMemo(() => {
    if (!currentSession) return [];
    const isDemo = currentSession.username.toLowerCase() === 'user' || currentSession.username === 'user-demo-default' || currentSession.username === 'user-demo';
    if (isDemo) {
      return expenses.filter(e => e.operator === 'user' || e.operator === 'user-demo-default' || e.operator === 'user-demo' || e.operator?.toLowerCase() === 'user');
    }
    // Entire company data is shared
    return expenses;
  }, [expenses, currentSession]);

  const filteredPersonalExpenses = React.useMemo(() => {
    if (!currentSession) return [];
    const isDemo = currentSession.username.toLowerCase() === 'user' || currentSession.username === 'user-demo-default' || currentSession.username === 'user-demo';
    if (isDemo) {
      return personalExpenses.filter(pe => pe.operator === 'user' || pe.operator === 'user-demo-default' || pe.operator === 'user-demo' || pe.operator?.toLowerCase() === 'user');
    }
    // Entire company data is shared
    return personalExpenses;
  }, [personalExpenses, currentSession]);

  const filteredClients = React.useMemo(() => {
    if (!currentSession) return [];
    const isDemo = currentSession.username.toLowerCase() === 'user' || currentSession.username === 'user-demo-default' || currentSession.username === 'user-demo';
    if (isDemo) {
      return clients.filter(c => c.operator === 'user' || c.operator === 'user-demo-default' || c.operator === 'user-demo' || c.operator?.toLowerCase() === 'user');
    }
    // Entire company data is shared
    return clients;
  }, [clients, currentSession]);

  const filteredSubCategories = React.useMemo(() => {
    if (!currentSession) return subCategories;
    const isDemo = currentSession.username.toLowerCase() === 'user' || currentSession.username === 'user-demo-default' || currentSession.username === 'user-demo';
    if (isDemo) {
      return subCategories.filter(sub => sub.operator === 'user' || sub.operator === 'user-demo-default' || sub.operator === 'user-demo' || sub.operator?.toLowerCase() === 'user');
    }
    // Entire company data is shared
    return subCategories;
  }, [subCategories, currentSession]);

  // Initialize and load from standard LocalStorage on initial load
  useEffect(() => {
    const storedSubs = localStorage.getItem('dep_subcategories');
    const storedServices = localStorage.getItem('dep_services');
    const storedExpenses = localStorage.getItem('dep_expenses');
    const storedPersonalExpenses = localStorage.getItem('dep_personal_expenses');
    const storedClients = localStorage.getItem('dep_clients');

    if (storedSubs) {
      const parsed = JSON.parse(storedSubs);
      const cleaned = cleanAndDeduplicateSubcategories(parsed);
      setSubCategories(cleaned);
      localStorage.setItem('dep_subcategories', JSON.stringify(cleaned));
    } else {
      const cleaned = cleanAndDeduplicateSubcategories(DEFAULT_SUBCATEGORIES);
      setSubCategories(cleaned);
      localStorage.setItem('dep_subcategories', JSON.stringify(cleaned));
    }

    if (storedServices) {
      setServices(JSON.parse(storedServices));
    } else {
      setServices(DEFAULT_SERVICES);
      localStorage.setItem('dep_services', JSON.stringify(DEFAULT_SERVICES));
    }

    if (storedExpenses) {
      setExpenses(JSON.parse(storedExpenses));
    } else {
      setExpenses(DEFAULT_EXPENSES);
      localStorage.setItem('dep_expenses', JSON.stringify(DEFAULT_EXPENSES));
    }

    if (storedPersonalExpenses) {
      setPersonalExpenses(JSON.parse(storedPersonalExpenses));
    } else {
      setPersonalExpenses([]);
      localStorage.setItem('dep_personal_expenses', JSON.stringify([]));
    }

    if (storedClients) {
      setClients(JSON.parse(storedClients));
    } else {
      setClients([]);
      localStorage.setItem('dep_clients', JSON.stringify([]));
    }

    // Load custom session & user list
    const storedSession = localStorage.getItem('dep_current_session');
    if (storedSession) {
      const parsedSession = JSON.parse(storedSession);
      setCurrentSession(parsedSession);
      // Automatically pull latest data from the administrator's cloud on startup
      setTimeout(() => {
        handleFetchAndSyncOnLogin(parsedSession);
      }, 50);
    }

    const storedInternalUsers = localStorage.getItem('dep_internal_users');
    if (storedInternalUsers) {
      setInternalUsers(JSON.parse(storedInternalUsers));
    }
  }, []);

  // Listen to Auth State changes to track administrator auth if needed
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Ensure default subcategories exist locally when offline only.
  // When cloud is connected, handleFetchAndSyncOnLogin handles missing defaults AFTER reading Firestore
  // so hardcoded defaults can never overwrite custom values stored in the database.
  useEffect(() => {
    if (!currentSession || isCloudConnected) return;
    const dbUserId = getDbUserId(currentSession.username);
    const defaults = getDefaultsForUser(dbUserId);

    setSubCategories(prev => {
      let hasChanges = false;
      const userSubs = [...prev];

      defaults.forEach(defSub => {
        const defNormName = normalizeSubCategoryName(defSub.name);
        const foundIndex = userSubs.findIndex(sub =>
          normalizeSubCategoryName(sub.name) === defNormName &&
          (sub.type || 'RECEITA') === defSub.type
        );
        if (foundIndex === -1) {
          const newSub: SubCategory = {
            id: `${dbUserId}_${defSub.id}`,
            name: defNormName,
            defaultValue: defSub.defaultValue,
            type: defSub.type,
            categoryGroup: defSub.categoryGroup || 'SERVIÇOS',
            operator: dbUserId
          };
          userSubs.push(newSub);
          hasChanges = true;
        }
      });

      if (hasChanges) {
        const cleaned = cleanAndDeduplicateSubcategories(userSubs, dbUserId);
        subCategoriesRef.current = cleaned;
        localStorage.setItem('dep_subcategories', JSON.stringify(cleaned));
        return cleaned;
      }
      return prev;
    });
  }, [currentSession, isCloudConnected]);

  // Fetch the registered user list on startup/login when cloud is active to sync operators list
  useEffect(() => {
    const syncSessionData = async () => {
      if (!isCloudConnected) {
        return;
      }

      try {
        const fetchedUsers = await fetchInternalUsers();
        if (fetchedUsers && fetchedUsers.length > 0) {
          setInternalUsers(fetchedUsers);
          localStorage.setItem('dep_internal_users', JSON.stringify(fetchedUsers));
        }
      } catch (err) {
        console.error("Erro ao carregar usuários cadastrados da nuvem no início:", err);
      }
    };

    syncSessionData();
  }, [isCloudConnected]);


  // Carrega o handle do arquivo de auto-backup do IndexedDB na inicialização
  useEffect(() => {
    const loadBackupHandle = async () => {
      try {
        const { getFileHandle } = await import('./lib/indexedDbBackup');
        const handle = await getFileHandle('autoBackupFile');
        if (handle) {
          console.log("Auto-backup file handle loaded on startup:", handle.name);
          setAutoBackupFileName(handle.name);
          localStorage.setItem('dep_auto_backup_file_name', handle.name);
        } else {
          if (autoBackupFileName) {
            setAutoBackupFileName(null);
            localStorage.removeItem('dep_auto_backup_file_name');
          }
        }
      } catch (err) {
        console.error("Erro ao carregar handle do auto-backup:", err);
      }
    };
    loadBackupHandle();
  }, []);

  // Manter referência atualizada para os dados do backup
  const backupDataRef = useRef({ services, expenses, subCategories, clients, internalUsers, personalExpenses });
  useEffect(() => {
    backupDataRef.current = { services, expenses, subCategories, clients, internalUsers, personalExpenses };
  }, [services, expenses, subCategories, clients, internalUsers, personalExpenses]);

  // Agendador de Auto-Backup às 16:35 todos os dias
  useEffect(() => {
    const checkAndTriggerBackup = async () => {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();

      // Alvo: exatamente 16:35
      if (hours === 16 && minutes === 35) {
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const lastBackupDate = localStorage.getItem('dep_last_auto_backup_date');

        if (lastBackupDate !== todayStr) {
          console.log("Iniciando Auto-Backup diário agendado das 16:35!");
          await runAutoBackupNow(todayStr);
        }
      }
    };

    // Executa verificação a cada 30 segundos
    const intervalId = setInterval(checkAndTriggerBackup, 30000);
    checkAndTriggerBackup();

    return () => clearInterval(intervalId);
  }, []);

  const runAutoBackupNow = async (todayStr: string) => {
    try {
      const { getFileHandle } = await import('./lib/indexedDbBackup');
      const handle = await getFileHandle('autoBackupFile');
      
      const payload = {
        services: backupDataRef.current.services,
        expenses: backupDataRef.current.expenses,
        subCategories: backupDataRef.current.subCategories,
        clients: backupDataRef.current.clients,
        internalUsers: backupDataRef.current.internalUsers,
        personalExpenses: backupDataRef.current.personalExpenses,
        version: '1.0.0',
        timestamp: new Date().toISOString()
      };
      const jsonStr = JSON.stringify(payload, null, 2);

      // Tenta gravar diretamente no arquivo físico se houver handle cadastrado
      if (handle) {
        try {
          const anyHandle = handle as any;
          const permission = await anyHandle.queryPermission({ mode: 'readwrite' });
          if (permission !== 'granted') {
            const request = await anyHandle.requestPermission({ mode: 'readwrite' });
            if (request !== 'granted') {
              throw new Error('Permissão de gravação negada');
            }
          }

          const writable = await handle.createWritable();
          await writable.write(jsonStr);
          await writable.close();

          localStorage.setItem('dep_last_auto_backup_date', todayStr);
          setLastAutoBackupDate(todayStr);
          showBackupToast('success', `Auto-Backup diário realizado com sucesso no arquivo "${handle.name}"!`);
          return;
        } catch (fileError) {
          console.warn("Falha ao gravar no handle do arquivo, usando download automático:", fileError);
        }
      }

      // Fallback: Download automático transparente em formato JSON
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(jsonStr);
      const filename = `consuldesp_autobackup_${todayStr}.json`;
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', filename);
      linkElement.click();

      localStorage.setItem('dep_last_auto_backup_date', todayStr);
      setLastAutoBackupDate(todayStr);
      showBackupToast('success', 'Auto-Backup diário gerado e baixado automaticamente com sucesso!');
    } catch (err) {
      console.error("Erro no Auto-Backup:", err);
      showBackupToast('error', 'Ocorreu um erro ao realizar o Auto-Backup diário.');
    }
  };

  const showBackupToast = (type: 'success' | 'error' | 'info', message: string) => {
    setAutoBackupStatusToast({ show: true, type, message });
    setTimeout(() => {
      setAutoBackupStatusToast(null);
    }, 8000);
  };

  const handleConfigureAutoBackup = async () => {
    const anyWindow = window as any;
    if (!anyWindow.showSaveFilePicker) {
      const defaultName = 'consuldesp_backup_automatico.json';
      localStorage.setItem('dep_auto_backup_file_name', defaultName);
      setAutoBackupFileName(defaultName);
      showBackupToast('info', 'Seu navegador não suporta gravação silenciosa. O ConsulDesp fará o download automático às 16:35 todos os dias!');
      return;
    }

    try {
      const options = {
        suggestedName: autoBackupFileName || 'consuldesp_backup_automatico.json',
        types: [{
          description: 'Arquivos JSON de Backup',
          accept: {
            'application/json': ['.json'],
          },
        }],
      };
      const handle = await anyWindow.showSaveFilePicker(options);
      if (handle) {
        const { storeFileHandle } = await import('./lib/indexedDbBackup');
        await storeFileHandle('autoBackupFile', handle);
        localStorage.setItem('dep_auto_backup_file_name', handle.name);
        setAutoBackupFileName(handle.name);
        showBackupToast('success', `Auto-Backup diário ativado e pareado com: ${handle.name}`);
        
        // Executa uma gravação de teste imediata
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        await runAutoBackupNow(todayStr);
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error("Erro ao selecionar arquivo de auto backup:", err);
        showBackupToast('error', `Erro ao configurar arquivo de backup: ${err.message || 'Tente novamente.'}`);
      }
    }
  };

  const handleDisableAutoBackup = async () => {
    try {
      const { removeFileHandle } = await import('./lib/indexedDbBackup');
      await removeFileHandle('autoBackupFile');
      localStorage.removeItem('dep_auto_backup_file_name');
      setAutoBackupFileName(null);
      showBackupToast('info', 'Auto-Backup diário desativado.');
    } catch (err) {
      console.error("Erro ao desativar auto backup:", err);
    }
  };


  // Sync handoff function for AuthModal manual triggers (e.g. fresh register)
  const handleSyncLocalData = async () => {
    setIsCloudLoading(true);
    try {
      // 1. Send all local registered users to Firestore so they are safely backed up in the cloud
      const storedInternalUsers = localStorage.getItem('dep_internal_users');
      if (storedInternalUsers) {
        const parsedUsers = JSON.parse(storedInternalUsers) as InternalUser[];
        for (const u of parsedUsers) {
          // Internal users are associated with the company account ('joao.desp')
          await saveInternalUser('joao.desp', u);
        }
      }

      // 2. If a session is active, upload their current data (services, expenses, subcategories, etc.)
      if (currentSession) {
        const dbUserId = getDbUserId(currentSession.username);
        const storedSubs = localStorage.getItem('dep_subcategories');
        const storedServices = localStorage.getItem('dep_services');
        const storedExpenses = localStorage.getItem('dep_expenses');
        const storedPersonalExpenses = localStorage.getItem('dep_personal_expenses');
        const storedClients = localStorage.getItem('dep_clients');

        const currentSubs = cleanAndDeduplicateSubcategories(storedSubs ? JSON.parse(storedSubs) : DEFAULT_SUBCATEGORIES, dbUserId);
        const currentSrvs = storedServices ? JSON.parse(storedServices) : DEFAULT_SERVICES;
        const currentExps = storedExpenses ? JSON.parse(storedExpenses) : DEFAULT_EXPENSES;
        const currentPes = storedPersonalExpenses ? JSON.parse(storedPersonalExpenses) : [];
        const currentClients = storedClients ? JSON.parse(storedClients) : [];

        await syncLocalDataToFirestore(dbUserId, {
          services: currentSrvs,
          expenses: currentExps,
          subCategories: currentSubs,
          personalExpenses: currentPes,
          clients: currentClients
        });

        localStorage.setItem('dep_subcategories', JSON.stringify(currentSubs));

        setServices(currentSrvs);
        setExpenses(currentExps);
        setSubCategories(currentSubs);
        setPersonalExpenses(currentPes);
        setClients(currentClients);
      }
    } catch (err) {
      console.error("Erro ao sincronizar dados locais com a nuvem:", err);
      throw err;
    } finally {
      setIsCloudLoading(false);
    }
  };

  // Force pull the latest data from the Firebase cloud to the local state
  const handleForceRefreshCloud = async () => {
    setIsCloudLoading(true);
    try {
      // 1. Always fetch and update the registered users list from Firestore
      const fetchedUsers = await fetchInternalUsers();
      if (fetchedUsers && fetchedUsers.length > 0) {
        setInternalUsers(fetchedUsers);
        localStorage.setItem('dep_internal_users', JSON.stringify(fetchedUsers));
      }

      // 2. Fetch business data if logged in
      if (currentSession) {
        const dbUserId = getDbUserId(currentSession.username);
        const cloudData = await fetchUserData(dbUserId, currentSession.isAdmin);
        setServices(cloudData.services);
        setExpenses(cloudData.expenses);
        rawCloudSubCategoriesRef.current = cloudData.subCategories;
        const cleanedSubs = cleanAndDeduplicateSubcategories(cloudData.subCategories, dbUserId);
        subCategoriesRef.current = cleanedSubs;
        setSubCategories(cleanedSubs);
        setPersonalExpenses(cloudData.personalExpenses || []);
        setClients(cloudData.clients || []);

        localStorage.setItem('dep_services', JSON.stringify(cloudData.services));
        localStorage.setItem('dep_expenses', JSON.stringify(cloudData.expenses));
        localStorage.setItem('dep_subcategories', JSON.stringify(cleanedSubs));
        localStorage.setItem('dep_personal_expenses', JSON.stringify(cloudData.personalExpenses || []));
        localStorage.setItem('dep_clients', JSON.stringify(cloudData.clients || []));
      }
    } catch (err) {
      console.error("Erro ao forçar atualização da nuvem:", err);
      throw err;
    } finally {
      setIsCloudLoading(false);
    }
  };

  // Sign out handoff callback - resets lists back to the local browser state
  const handleSignOutComplete = () => {
    const storedSubs = localStorage.getItem('dep_subcategories');
    const storedServices = localStorage.getItem('dep_services');
    const storedExpenses = localStorage.getItem('dep_expenses');
    const storedPersonalExpenses = localStorage.getItem('dep_personal_expenses');
    const storedClients = localStorage.getItem('dep_clients');
    
    const nextSubs = cleanAndDeduplicateSubcategories(storedSubs ? JSON.parse(storedSubs) : DEFAULT_SUBCATEGORIES);
    subCategoriesRef.current = nextSubs;
    rawCloudSubCategoriesRef.current = nextSubs;
    setSubCategories(nextSubs);
    const nextServices = storedServices ? JSON.parse(storedServices) : DEFAULT_SERVICES;
    servicesRef.current = nextServices;
    setServices(nextServices);
    setExpenses(storedExpenses ? JSON.parse(storedExpenses) : DEFAULT_EXPENSES);
    setPersonalExpenses(storedPersonalExpenses ? JSON.parse(storedPersonalExpenses) : []);
    setClients(storedClients ? JSON.parse(storedClients) : []);
  };

  // Save states helper wrappers
  const handleAddSubCategory = useCallback(async (
    name: string, 
    defaultValue: number, 
    type: 'RECEITA' | 'GASTO' = 'RECEITA',
    categoryGroup: 'SERVIÇOS' | 'PESSOAIS' | 'OUTROS' = 'SERVIÇOS'
  ) => {
    const normalizedName = normalizeSubCategoryName(name);
    const now = Date.now();

    const newSub: SubCategory = {
      id: `sub-${now}`,
      name: normalizedName,
      defaultValue: Number(defaultValue),
      type,
      categoryGroup,
      operator: currentSession?.username || 'admin',
      updatedAt: now
    };

    const updated = cleanAndDeduplicateSubcategories([...subCategoriesRef.current, newSub], currentSession?.username);
    subCategoriesRef.current = updated;
    rawCloudSubCategoriesRef.current = [...rawCloudSubCategoriesRef.current, newSub];
    setSubCategories(updated);
    localStorage.setItem('dep_subcategories', JSON.stringify(updated));

    if (currentSession && isCloudConnected) {
      try {
        await saveSubCategory(getDbUserId(currentSession.username), newSub);
      } catch (err) {
        console.error("Erro ao salvar subcategoria na nuvem:", err);
      }
    }
    return newSub;
  }, [currentSession, isCloudConnected]);

  const handleRemoveSubCategory = useCallback(async (id: string) => {
    setSubCategories(prev => {
      const subToRem = prev.find(sub => sub.id === id);
      let isFixed = false;
      if (subToRem) {
        const name = normalizeSubCategoryName(subToRem.name);
        const type = subToRem.type || 'RECEITA';
        if (type === 'RECEITA') {
          isFixed = ['PLACA', 'HONORARIO', 'HONORARIO REVENDA', 'RET. CRLV-E', 'ATPV-E'].includes(name);
        } else if (type === 'GASTO') {
          isFixed = ['PLACA'].includes(name);
        }
      }
      if (isFixed) {
        console.warn("Remoção de subcategoria fixa bloqueada pelo sistema.");
        return prev;
      }

      const updated = prev.filter(sub => sub.id !== id);
      subCategoriesRef.current = updated;
      rawCloudSubCategoriesRef.current = rawCloudSubCategoriesRef.current.filter(sub => sub.id !== id);
      localStorage.setItem('dep_subcategories', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await deleteSubCategory(id);
      } catch (err) {
        console.error("Erro ao deletar subcategoria na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleUpdateSubCategory = useCallback(async (
    id: string, 
    name: string, 
    defaultValue: number,
    categoryGroup?: 'SERVIÇOS' | 'PESSOAIS' | 'OUTROS'
  ) => {
    const normalizedName = normalizeSubCategoryName(name);
    const now = Date.now();
    const numericValue = Number(defaultValue);
    const currentList = subCategoriesRef.current;
    const targetSub = currentList.find(s => s.id === id) || rawCloudSubCategoriesRef.current.find(s => s.id === id);
    const targetType = targetSub?.type || 'RECEITA';
    const targetNormName = targetSub ? normalizeSubCategoryName(targetSub.name) : normalizedName;
    const newCategoryGroup = categoryGroup !== undefined ? categoryGroup : (targetSub?.categoryGroup || 'SERVIÇOS');
    const fixedNames = ['HONORARIO', 'HONORARIO REVENDA', 'PLACA', 'RET. CRLV-E', 'ATPV-E'];
    const dbUserId = currentSession ? getDbUserId(currentSession.username) : 'joao.desp';

    const matchesTargetSub = (sub: SubCategory) =>
      sub.id === id ||
      (targetSub !== undefined &&
        normalizeSubCategoryName(sub.name) === targetNormName &&
        (sub.type || 'RECEITA') === targetType);

    const applyUpdate = (sub: SubCategory): SubCategory => {
      const isFixed = fixedNames.includes(normalizeSubCategoryName(sub.name));
      return {
        ...sub,
        name: isFixed ? normalizeSubCategoryName(sub.name) : normalizedName,
        defaultValue: numericValue,
        categoryGroup: newCategoryGroup,
        operator: currentSession?.username || sub.operator || 'admin',
        updatedAt: now
      };
    };

    // Compute updated state synchronously BEFORE any async Firestore write so React batching can never skip saving
    const updatedList = currentList.map(sub => (matchesTargetSub(sub) ? applyUpdate(sub) : sub));
    const cleaned = cleanAndDeduplicateSubcategories(updatedList, dbUserId);
    subCategoriesRef.current = cleaned;
    setSubCategories(cleaned);
    localStorage.setItem('dep_subcategories', JSON.stringify(cleaned));

    // Collect every matching document (including any legacy duplicate IDs fetched from Firestore)
    const docsToSaveMap = new Map<string, SubCategory>();
    rawCloudSubCategoriesRef.current = rawCloudSubCategoriesRef.current.map(sub => {
      if (matchesTargetSub(sub)) {
        const next = applyUpdate(sub);
        docsToSaveMap.set(next.id, next);
        return next;
      }
      return sub;
    });
    currentList.forEach(sub => {
      if (matchesTargetSub(sub)) {
        const next = applyUpdate(sub);
        docsToSaveMap.set(next.id, next);
      }
    });
    const cleanedMatch = cleaned.find(sub =>
      sub.id === id ||
      (normalizeSubCategoryName(sub.name) === (targetSub && fixedNames.includes(targetNormName) ? targetNormName : normalizedName) &&
        (sub.type || 'RECEITA') === targetType)
    );
    if (cleanedMatch) {
      docsToSaveMap.set(cleanedMatch.id, cleanedMatch);
    }

    if (currentSession && isCloudConnected && docsToSaveMap.size > 0) {
      for (const docToSave of docsToSaveMap.values()) {
        try {
          await saveSubCategory(dbUserId, docToSave);
        } catch (err) {
          console.error("Erro ao atualizar subcategoria na nuvem:", err);
        }
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleAddService = useCallback(async (newSrv: Omit<Service, 'id' | 'totalValue'>) => {
    const total = newSrv.items.reduce((sum, item) => sum + item.value, 0);
    const service: Service = {
      ...newSrv,
      id: `srv-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      totalValue: total,
      operator: currentSession?.username || 'admin'
    };
    
    setServices(prev => {
      const updated = [service, ...prev];
      servicesRef.current = updated;
      localStorage.setItem('dep_services', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await saveService(getDbUserId(currentSession.username), service);
      } catch (err) {
        console.error("Erro ao salvar serviço na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleRemoveService = useCallback(async (id: string | string[]) => {
    const ids = Array.isArray(id) ? id : [id];
    setServices(prev => {
      const updated = prev.filter(srv => !ids.includes(srv.id));
      servicesRef.current = updated;
      localStorage.setItem('dep_services', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        for (const singleId of ids) {
          await deleteService(singleId);
        }
      } catch (err) {
        console.error("Erro ao deletar serviço na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const getLocalDateString = useCallback(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  const executeToggleServiceStatus = useCallback(async (id: string, customDate?: string) => {
    const existing = servicesRef.current.find(s => s.id === id);
    if (!existing) return;

    const updatedService: Service = {
      ...existing,
      status: (existing.status === 'PAGO' ? 'PENDENTE' : 'PAGO') as 'PAGO' | 'PENDENTE',
      ...(customDate ? { date: customDate } : {})
    };

    const nextList = servicesRef.current.map(srv => (srv.id === id ? updatedService : srv));
    servicesRef.current = nextList;
    setServices(nextList);
    localStorage.setItem('dep_services', JSON.stringify(nextList));

    if (currentSession && isCloudConnected) {
      try {
        await saveService(getDbUserId(currentSession.username), updatedService);
      } catch (err) {
        console.error("Erro ao alterar status na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleToggleServiceStatus = useCallback(async (id: string) => {
    const srv = servicesRef.current.find(s => s.id === id);
    if (!srv) return;

    if (srv.status === 'PENDENTE') {
      // Pergunta a data de pagamento
      setPendingStatusToggleId(id);
      setTogglePaymentDate(getLocalDateString());
    } else {
      // Reverte para pendente sem precisar perguntar data
      await executeToggleServiceStatus(id, srv.date);
    }
  }, [getLocalDateString, executeToggleServiceStatus]);

  const handleAddExpense = useCallback(async (description: string, category: ExpenseCategory, value: number, date: string, plate?: string, paymentMethod?: 'DINHEIRO' | 'PIX', items?: any[], id?: string) => {
    const expense: Expense = {
      id: id || `exp-${Date.now()}`,
      description,
      category,
      value,
      date,
      plate,
      paymentMethod,
      items,
      operator: currentSession?.username || 'admin'
    };
    setExpenses(prev => {
      const updated = [expense, ...prev];
      localStorage.setItem('dep_expenses', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await saveExpense(getDbUserId(currentSession.username), expense);
      } catch (err) {
        console.error("Erro ao salvar gasto na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleEditService = useCallback(async (updatedService: Service) => {
    const existingSrv = servicesRef.current.find(s => s.id === updatedService.id);
    const mergedService: Service = existingSrv
      ? { ...existingSrv, ...updatedService }
      : updatedService;

    const updated = servicesRef.current.map(s => (s.id === updatedService.id ? mergedService : s));
    servicesRef.current = updated;
    setServices(updated);
    localStorage.setItem('dep_services', JSON.stringify(updated));

    if (currentSession && isCloudConnected) {
      try {
        await saveService(getDbUserId(currentSession.username), mergedService);
      } catch (err) {
        console.error("Erro ao editar serviço na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleEditExpense = useCallback(async (updatedExpense: Expense) => {
    setExpenses(prev => {
      const updated = prev.map(e => e.id === updatedExpense.id ? updatedExpense : e);
      localStorage.setItem('dep_expenses', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await saveExpense(getDbUserId(currentSession.username), updatedExpense);
      } catch (err) {
        console.error("Erro ao editar gasto na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleRemoveExpense = useCallback(async (id: string) => {
    setExpenses(prev => {
      const updated = prev.filter(exp => exp.id !== id);
      localStorage.setItem('dep_expenses', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await deleteExpense(id);
      } catch (err) {
        console.error("Erro ao deletar gasto na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleAddPersonalExpense = useCallback(async (peData: Omit<PersonalExpense, 'id'>) => {
    const pe: PersonalExpense = {
      ...peData,
      id: `pe-${Date.now()}`,
      operator: currentSession?.username || 'admin'
    };
    setPersonalExpenses(prev => {
      const updated = [pe, ...prev];
      localStorage.setItem('dep_personal_expenses', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await savePersonalExpense(getDbUserId(currentSession.username), pe);
      } catch (err) {
        console.error("Erro ao salvar gasto pessoal na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleEditPersonalExpense = useCallback(async (updatedPe: PersonalExpense) => {
    setPersonalExpenses(prev => {
      const updated = prev.map(p => p.id === updatedPe.id ? updatedPe : p);
      localStorage.setItem('dep_personal_expenses', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await savePersonalExpense(getDbUserId(currentSession.username), updatedPe);
      } catch (err) {
        console.error("Erro ao editar gasto pessoal na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleRemovePersonalExpense = useCallback(async (id: string) => {
    setPersonalExpenses(prev => {
      const updated = prev.filter(p => p.id !== id);
      localStorage.setItem('dep_personal_expenses', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await deletePersonalExpense(id);
      } catch (err) {
        console.error("Erro ao deletar gasto pessoal na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleAddClient = useCallback(async (clientData: Omit<Client, 'id'>) => {
    const client: Client = {
      ...clientData,
      id: `cli-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      operator: currentSession?.username || 'admin'
    };

    setClients(prev => {
      const updated = [...prev, client].sort((a, b) => a.name.localeCompare(b.name));
      localStorage.setItem('dep_clients', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await saveClient(getDbUserId(currentSession.username), client);
      } catch (err) {
        console.error("Erro ao salvar cliente na nuvem:", err);
      }
    }
    return client;
  }, [currentSession, isCloudConnected]);

  const handleRemoveClient = useCallback(async (id: string) => {
    setClients(prev => {
      const updated = prev.filter(c => c.id !== id);
      localStorage.setItem('dep_clients', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await deleteClient(id);
      } catch (err) {
        console.error("Erro ao deletar cliente na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleUpdateClient = useCallback(async (updatedClient: Client) => {
    setClients(prev => {
      const updated = prev.map(c => c.id === updatedClient.id ? updatedClient : c).sort((a, b) => a.name.localeCompare(b.name));
      localStorage.setItem('dep_clients', JSON.stringify(updated));
      return updated;
    });

    if (currentSession && isCloudConnected) {
      try {
        await saveClient(getDbUserId(currentSession.username), updatedClient);
      } catch (err) {
        console.error("Erro ao atualizar cliente na nuvem:", err);
      }
    }
  }, [currentSession, isCloudConnected]);

  const handleAddOperator = useCallback(async (opData: Omit<InternalUser, 'id' | 'createdAt'>) => {
    const newOp: InternalUser = {
      ...opData,
      id: `usr-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      createdAt: new Date().toISOString()
    };

    setInternalUsers(prev => {
      const updatedUsers = [...prev, newOp];
      localStorage.setItem('dep_internal_users', JSON.stringify(updatedUsers));
      return updatedUsers;
    });

    if (isCloudConnected) {
      try {
        await saveInternalUser('joao.desp', newOp);
      } catch (err) {
        console.error("Erro ao salvar operador na nuvem:", err);
      }
    }
  }, [isCloudConnected]);

  const handleUpdateOperator = useCallback(async (updatedOp: InternalUser) => {
    setInternalUsers(prev => {
      const updatedUsers = prev.map(u => u.id === updatedOp.id ? updatedOp : u);
      localStorage.setItem('dep_internal_users', JSON.stringify(updatedUsers));
      return updatedUsers;
    });

    if (isCloudConnected) {
      try {
        await saveInternalUser('joao.desp', updatedOp);
      } catch (err) {
        console.error("Erro ao atualizar operador na nuvem:", err);
      }
    }
  }, [isCloudConnected]);

  const handleDeleteOperator = useCallback(async (id: string) => {
    setInternalUsers(prev => {
      const updatedUsers = prev.filter(u => u.id !== id);
      localStorage.setItem('dep_internal_users', JSON.stringify(updatedUsers));
      return updatedUsers;
    });

    if (isCloudConnected) {
      try {
        await deleteInternalUser(id);
      } catch (err) {
        console.error("Erro ao excluir operador na nuvem:", err);
      }
    }
  }, [isCloudConnected]);

  const handleImportBackup = useCallback(async (parsedData: { 
    services: Service[]; 
    expenses: Expense[]; 
    subCategories: SubCategory[];
    clients?: Client[];
    internalUsers?: InternalUser[];
    personalExpenses?: PersonalExpense[];
  }) => {
    const cleanedImportedSubs = cleanAndDeduplicateSubcategories(
      parsedData.subCategories || [],
      currentSession ? getDbUserId(currentSession.username) : undefined
    );
    servicesRef.current = parsedData.services || [];
    subCategoriesRef.current = cleanedImportedSubs;
    rawCloudSubCategoriesRef.current = cleanedImportedSubs;

    setServices(parsedData.services);
    setExpenses(parsedData.expenses);
    setSubCategories(cleanedImportedSubs);

    localStorage.setItem('dep_services', JSON.stringify(parsedData.services));
    localStorage.setItem('dep_expenses', JSON.stringify(parsedData.expenses));
    localStorage.setItem('dep_subcategories', JSON.stringify(cleanedImportedSubs));

    if (parsedData.clients) {
      setClients(parsedData.clients);
      localStorage.setItem('dep_clients', JSON.stringify(parsedData.clients));
    }
    if (parsedData.internalUsers) {
      setInternalUsers(parsedData.internalUsers);
      localStorage.setItem('dep_internal_users', JSON.stringify(parsedData.internalUsers));
    }
    if (parsedData.personalExpenses) {
      setPersonalExpenses(parsedData.personalExpenses);
      localStorage.setItem('dep_personal_expenses', JSON.stringify(parsedData.personalExpenses));
    }

    if (currentSession && isCloudConnected) {
      try {
        const dbUserId = getDbUserId(currentSession.username);
        await syncLocalDataToFirestore(dbUserId, parsedData);
        if (parsedData.internalUsers) {
          for (const u of parsedData.internalUsers) {
            await saveInternalUser('joao.desp', u);
          }
        }
      } catch (err) {
        console.error("Erro ao sincronizar backup importado na nuvem:", err);
      }
    }

    // Se o auto-backup não estiver configurado, sugere a ativação após carregar a importação
    if (!localStorage.getItem('dep_auto_backup_file_name')) {
      setTimeout(() => {
        setIsSuggestAutoBackupOpen(true);
      }, 800);
    }
  }, [currentSession, isCloudConnected]);

  const handleLogoutInternalSession = useCallback(() => {
    setCurrentSession(null);
    localStorage.removeItem('dep_current_session');
    setCurrentTab('dashboard');
  }, []);

  // Reference to track the timestamp of the last cloud sync triggered by entering 'reports-general'
  const lastReportsRefreshRef = useRef<number>(0);

  // Switch tab and close drawer helper
  const handleNavigate = useCallback((tab: string, initialStatus?: string) => {
    let targetTab = tab;
    // Restrict admin-only tabs for non-admin operators
    if (!currentSession?.isAdmin && (targetTab === 'operators' || targetTab === 'consulpdf')) {
      targetTab = 'reports-general';
    }
    setCurrentTab(targetTab);
    setIsMobileSidebarOpen(false);
    if (targetTab === 'reports-pending') {
      setInitialStatusFilter('PENDENTE');
    } else if (initialStatus) {
      setInitialStatusFilter(initialStatus);
    } else {
      setInitialStatusFilter('all');
    }

    // Auto-refresh data from cloud when entering 'reports-general' with at least 120s cooldown
    if (targetTab === 'reports-general' && isCloudConnected && currentSession) {
      const now = Date.now();
      const elapsed = now - lastReportsRefreshRef.current;
      if (elapsed >= 120000) { // pelo menos 120 segundos
        lastReportsRefreshRef.current = now;
        handleForceRefreshCloud().catch(err => {
          console.warn("Erro ao sincronizar dados da nuvem ao abrir Relatório Geral:", err);
        });
      }
    }
  }, [currentSession, isCloudConnected, handleForceRefreshCloud]);

  const handleOpenAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const handleCloseAuthModal = useCallback(() => setIsAuthModalOpen(false), []);
  const handleOpenNewServiceModal = useCallback(() => handleNavigate('services'), [handleNavigate]);
  const handleOpenNewExpenseModal = useCallback(() => handleNavigate('expenses'), [handleNavigate]);

  // Safety redirect: ensure non-admin operator cannot access restricted tabs
  useEffect(() => {
    if (currentSession && !currentSession.isAdmin && (currentTab === 'operators' || currentTab === 'consulpdf')) {
      setCurrentTab('reports-general');
    }
  }, [currentSession, currentTab]);

  if (!currentSession) {
    return (
      <>
        <LoginScreen
          onLoginSuccess={(session) => {
            setCurrentSession(session);
            localStorage.setItem('dep_current_session', JSON.stringify(session));
            setWelcomeUser(session.fullName);
            // Fetch and sync data right after login
            handleFetchAndSyncOnLogin(session);
            setTimeout(() => {
              setWelcomeUser(null);
            }, 6000);
          }}
          internalUsers={internalUsers}
          onImportBackup={handleImportBackup}
          isCloudConnected={isCloudConnected}
          onToggleCloudConnected={setIsCloudConnected}
          onPullCloudData={handleForceRefreshCloud}
          onPushCloudData={handleSyncLocalData}
          isCloudLoading={isCloudLoading}
        />
        
        {/* Cloud Authentication & Coordination Panel overlay */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          currentUser={currentUser}
          onSyncLocalData={handleSyncLocalData}
          onForceRefreshCloud={handleForceRefreshCloud}
          isSyncing={isCloudLoading}
          onSignOutComplete={handleSignOutComplete}
          isAdmin={currentSession?.isAdmin || false}
        />
      </>
    );
  }

  return (
    <div className="flex h-screen bg-[#0F1115] text-slate-100 overflow-hidden font-sans">
      {/* Floating Welcome Notification */}
      <AnimatePresence>
        {welcomeUser && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-[#161B22]/95 border-2 border-emerald-500/30 px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3.5 max-w-sm sm:max-w-md w-full backdrop-blur-md"
          >
            <div className="p-2.5 bg-emerald-600 rounded-xl text-white shadow-lg shadow-emerald-500/20">
              <Users size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Acesso Liberado</h4>
              <p className="text-xs text-white mt-0.5 leading-snug">
                Seja bem vindo novamente, <span className="font-bold text-emerald-400">{welcomeUser}</span>!
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Sidebar - Desktop Layout */}
      <div className="hidden lg:flex shrink-0">
        <Sidebar
          currentTab={currentTab}
          onNavigate={handleNavigate}
          services={filteredServices}
          expenses={filteredExpenses}
          subCategories={filteredSubCategories}
          clients={filteredClients}
          internalUsers={internalUsers}
          personalExpenses={filteredPersonalExpenses}
          onImportData={handleImportBackup}
          currentUser={currentUser}
          onOpenAuthModal={handleOpenAuthModal}
          isCloudLoading={isCloudLoading}
          currentSession={currentSession}
          onLogoutInternalSession={handleLogoutInternalSession}
          isCloudConnected={isCloudConnected}
          autoBackupFileName={autoBackupFileName}
          onConfigureAutoBackup={handleConfigureAutoBackup}
          onDisableAutoBackup={handleDisableAutoBackup}
          onForceRefreshCloud={handleForceRefreshCloud}
        />
      </div>

      {/* Mobile Drawer Slide Panel overlay */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div 
            onClick={() => setIsMobileSidebarOpen(false)} 
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
          ></div>
          <div className="relative flex w-full max-w-xs flex-col bg-zinc-950 animate-slideRight">
            <div className="absolute right-3.5 top-3.5 p-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400">
              <button onClick={() => setIsMobileSidebarOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <Sidebar
              currentTab={currentTab}
              onNavigate={handleNavigate}
              services={filteredServices}
              expenses={filteredExpenses}
              subCategories={filteredSubCategories}
              clients={filteredClients}
              internalUsers={internalUsers}
              personalExpenses={filteredPersonalExpenses}
              onImportData={handleImportBackup}
              currentUser={currentUser}
              onOpenAuthModal={handleOpenAuthModal}
              isCloudLoading={isCloudLoading}
              currentSession={currentSession}
              onLogoutInternalSession={handleLogoutInternalSession}
              isCloudConnected={isCloudConnected}
              autoBackupFileName={autoBackupFileName}
              onConfigureAutoBackup={handleConfigureAutoBackup}
              onDisableAutoBackup={handleDisableAutoBackup}
              onForceRefreshCloud={handleForceRefreshCloud}
            />
          </div>
        </div>
      )}

      {/* Main viewport area panel */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Unified Top Header Bar */}
        <header className="h-14 bg-[#161B22] border-b border-slate-800 px-4 flex items-center justify-between text-white shrink-0 shadow-md">
          <div className="flex items-center gap-3">
            {/* Mobile Sidebar Toggle */}
            <button 
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-1 px-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-emerald-400 cursor-pointer"
            >
              <Menu size={20} />
            </button>
            
            <div className="flex items-center gap-2">
              <SystemLogo size={22} className="animate-pulse border-none rounded" />
              <span className="text-xs font-black font-mono tracking-wider text-slate-200 hidden sm:inline">CONSULDESP FINANCEIRO</span>
              <span className="text-xs font-bold text-slate-400 lg:inline hidden">/</span>
              {/* Tab indicator */}
              <span className="text-[10px] sm:text-xs font-black uppercase bg-emerald-950/40 text-emerald-400 px-2.5 py-1 rounded-xl border border-emerald-900/50">
                {currentTab === 'dashboard' ? 'Painel Geral' :
                 currentTab === 'services' ? 'Serviços' :
                 currentTab === 'expenses' ? 'Registro de Gastos' :
                 currentTab === 'subcategories' ? 'Subcategorias' :
                 currentTab === 'clients' ? 'Clientes' :
                 currentTab === 'operators' ? 'Operadores' :
                 currentTab === 'reports-general' ? 'Relatório Geral' :
                 currentTab === 'reports-services' ? (currentSession?.isAdmin ? 'Relatório de Serviços' : 'Relatório de Entrada') :
                 currentTab === 'reports-expenses' ? 'Relatório de Saídas' :
                 currentTab === 'reports-pending' ? 'Relatório de Pendências' :
                 currentTab === 'reports-check' ? 'Relatório de Conferência' :
                 currentTab === 'reports-comparative' ? 'Relatório Comparativo' :
                 currentTab === 'consulpdf' ? 'ConsulPDF' :
                 currentTab.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Active User Name */}
            {currentSession && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0F1115] border border-slate-800 text-slate-300 text-[10px] md:text-xs font-semibold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                <span className="max-w-[100px] md:max-w-[150px] truncate">{currentSession.fullName}</span>
              </div>
            )}

            {/* Theme Toggle Button */}
            <button
              onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-xl bg-[#0F1115] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-emerald-400 cursor-pointer transition-all flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              title={theme === 'dark' ? 'Mudar para Modo Claro (Verde Água)' : 'Mudar para Modo Escuro'}
            >
              {theme === 'dark' ? (
                <>
                  <Sun size={14} className="text-amber-400" />
                  <span className="hidden md:inline text-[10px]">Claro</span>
                </>
              ) : (
                <>
                  <Moon size={14} className="text-indigo-400" />
                  <span className="hidden md:inline text-[10px]">Escuro</span>
                </>
              )}
            </button>

            {/* Logout/Disconnect Button */}
            <button
              onClick={handleLogoutInternalSession}
              className="p-2 px-3 rounded-xl bg-[#0F1115] hover:bg-rose-950/30 border border-slate-800 hover:border-rose-900 text-slate-300 hover:text-rose-400 cursor-pointer transition-all flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              title="Sair da Sessão (Log Out)"
            >
              <LogOut size={14} />
              <span className="hidden md:inline text-[10px]">Sair</span>
            </button>
          </div>
        </header>

        {/* Scrollable primary router layout view */}
        <main className="flex-1 overflow-y-auto px-4 py-8 sm:px-6 md:px-8 max-w-7xl mx-auto w-full">
          <ErrorBoundary key={currentTab} fallbackTitle="Ocorreu um erro ao carregar este módulo">

          {/* Keep Dashboard mounted in DOM with hidden class to preserve all memoized charts and eliminate transition lag */}
          <div className={currentTab === 'dashboard' ? '' : 'hidden'}>
            <Dashboard
              services={filteredServices}
              expenses={filteredExpenses}
              subCategories={filteredSubCategories}
              onNavigate={handleNavigate}
              onOpenNewServiceModal={handleOpenNewServiceModal}
              onOpenNewExpenseModal={handleOpenNewExpenseModal}
              currentSession={currentSession}
            />
          </div>

          {currentTab.startsWith('reports') && (
            <div className="mb-6 border-b border-slate-800 pb-4 select-none">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-white uppercase font-sans">
                    {currentTab === 'reports-general' && 'Relatório Geral (Consolidado)'}
                    {currentTab === 'reports-services' && 'Relatório de Serviços Lançados'}
                    {currentTab === 'reports-expenses' && 'Relatório de Saídas / Despesas'}
                    {currentTab === 'reports-pending' && 'Relatório de Pendências / Contas a Receber'}
                    {currentTab === 'reports-check' && 'Relatório de Conferência'}
                    {currentTab === 'reports-comparative' && 'Relatório Comparativo de Períodos'}
                  </h1>
                  <p className="text-slate-400 text-xs mt-0.5">
                    {currentTab === 'reports-general' && 'Confira o demonstrativo do balanço de caixa do seu despachante.'}
                    {currentTab === 'reports-services' && 'Visualize o arquivo completo dos serviços prestados e das subtaxas.'}
                    {currentTab === 'reports-expenses' && 'Acompanhe as saídas detalhadas de gastos e despesas.'}
                    {currentTab === 'reports-pending' && 'Acompanhe a lista completa de lançamentos e serviços com faturas pendentes.'}
                    {currentTab === 'reports-check' && 'Acompanhamento direto por placa para Taxa Detran, Vistoria, Placa e Ass. Digital — confira o que recebeu sem pagar e o que pagou sem receber.'}
                    {currentTab === 'reports-comparative' && 'Compare o faturamento, as saídas e os quantitativos entre dois períodos distintos.'}
                  </p>
                </div>
              </div>
 
              {/* Sub tabs pills */}
              <div className="flex flex-wrap bg-[#161B22] p-1.5 rounded-xl border border-slate-850 gap-1.5 w-full sm:w-max">
                <button
                  onClick={() => handleNavigate('reports-general')}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    currentTab === 'reports-general'
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                  }`}
                >
                  Relatório Geral
                </button>
                <button
                  onClick={() => handleNavigate('reports-services')}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    currentTab === 'reports-services'
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                  }`}
                >
                  Relatório de Serviços
                </button>
                <button
                  onClick={() => handleNavigate('reports-expenses')}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    currentTab === 'reports-expenses'
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                  }`}
                >
                  Relatório de Saídas
                </button>
                <button
                  onClick={() => handleNavigate('reports-pending')}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    currentTab === 'reports-pending'
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                  }`}
                >
                  Relatório de Pendências
                </button>
                <button
                  onClick={() => handleNavigate('reports-check')}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    currentTab === 'reports-check'
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                  }`}
                >
                  Relatório de Conferência
                </button>
                <button
                  onClick={() => handleNavigate('reports-comparative')}
                  className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition-all cursor-pointer ${
                    currentTab === 'reports-comparative'
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                  }`}
                >
                  Relatório Comparativo
                </button>
              </div>
            </div>
          )}

          <div className={currentTab === 'services' ? '' : 'hidden'}>
            <Services
              services={filteredServices}
              subCategories={filteredSubCategories}
              clients={filteredClients}
              onAddSubCategory={handleAddSubCategory}
              onAddService={handleAddService}
              onRemoveService={handleRemoveService}
              onToggleServiceStatus={handleToggleServiceStatus}
              onEditService={handleEditService}
              viewMode="form"
            />
          </div>

          {(currentTab === 'reports-services' || currentTab === 'reports-pending') && (
            <Services
              key={currentTab}
              services={filteredServices}
              subCategories={filteredSubCategories}
              clients={filteredClients}
              onAddSubCategory={handleAddSubCategory}
              onAddService={handleAddService}
              onRemoveService={handleRemoveService}
              onToggleServiceStatus={handleToggleServiceStatus}
              onEditService={handleEditService}
              viewMode="list"
              initialStatusFilter={initialStatusFilter}
              isPendingReport={currentTab === 'reports-pending'}
              onRedirectToForm={handleOpenNewServiceModal}
            />
          )}

          {currentTab === 'clients' && (
            <Clients
              clients={filteredClients}
              onAddClient={handleAddClient}
              onRemoveClient={handleRemoveClient}
              onUpdateClient={handleUpdateClient}
            />
          )}

          {currentTab === 'subcategories' && (
            <SubCategories
              subCategories={filteredSubCategories}
              onAddSubCategory={handleAddSubCategory}
              onRemoveSubCategory={handleRemoveSubCategory}
              onEditSubCategory={handleUpdateSubCategory}
            />
          )}

          <div className={currentTab === 'expenses' ? '' : 'hidden'}>
            <Expenses
              expenses={filteredExpenses}
              subCategories={filteredSubCategories}
              onAddSubCategory={handleAddSubCategory}
              onAddExpense={handleAddExpense}
              onRemoveExpense={handleRemoveExpense}
              onEditExpense={handleEditExpense}
              viewMode="form"
            />
          </div>

          {currentTab === 'reports-expenses' && (
            <Expenses
              expenses={filteredExpenses}
              subCategories={filteredSubCategories}
              onAddSubCategory={handleAddSubCategory}
              onAddExpense={handleAddExpense}
              onRemoveExpense={handleRemoveExpense}
              onEditExpense={handleEditExpense}
              viewMode="list"
              onRedirectToForm={handleOpenNewExpenseModal}
            />
          )}

          {currentTab === 'reports-general' && (
            <Reports
              services={filteredServices}
              expenses={filteredExpenses}
              subCategories={filteredSubCategories}
              clients={filteredClients}
              onRefreshCloud={handleForceRefreshCloud}
              isCloudLoading={isCloudLoading}
            />
          )}

          {currentTab === 'reports-comparative' && (
            <ReportsComparative
              services={filteredServices}
              expenses={filteredExpenses}
              subCategories={filteredSubCategories}
              currentSession={currentSession}
            />
          )}

          {currentTab === 'operators' && currentSession?.isAdmin && (
            <Operators
              internalUsers={internalUsers}
              onAddOperator={handleAddOperator}
              onUpdateOperator={handleUpdateOperator}
              onDeleteOperator={handleDeleteOperator}
            />
          )}

          {currentTab === 'consulpdf' && currentSession?.isAdmin && <ConsulPDF />}

          {currentTab === 'reports-check' && (
            <ProcessCheck
              services={filteredServices}
              expenses={filteredExpenses}
              clients={filteredClients}
              onNavigate={handleNavigate}
              dbUserId={getDbUserId(currentSession?.username)}
              isCloudConnected={isCloudConnected}
            />
          )}
          </ErrorBoundary>
        </main>
      </div>

      {/* Cloud Authentication & Coordination Panel overlay */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={handleCloseAuthModal}
        currentUser={currentUser}
        onSyncLocalData={handleSyncLocalData}
        onForceRefreshCloud={handleForceRefreshCloud}
        isSyncing={isCloudLoading}
        onSignOutComplete={handleSignOutComplete}
        isAdmin={currentSession?.isAdmin || false}
      />

      {/* Auto-Backup Suggestion Modal after first Import */}
      <AnimatePresence>
        {isSuggestAutoBackupOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#161B22] border-2 border-emerald-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col p-6 relative"
            >
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-emerald-500 to-teal-400"></div>
              
              <div className="text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center text-emerald-400">
                  <Bell size={24} className="animate-bounce" />
                </div>
                
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold text-emerald-400 uppercase tracking-widest block">
                    Backup Importado com Sucesso!
                  </span>
                  <h3 className="text-sm font-black text-white leading-relaxed uppercase tracking-wide">
                    Ativar Auto-Backup Inteligente?
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Deseja configurar este local para que o sistema salve e substitua seus dados automaticamente todos os dias às 16:35, de forma 100% silenciosa?
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setIsSuggestAutoBackupOpen(false)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white font-bold text-xs uppercase cursor-pointer transition-all active:scale-[0.98]"
                  >
                    Não, obrigado
                  </button>
                  <button
                    onClick={async () => {
                      setIsSuggestAutoBackupOpen(false);
                      await handleConfigureAutoBackup();
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase cursor-pointer transition-all shadow-lg shadow-emerald-650/20 active:scale-[0.98]"
                  >
                    Sim, Ativar
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast Notification for Auto-Backup Status */}
      <AnimatePresence>
        {autoBackupStatusToast?.show && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 20, x: '-50%' }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-3 max-w-sm sm:max-w-md w-full border backdrop-blur-md ${
              autoBackupStatusToast.type === 'success' 
                ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-200' 
                : autoBackupStatusToast.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/30 text-rose-200'
                : 'bg-slate-900/90 border-slate-800 text-slate-200'
            }`}
          >
            <div className={`p-1.5 rounded-lg text-white shrink-0 ${
              autoBackupStatusToast.type === 'success' 
                ? 'bg-emerald-600' 
                : autoBackupStatusToast.type === 'error'
                ? 'bg-rose-600'
                : 'bg-slate-600'
            }`}>
              <Coins size={14} className="animate-pulse" />
            </div>
            <p className="text-xs font-semibold flex-1 leading-snug">
              {autoBackupStatusToast.message}
            </p>
            <button 
              onClick={() => setAutoBackupStatusToast(null)}
              className="text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Payment Date Selection Modal */}
      <AnimatePresence>
        {pendingStatusToggleId !== null && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#161B22] border-2 border-emerald-500/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col p-6 relative"
            >
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-emerald-500 to-teal-400"></div>
              
              <div className="space-y-4">
                <div className="mx-auto w-12 h-12 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center text-emerald-400">
                  <Calendar size={24} />
                </div>
                
                <div className="space-y-1 text-center">
                  <span className="text-[10px] font-extrabold text-emerald-400 uppercase tracking-widest block">
                    Confirmar Recebimento
                  </span>
                  <h3 className="text-sm font-black text-white leading-relaxed uppercase tracking-wide">
                    Selecionar Data de Pagamento
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Escolha a data em que este pagamento foi realmente efetuado para fins de contabilização no fluxo de caixa.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="toggle-pay-date" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                    Data do Pagamento
                  </label>
                  <input
                    type="date"
                    id="toggle-pay-date"
                    value={togglePaymentDate}
                    onChange={(e) => setTogglePaymentDate(e.target.value)}
                    className="w-full bg-[#0F1115] border border-slate-850 focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none transition-all font-mono"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setPendingStatusToggleId(null)}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white font-bold text-xs uppercase cursor-pointer transition-all active:scale-[0.98]"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={async () => {
                      const id = pendingStatusToggleId;
                      setPendingStatusToggleId(null);
                      await executeToggleServiceStatus(id, togglePaymentDate);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase cursor-pointer transition-all shadow-lg shadow-emerald-650/20 active:scale-[0.98]"
                  >
                    Confirmar Pago
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}

