import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  collection,
  addDoc,
} from 'firebase/firestore';
import {
  Sparkles,
  Utensils,
  AlertTriangle,
  CheckCircle2,
  Wine,
  GlassWater,
  ShoppingBag,
  Users,
  Plus,
  Trash2,
  Search,
  PieChart,
  ShieldAlert,
  Calculator,
  Edit3,
  Check,
  X,
  RefreshCw,
  Info,
  ChefHat,
  Award,
} from 'lucide-react';

// ==========================================
// 1. CONFIGURAZIONE FIREBASE (FUORI COMPONENTE)
// ==========================================
const firebaseConfig =
  typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : {
        apiKey: 'AIzaSyDvH_A5n25O4A9HaE6pkY60BzUTnbFBxyc',
        authDomain: 'capodanno-imperia-2026.firebaseapp.com',
        projectId: 'capodanno-imperia-2026',
      };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'capodanno-imperia-2026';

// ==========================================
// 2. COSTANTI E DATI DI BASE DEL GRUPPO
// ==========================================
const PARTICIPANTS_LIST = [
  'Alessio',
  'Riko',
  'Andrea',
  'Chiara',
  'Edo',
  'Franci',
  'Manu',
  'Mare',
  'Matilde',
  'Serena',
  'Tinni',
  'Dede',
  'Greta',
  'Viola',
  'Giorgia',
  'Fabio',
  'Martina',
  'Chantal',
  'Fede',
];

const DISH_CATEGORIES = [
  { id: 'Antipasto', label: 'Antipasto', color: 'bg-amber-500', text: 'text-amber-300', border: 'border-amber-500/40', idealPct: 62 },
  { id: 'Primo', label: 'Primo', color: 'bg-emerald-500', text: 'text-emerald-300', border: 'border-emerald-500/40', idealPct: 22 },
  { id: 'Dolce', label: 'Dolce', color: 'bg-rose-500', text: 'text-rose-300', border: 'border-rose-500/40', idealPct: 16 },
  { id: 'Altro', label: 'Altro', color: 'bg-sky-500', text: 'text-sky-300', border: 'border-sky-500/40', idealPct: 0 },
];

const QUICK_ALLERGIES = [
  'Glutine / Celiachia',
  'Lattosio',
  'Frutta a guscio',
  'Crostacei / Pesce',
  'Uova',
  'Vegetariano',
  'Vegano',
];

const EXPENSE_CATEGORIES = [
  {
    id: 'Utensili & Varie',
    label: 'Utensili & Varie (Piatti, bicchieri, ghiaccio...)',
    splitRule: 'Tutti (19)',
    icon: ShoppingBag,
    badgeClass: 'bg-slate-700/80 text-slate-200 border-slate-500/40',
  },
  {
    id: 'Bevande Analcoliche',
    label: 'Bevande Analcoliche (Acqua, bibite, succhi)',
    splitRule: 'Tutti (19)',
    icon: GlassWater,
    badgeClass: 'bg-sky-900/60 text-sky-200 border-sky-500/40',
  },
  {
    id: 'Bevande Alcoliche',
    label: 'Bevande Alcoliche (Spumante, vino, birra, gin...)',
    splitRule: 'Solo chi beve',
    icon: Wine,
    badgeClass: 'bg-amber-900/60 text-amber-200 border-amber-500/40',
  },
];

// ==========================================
// 3. FUNZIONI DI UTILITÀ E ANALISI SIMILARITÀ
// ==========================================
const STOP_WORDS = new Set([
  'con', 'al', 'alla', 'alle', 'agli', 'ai', 'del', 'della', 'delle', 'degli',
  'dei', 'di', 'da', 'in', 'su', 'per', 'e', 'ed', 'o', 'il', 'lo', 'la', 'i',
  'gli', 'le', 'un', 'uno', 'una', 'fatti', 'fatte', 'fatto', 'casa', 'tipo',
  'misto', 'misti', 'miste', 'piccoli', 'piccole', 'mini', 'al', 'forno'
]);

function normalizeText(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
}

function extractKeywords(dishName) {
  const words = normalizeText(dishName).split(/\s+/);
  return words.filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function areDishesSimilar(nameA, nameB) {
  const normA = normalizeText(nameA);
  const normB = normalizeText(nameB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 4 && normB.includes(normA)) return true;
  if (normB.length >= 4 && normA.includes(normB)) return true;

  const kwA = extractKeywords(nameA);
  const kwB = extractKeywords(nameB);
  if (kwA.length === 0 || kwB.length === 0) return false;

  // Controlla parole chiave uguali o radici comuni (es. pizzette/pizza, torte/torta)
  for (const a of kwA) {
    for (const b of kwB) {
      if (a === b) return true;
      if (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) {
        return true;
      }
    }
  }
  return false;
}

function formatEuro(amount) {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount || 0);
}

// ==========================================
// 4. COMPONENTE PRINCIPALE APP
// ==========================================
export default function App() {
  // Stato Auth & Sync
  const [user, setUser] = useState(null);
  const [isSyncing, setIsSyncing] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);

  // Dati condivisi da Firestore
  const [profilesMap, setProfilesMap] = useState({});
  const [expensesList, setExpensesList] = useState([]);

  // Navigazione e filtri UI
  const [activeTab, setActiveTab] = useState('menu'); // 'menu' | 'balance' | 'expenses'
  const [selectedPerson, setSelectedPerson] = useState('Alessio');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'complete' | 'incomplete'

  // Stato form locale per la persona selezionata
  const [dish1Name, setDish1Name] = useState('');
  const [dish1Cat, setDish1Cat] = useState('Antipasto');
  const [dish2Name, setDish2Name] = useState('');
  const [dish2Cat, setDish2Cat] = useState('Antipasto');
  const [selectedAllergies, setSelectedAllergies] = useState([]);
  const [customAllergy, setCustomAllergy] = useState('');
  const [drinksAlcohol, setDrinksAlcohol] = useState(true);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Stato form nuova spesa comune
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState('Bevande Alcoliche');
  const [expPaidBy, setExpPaidBy] = useState('Mare');
  const [isAddingExpense, setIsAddingExpense] = useState(false);

  // Modale conferma azioni distruttive (no window.confirm!)
  const [confirmModal, setConfirmModal] = useState(null);

  const showToast = (text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  };

  // ------------------------------------------
  // EFFETTO 1: Autenticazione Firebase
  // ------------------------------------------
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Errore autenticazione:', err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // ------------------------------------------
  // EFFETTO 2: Listener Firestore in tempo reale
  // ------------------------------------------
  useEffect(() => {
    if (!user) return;

    const profilesCol = collection(db, 'artifacts', appId, 'public', 'data', 'profiles');
    const expensesCol = collection(db, 'artifacts', appId, 'public', 'data', 'expenses');

    const unsubProfiles = onSnapshot(
      profilesCol,
      (snapshot) => {
        const nextMap = {};
        snapshot.forEach((docSnap) => {
          nextMap[docSnap.id] = docSnap.data();
        });
        setProfilesMap(nextMap);
        setIsSyncing(false);
      },
      (error) => {
        console.error('Errore lettura profili:', error);
        setIsSyncing(false);
      }
    );

    const unsubExpenses = onSnapshot(
      expensesCol,
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setExpensesList(list);
      },
      (error) => {
        console.error('Errore lettura spese:', error);
      }
    );

    return () => {
      unsubProfiles();
      unsubExpenses();
    };
  }, [user]);

  // ------------------------------------------
  // SINCRONIZZA FORM QUANDO CAMBIA PERSONA SELEZIONATA
  // ------------------------------------------
  useEffect(() => {
    const current = profilesMap[selectedPerson] || {};
    const dishes = current.dishes || [];
    setDish1Name(dishes[0]?.name || '');
    setDish1Cat(dishes[0]?.category || 'Antipasto');
    setDish2Name(dishes[1]?.name || '');
    setDish2Cat(dishes[1]?.category || 'Antipasto');
    setSelectedAllergies(current.allergies || []);
    setCustomAllergy(current.customAllergy || '');
    setDrinksAlcohol(current.drinksAlcohol !== undefined ? current.drinksAlcohol : true);
  }, [selectedPerson, profilesMap]);

  // ------------------------------------------
  // SALVATAGGIO PROFILO PARTECIPANTE SU FIRESTORE
  // ------------------------------------------
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user) return;
    setIsSavingProfile(true);

    const dishes = [];
    if (dish1Name.trim()) {
      dishes.push({ name: dish1Name.trim(), category: dish1Cat });
    }
    if (dish2Name.trim()) {
      dishes.push({ name: dish2Name.trim(), category: dish2Cat });
    }

    const payload = {
      name: selectedPerson,
      dishes,
      allergies: selectedAllergies,
      customAllergy: customAllergy.trim(),
      drinksAlcohol,
      updatedAt: Date.now(),
    };

    try {
      const ref = doc(db, 'artifacts', appId, 'public', 'data', 'profiles', selectedPerson);
      await setDoc(ref, payload);
      showToast(`Scelte salvate per ${selectedPerson}!`);
    } catch (err) {
      console.error('Errore salvataggio profilo:', err);
      showToast('Errore durante il salvataggio.', 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const toggleAllergyTag = (tag) => {
    setSelectedAllergies((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  // ------------------------------------------
  // GESTIONE SPESE COMUNI
  // ------------------------------------------
  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!user) return;
    const parsed = parseFloat(expAmount.replace(',', '.'));
    if (!expDesc.trim() || isNaN(parsed) || parsed <= 0) {
      showToast('Inserisci una descrizione e un importo valido.', 'error');
      return;
    }

    setIsAddingExpense(true);
    try {
      const expensesCol = collection(db, 'artifacts', appId, 'public', 'data', 'expenses');
      await addDoc(expensesCol, {
        description: expDesc.trim(),
        amount: Math.round(parsed * 100) / 100,
        category: expCategory,
        paidBy: expPaidBy,
        createdAt: Date.now(),
      });
      setExpDesc('');
      setExpAmount('');
      showToast('Spesa aggiunta al conto comune!');
    } catch (err) {
      console.error('Errore aggiunta spesa:', err);
      showToast('Errore nel salvataggio della spesa.', 'error');
    } finally {
      setIsAddingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'expenses', expenseId));
      showToast('Voce di spesa rimossa.');
    } catch (err) {
      console.error('Errore eliminazione spesa:', err);
    }
  };

  // ------------------------------------------
  // DATI DEMO & RESET COMPLETO
  // ------------------------------------------
  const handleLoadDemo = async () => {
    if (!user) return;
    setIsSyncing(true);

    const demoProfiles = {
      Alessio: {
        dishes: [
          { name: 'Focaccia ligure al rosmarino e olive taggiasche', category: 'Antipasto' },
          { name: 'Tiramisù classico in teglia', category: 'Dolce' },
        ],
        allergies: [],
        customAllergy: '',
        drinksAlcohol: true,
      },
      Mare: {
        dishes: [
          { name: 'Tagliere salumi misti e formaggi locali', category: 'Antipasto' },
          { name: 'Lasagne al pesto genovese', category: 'Primo' },
        ],
        allergies: [],
        customAllergy: '',
        drinksAlcohol: true,
      },
      Chiara: {
        dishes: [
          { name: 'Torta pasqualina monoporzione', category: 'Antipasto' },
          { name: 'Cheesecake ai frutti di bosco', category: 'Dolce' },
        ],
        allergies: ['Frutta a guscio'],
        customAllergy: 'Noci e nocciole',
        drinksAlcohol: false,
      },
      Fede: {
        dishes: [
          { name: 'Pizzette sfoglia margherita e wurstel', category: 'Antipasto' },
          { name: 'Hummus di ceci con nachos e verdurine', category: 'Antipasto' },
        ],
        allergies: [],
        customAllergy: '',
        drinksAlcohol: true,
      },
      Martina: {
        dishes: [
          { name: 'Pasta fredda mediterranea con pomodorini e feta', category: 'Primo' },
          { name: 'Brownies al cioccolato fondente', category: 'Dolce' },
        ],
        allergies: ['Lattosio'],
        customAllergy: 'Preferisce senza lattosio',
        drinksAlcohol: true,
      },
      Riko: {
        dishes: [
          { name: 'Pizzette rotonde al forno', category: 'Antipasto' }, // Duplicato intenzionale per testare l'alert!
          { name: 'Polpettine di carne al sugo', category: 'Antipasto' },
        ],
        allergies: [],
        customAllergy: '',
        drinksAlcohol: true,
      },
      Viola: {
        dishes: [
          { name: 'Insalata russa fatta in casa', category: 'Antipasto' },
          { name: 'Tartine salmone affumicato e burrata', category: 'Antipasto' },
        ],
        allergies: ['Glutine / Celiachia'],
        customAllergy: 'Celiaca (attenzione contaminazioni)',
        drinksAlcohol: false,
      },
      Andrea: {
        dishes: [
          { name: 'Cous cous con verdure grigliate e ceci', category: 'Primo' },
          { name: 'Rustici leccesi di pasta sfoglia', category: 'Antipasto' },
        ],
        allergies: [],
        customAllergy: '',
        drinksAlcohol: true,
      },
      Greta: {
        dishes: [
          { name: 'Guacamole fresco e tortilla chips', category: 'Antipasto' },
          { name: 'Salame di cioccolato', category: 'Dolce' },
        ],
        allergies: [],
        customAllergy: '',
        drinksAlcohol: false,
      },
      Edo: {
        dishes: [
          { name: 'Frittata di patate e cipolle a cubetti', category: 'Antipasto' },
        ],
        allergies: [],
        customAllergy: '',
        drinksAlcohol: true,
      },
    };

    const demoExpenses = [
      {
        description: 'Spumante Brut + Prosecco (8 bottiglie) + Gin & Tonica',
        amount: 96.0,
        category: 'Bevande Alcoliche',
        paidBy: 'Mare',
      },
      {
        description: 'Birre cassa da 24 + Vino rosso',
        amount: 48.0,
        category: 'Bevande Alcoliche',
        paidBy: 'Alessio',
      },
      {
        description: 'Acqua naturale/frizzante, Coca-Cola, succhi e tonica',
        amount: 28.5,
        category: 'Bevande Analcoliche',
        paidBy: 'Chiara',
      },
      {
        description: 'Piatti biodegradabili, bicchieri, posate, tovaglioli e ghiaccio',
        amount: 34.2,
        category: 'Utensili & Varie',
        paidBy: 'Fede',
      },
    ];

    try {
      for (const person of PARTICIPANTS_LIST) {
        const ref = doc(db, 'artifacts', appId, 'public', 'data', 'profiles', person);
        const data = demoProfiles[person] || {
          dishes: [],
          allergies: [],
          customAllergy: '',
          drinksAlcohol: true,
        };
        await setDoc(ref, { name: person, ...data, updatedAt: Date.now() });
      }

      // Pulisci spese esistenti e aggiungi demo
      for (const exp of expensesList) {
        await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'expenses', exp.id));
      }
      const expensesCol = collection(db, 'artifacts', appId, 'public', 'data', 'expenses');
      for (const exp of demoExpenses) {
        await addDoc(expensesCol, { ...exp, createdAt: Date.now() });
      }

      showToast('Dati di esempio caricati per tutto il gruppo!');
    } catch (err) {
      console.error('Errore caricamento demo:', err);
      showToast('Errore nel caricamento dati demo.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearAll = async () => {
    if (!user) return;
    setConfirmModal(null);
    setIsSyncing(true);
    try {
      for (const person of PARTICIPANTS_LIST) {
        const ref = doc(db, 'artifacts', appId, 'public', 'data', 'profiles', person);
        await setDoc(ref, {
          name: person,
          dishes: [],
          allergies: [],
          customAllergy: '',
          drinksAlcohol: true,
          updatedAt: Date.now(),
        });
      }
      for (const exp of expensesList) {
        await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'expenses', exp.id));
      }
      showToast('Tutti i dati sono stati azzerati!');
    } catch (err) {
      console.error('Errore reset:', err);
      showToast('Errore durante il reset.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  // ------------------------------------------
  // ANALISI E CALCOLI IN MEMORIA (MENU, ALERT, QUOTE)
  // ------------------------------------------
  const analytics = useMemo(() => {
    const allDishes = [];
    const allergiesBoard = [];
    let drinkersCount = 0;
    let nonDrinkersCount = 0;
    let completedPeopleCount = 0;

    PARTICIPANTS_LIST.forEach((person) => {
      const p = profilesMap[person] || {};
      const dishes = p.dishes || [];
      if (dishes.length >= 2) completedPeopleCount++;

      dishes.forEach((d, idx) => {
        if (d.name && d.name.trim()) {
          allDishes.push({
            id: `${person}-${idx}`,
            person,
            name: d.name.trim(),
            category: d.category || 'Antipasto',
          });
        }
      });

      const hasAllergies = (p.allergies && p.allergies.length > 0) || (p.customAllergy && p.customAllergy.trim());
      if (hasAllergies) {
        allergiesBoard.push({
          person,
          tags: p.allergies || [],
          note: p.customAllergy || '',
        });
      }

      if (p.drinksAlcohol === false) {
        nonDrinkersCount++;
      } else {
        drinkersCount++;
      }
    });

    // Conteggio categorie
    const categoryCounts = {
      Antipasto: 0,
      Primo: 0,
      Dolce: 0,
      Altro: 0,
    };
    allDishes.forEach((d) => {
      if (categoryCounts[d.category] !== undefined) {
        categoryCounts[d.category]++;
      } else {
        categoryCounts.Altro++;
      }
    });

    const totalDishes = allDishes.length;
    const targetDishes = PARTICIPANTS_LIST.length * 2; // 38

    // Rilevamento duplicati o piatti simili
    const duplicatePairs = [];
    const duplicatedDishIds = new Set();

    for (let i = 0; i < allDishes.length; i++) {
      for (let j = i + 1; j < allDishes.length; j++) {
        if (areDishesSimilar(allDishes[i].name, allDishes[j].name)) {
          duplicatePairs.push({
            dishA: allDishes[i],
            dishB: allDishes[j],
          });
          duplicatedDishIds.add(allDishes[i].id);
          duplicatedDishIds.add(allDishes[j].id);
        }
      }
    }

    // Generazione Alert Intelligenti di Equilibrio
    const balanceAlerts = [];
    if (totalDishes === 0) {
      balanceAlerts.push({
        type: 'info',
        title: 'Nessun piatto ancora inserito',
        desc: 'Iniziate a inserire le vostre 2 portate a testa (o clicca "Carica Demo" in alto per provare).',
      });
    } else {
      const pctAntipasti = Math.round((categoryCounts.Antipasto / totalDishes) * 100);
      const pctPrimi = Math.round((categoryCounts.Primo / totalDishes) * 100);
      const pctDolci = Math.round((categoryCounts.Dolce / totalDishes) * 100);

      if (pctDolci > 28 && categoryCounts.Dolce >= 3) {
        balanceAlerts.push({
          type: 'warning',
          title: `Troppi dolci (${pctDolci}% del buffet)`,
          desc: `Ci sono già ${categoryCounts.Dolce} dolci su ${totalDishes} portate. Meglio puntare su antipasti salati o primi!`,
        });
      }

      if (totalDishes >= 8 && pctAntipasti < 45) {
        balanceAlerts.push({
          type: 'warning',
          title: `Pochi antipasti (${pctAntipasti}% invece del ~60%)`,
          desc: 'Essendo una cena a buffet, servono più stuzzichini e antipasti facili da mangiare in piedi.',
        });
      } else if (pctAntipasti > 80 && totalDishes >= 10) {
        balanceAlerts.push({
          type: 'warning',
          title: `Quasi solo antipasti (${pctAntipasti}%)`,
          desc: 'Ricordatevi di inserire anche qualche primo piatto sostanzioso e qualche dolce!',
        });
      }

      if (totalDishes >= 10 && categoryCounts.Primo < 2) {
        balanceAlerts.push({
          type: 'warning',
          title: 'Mancano i primi piatti!',
          desc: `Al momento c'è solo ${categoryCounts.Primo} primo piatto. Per 19 persone ne servirebbero almeno 6-8.`,
        });
      }

      if (balanceAlerts.length === 0) {
        balanceAlerts.push({
          type: 'success',
          title: 'Ottimo equilibrio del buffet!',
          desc: `Distribuzione attuale: ${pctAntipasti}% Antipasti, ${pctPrimi}% Primi, ${pctDolci}% Dolci. Continuate così!`,
        });
      }
    }

    return {
      allDishes,
      allergiesBoard,
      drinkersCount,
      nonDrinkersCount,
      completedPeopleCount,
      categoryCounts,
      totalDishes,
      targetDishes,
      duplicatePairs,
      duplicatedDishIds,
      balanceAlerts,
    };
  }, [profilesMap]);

  // ------------------------------------------
  // CALCOLO QUOTE SPESA COMUNE (ALCOL / NO-ALCOL)
  // ------------------------------------------
  const expenseSummary = useMemo(() => {
    let totalUtensils = 0;
    let totalSoftDrinks = 0;
    let totalAlcohol = 0;
    const paidByMap = {};

    PARTICIPANTS_LIST.forEach((p) => {
      paidByMap[p] = 0;
    });

    expensesList.forEach((exp) => {
      const amt = Number(exp.amount) || 0;
      if (exp.category === 'Utensili & Varie') totalUtensils += amt;
      else if (exp.category === 'Bevande Analcoliche') totalSoftDrinks += amt;
      else if (exp.category === 'Bevande Alcoliche') totalAlcohol += amt;

      if (exp.paidBy && paidByMap[exp.paidBy] !== undefined) {
        paidByMap[exp.paidBy] += amt;
      }
    });

    const grandTotal = totalUtensils + totalSoftDrinks + totalAlcohol;
    const totalPeople = PARTICIPANTS_LIST.length; // 19
    const drinkersCount = analytics.drinkersCount;

    const baseSharePerPerson = (totalUtensils + totalSoftDrinks) / totalPeople;
    const alcoholSharePerDrinker = drinkersCount > 0 ? totalAlcohol / drinkersCount : 0;

    const perPersonBreakdown = PARTICIPANTS_LIST.map((person) => {
      const p = profilesMap[person] || {};
      const drinks = p.drinksAlcohol !== false;
      const alcoholShare = drinks ? alcoholSharePerDrinker : 0;
      const totalOwed = baseSharePerPerson + alcoholShare;
      const alreadyPaid = paidByMap[person] || 0;
      const netBalance = alreadyPaid - totalOwed; // positivo = deve ricevere, negativo = deve dare

      return {
        person,
        drinks,
        baseShare: baseSharePerPerson,
        alcoholShare,
        totalOwed,
        alreadyPaid,
        netBalance,
      };
    });

    return {
      totalUtensils,
      totalSoftDrinks,
      totalAlcohol,
      grandTotal,
      baseSharePerPerson,
      alcoholSharePerDrinker,
      perPersonBreakdown,
    };
  }, [expensesList, profilesMap, analytics.drinkersCount]);

  // Filtro lista partecipanti nella tab Menu
  const filteredParticipants = useMemo(() => {
    return PARTICIPANTS_LIST.filter((person) => {
      const p = profilesMap[person] || {};
      const dishes = p.dishes || [];
      const matchesStatus =
        filterStatus === 'all'
          ? true
          : filterStatus === 'complete'
          ? dishes.length >= 2
          : dishes.length < 2;

      if (!matchesStatus) return false;
      if (!searchQuery.trim()) return true;

      const q = normalizeText(searchQuery);
      const personMatch = normalizeText(person).includes(q);
      const dishMatch = dishes.some((d) => normalizeText(d.name).includes(q));
      return personMatch || dishMatch;
    });
  }, [profilesMap, filterStatus, searchQuery]);

  // ==========================================
  // RENDER UI
  // ==========================================
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-amber-400 selection:text-slate-950 pb-20">
      {/* TOAST NOTIFICHE */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 animate-bounce">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl border text-sm font-medium ${
              toastMsg.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
                : 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100'
            }`}
          >
            {toastMsg.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toastMsg.text}</span>
          </div>
        </div>
      )}

      {/* MODALE CONFERMA RESET */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-400 mb-3">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-bold text-white">{confirmModal.title}</h3>
            </div>
            <p className="text-slate-300 text-sm mb-6 leading-relaxed">
              {confirmModal.message}
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition"
              >
                Annulla
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition"
              >
                Conferma
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HEADER FESTIVO */}
      <header className="relative overflow-hidden border-b border-amber-500/20 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(251,191,36,0.12),transparent_50%)] pointer-events-none" />
        <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8 relative">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 text-xs font-semibold tracking-wide uppercase mb-2.5">
                <Sparkles className="w-3.5 h-3.5" />
                31 Dicembre 2026 • Imperia
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Capodanno Imperia <span className="text-amber-400">2026</span>
              </h1>
              <p className="text-slate-400 text-sm mt-1">
                Buffet condiviso (2 portate a testa), bacheca allergie e divisione spesa bevande.
              </p>
            </div>

            {/* AZIONI RAPIDE DEMO / RESET */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleLoadDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-xs sm:text-sm font-medium transition"
              >
                <Sparkles className="w-4 h-4 text-amber-400" />
                Carica esempio demo
              </button>
              <button
                onClick={() =>
                  setConfirmModal({
                    title: 'Svuotare tutti i dati?',
                    message:
                      'Verranno cancellati tutti i piatti inseriti dai 19 partecipanti, le allergie e le voci di spesa comune. Vuoi procedere?',
                    onConfirm: handleClearAll,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-200 text-xs sm:text-sm font-medium transition"
              >
                <Trash2 className="w-4 h-4" />
                Svuota tutto
              </button>
            </div>
          </div>

          {/* KPI BAR RIASSUNTIVA */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-1">
                <span>Portate Buffet</span>
                <Utensils className="w-4 h-4 text-amber-400" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl sm:text-2xl font-bold text-white">
                  {analytics.totalDishes}
                </span>
                <span className="text-xs text-slate-400">/ {analytics.targetDishes} target</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-amber-400 h-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, (analytics.totalDishes / analytics.targetDishes) * 100)}%`,
                  }}
                />
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
              <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-1">
                <span>Partecipanti Pronti</span>
                <Users className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl sm:text-2xl font-bold text-white">
                  {analytics.completedPeopleCount}
                </span>
                <span className="text-xs text-slate-400">/ {PARTICIPANTS_LIST.length} (2/2 piatti)</span>
              </div>
              <p className="text-[11px] text-emerald-400/90 mt-1.5">
                {analytics.drinkersCount} alcol • {analytics.nonDrinkersCount} no-alcol
              </p>
            </div>

            <div
              onClick={() => setActiveTab('balance')}
              className="cursor-pointer bg-slate-900/90 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-3.5 sm:p-4 transition"
            >
              <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-1">
                <span>Allergie & Doppioni</span>
                <ShieldAlert
                  className={`w-4 h-4 ${
                    analytics.duplicatePairs.length > 0 ? 'text-rose-400' : 'text-sky-400'
                  }`}
                />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl sm:text-2xl font-bold text-white">
                  {analytics.allergiesBoard.length}
                </span>
                <span className="text-xs text-slate-400">allergie segnalate</span>
              </div>
              <p
                className={`text-[11px] mt-1.5 font-medium ${
                  analytics.duplicatePairs.length > 0 ? 'text-rose-400' : 'text-slate-400'
                }`}
              >
                {analytics.duplicatePairs.length > 0
                  ? `${analytics.duplicatePairs.length} possibili doppioni!`
                  : 'Nessun doppione rilevato'}
              </p>
            </div>

            <div
              onClick={() => setActiveTab('expenses')}
              className="cursor-pointer bg-slate-900/90 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-3.5 sm:p-4 transition"
            >
              <div className="flex items-center justify-between text-slate-400 text-xs font-medium mb-1">
                <span>Spesa Comune</span>
                <Calculator className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-white">
                {formatEuro(expenseSummary.grandTotal)}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 truncate">
                Quota: {formatEuro(expenseSummary.baseSharePerPerson + expenseSummary.alcoholSharePerDrinker)} (alcol) /{' '}
                {formatEuro(expenseSummary.baseSharePerPerson)} (no)
              </p>
            </div>
          </div>

          {/* NAVIGATION TABS */}
          <nav className="flex gap-2 mt-6 overflow-x-auto pb-1 no-scrollbar">
            <button
              onClick={() => setActiveTab('menu')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'menu'
                  ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <ChefHat className="w-4 h-4" />
              Menu & Partecipanti (19)
            </button>

            <button
              onClick={() => setActiveTab('balance')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'balance'
                  ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <PieChart className="w-4 h-4" />
              Allergie & Equilibrio
              {(analytics.duplicatePairs.length > 0 || analytics.allergiesBoard.length > 0) && (
                <span
                  className={`px-1.5 py-0.5 text-[11px] rounded-full font-bold ${
                    activeTab === 'balance'
                      ? 'bg-slate-950 text-amber-300'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {analytics.duplicatePairs.length + analytics.allergiesBoard.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('expenses')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'expenses'
                  ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              <Wine className="w-4 h-4" />
              Spesa & Quote Bevande
            </button>
          </nav>
        </div>
      </header>

      {/* CONTENUTO PRINCIPALE */}
      <main className="max-w-6xl mx-auto px-4 pt-6">
        {isSyncing && (
          <div className="flex items-center justify-center gap-2 py-8 text-amber-300 text-sm">
            <RefreshCw className="w-4 h-4 animate-spin" />
            Sincronizzazione con il gruppo in corso...
          </div>
        )}

        {/* =========================================================
            TAB 1: MENU & PARTECIPANTI
        ========================================================= */}
        {!isSyncing && activeTab === 'menu' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* COLONNA SINISTRA: FORM MODIFICA PERSONA SELEZIONATA */}
            <div className="lg:col-span-5">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sticky top-4 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                      Compila le tue scelte
                    </span>
                    <h2 className="text-xl font-bold text-white flex items-center gap-2 mt-0.5">
                      Profilo di {selectedPerson}
                    </h2>
                  </div>
                  <select
                    value={selectedPerson}
                    onChange={(e) => setSelectedPerson(e.target.value)}
                    aria-label="Seleziona partecipante"
                    className="bg-slate-800 border border-slate-700 text-white text-sm font-semibold rounded-xl px-3 py-2 focus:outline-none focus:border-amber-400"
                  >
                    {PARTICIPANTS_LIST.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  {/* PIATTO 1 */}
                  <div className="bg-slate-950/70 border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-wide text-slate-300">
                        1ª Portata da portare
                      </label>
                      <select
                        value={dish1Cat}
                        onChange={(e) => setDish1Cat(e.target.value)}
                        className="bg-slate-800 border border-slate-700 text-amber-300 text-xs font-semibold rounded-lg px-2.5 py-1 focus:outline-none"
                      >
                        {DISH_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={dish1Name}
                      onChange={(e) => setDish1Name(e.target.value)}
                      placeholder="Es. Focaccia ligure, Pizzette, Torta salata..."
                      className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  {/* PIATTO 2 */}
                  <div className="bg-slate-950/70 border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-wide text-slate-300">
                        2ª Portata da portare
                      </label>
                      <select
                        value={dish2Cat}
                        onChange={(e) => setDish2Cat(e.target.value)}
                        className="bg-slate-800 border border-slate-700 text-amber-300 text-xs font-semibold rounded-lg px-2.5 py-1 focus:outline-none"
                      >
                        {DISH_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={dish2Name}
                      onChange={(e) => setDish2Name(e.target.value)}
                      placeholder="Es. Lasagne al pesto, Tiramisù, Tagliere..."
                      className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  {/* ALLERGIE / INTOLLERANZE */}
                  <div className="bg-slate-950/70 border border-slate-800/90 rounded-xl p-3.5 space-y-2.5">
                    <label className="text-xs font-bold uppercase tracking-wide text-rose-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Allergie, Intolleranze o Preferenze
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_ALLERGIES.map((tag) => {
                        const active = selectedAllergies.includes(tag);
                        return (
                          <button
                            type="button"
                            key={tag}
                            onClick={() => toggleAllergyTag(tag)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                              active
                                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={customAllergy}
                      onChange={(e) => setCustomAllergy(e.target.value)}
                      placeholder="Altre note (es. allergia alle fragole, no piccante...)"
                      className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  {/* FLAG BEVANDE ALCOLICHE */}
                  <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800/90 rounded-xl p-3.5">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-2 rounded-lg ${
                          drinksAlcohol
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {drinksAlcohol ? (
                          <Wine className="w-4 h-4" />
                        ) : (
                          <GlassWater className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Bevi alcolici la sera del 31?
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {drinksAlcohol
                            ? 'Partecipa alla spesa alcolici + analcolici/utensili'
                            : 'Escluso dalla spesa alcolici (paga solo analcolici/utensili)'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={drinksAlcohol}
                      onClick={() => setDrinksAlcohol(!drinksAlcohol)}
                      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                        drinksAlcohol ? 'bg-amber-400' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-slate-950 shadow ring-0 transition duration-200 ease-in-out ${
                          drinksAlcohol ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow-lg shadow-amber-400/15 transition flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    {isSavingProfile ? 'Salvataggio...' : `Salva scelte di ${selectedPerson}`}
                  </button>
                </form>
              </div>
            </div>

            {/* COLONNA DESTRA: LISTA DEI 19 PARTECIPANTI E PIATTI */}
            <div className="lg:col-span-7 space-y-4">
              {/* BARRA RICERCA & FILTRI */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cerca amico o piatto (es. focaccia, Chiara, dolci)..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div className="flex gap-1.5">
                  {[
                    { id: 'all', label: 'Tutti (19)' },
                    { id: 'complete', label: 'Pronti (2/2)' },
                    { id: 'incomplete', label: 'Mancanti' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFilterStatus(f.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold transition ${
                        filterStatus === f.id
                          ? 'bg-slate-700 text-white'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* ALERT RAPIDO DOPPIONI SE PRESENTI */}
              {analytics.duplicatePairs.length > 0 && (
                <div
                  onClick={() => setActiveTab('balance')}
                  className="cursor-pointer bg-rose-950/50 border border-rose-500/40 rounded-2xl p-4 flex items-start gap-3 hover:bg-rose-950/70 transition"
                >
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm">
                    <p className="font-bold text-rose-200">
                      Attenzione: rilevati {analytics.duplicatePairs.length} piatti uguali o molto simili!
                    </p>
                    <p className="text-rose-300/80 mt-0.5">
                      Es. <span className="font-semibold">{analytics.duplicatePairs[0].dishA.name}</span> ({analytics.duplicatePairs[0].dishA.person}) e{' '}
                      <span className="font-semibold">{analytics.duplicatePairs[0].dishB.name}</span> ({analytics.duplicatePairs[0].dishB.person}). Clicca per vedere i dettagli.
                    </p>
                  </div>
                </div>
              )}

              {/* GRIGLIA CARD PARTECIPANTI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredParticipants.map((person) => {
                  const p = profilesMap[person] || {};
                  const dishes = p.dishes || [];
                  const isSelected = selectedPerson === person;
                  const count = dishes.length;
                  const hasAllergies =
                    (p.allergies && p.allergies.length > 0) || (p.customAllergy && p.customAllergy.trim());

                  return (
                    <div
                      key={person}
                      onClick={() => setSelectedPerson(person)}
                      className={`cursor-pointer rounded-2xl p-4 border transition-all ${
                        isSelected
                          ? 'bg-slate-900 border-amber-400 ring-1 ring-amber-400/50 shadow-lg'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-base">{person}</span>
                          {p.drinksAlcohol === false ? (
                            <span
                              title="Non beve alcolici"
                              className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-semibold"
                            >
                              No Alcol
                            </span>
                          ) : (
                            <span
                              title="Beve alcolici"
                              className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-300/80 text-[10px] font-medium"
                            >
                              Alcol
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              count >= 2
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : count === 1
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {count}/2
                          </span>
                          <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                        </div>
                      </div>

                      {/* LISTA PIATTI DELLA PERSONA */}
                      <div className="space-y-1.5 min-h-[54px]">
                        {dishes.length === 0 ? (
                          <p className="text-xs text-slate-500 italic py-2">
                            Clicca per aggiungere le 2 portate...
                          </p>
                        ) : (
                          dishes.map((d, idx) => {
                            const dishId = `${person}-${idx}`;
                            const isDup = analytics.duplicatedDishIds.has(dishId);
                            const catMeta =
                              DISH_CATEGORIES.find((c) => c.id === d.category) || DISH_CATEGORIES[0];

                            return (
                              <div
                                key={idx}
                                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs border ${
                                  isDup
                                    ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                                    : 'bg-slate-950/80 border-slate-800/80 text-slate-200'
                                }`}
                              >
                                <span className="truncate font-medium">
                                  {isDup && '⚠️ '}
                                  {d.name}
                                </span>
                                <span
                                  className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${catMeta.border} ${catMeta.text}`}
                                >
                                  {d.category}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* BADGE ALLERGIA SE PRESENTE */}
                      {hasAllergies && (
                        <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center gap-1.5 text-[11px] text-rose-300">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                          <span className="truncate">
                            {[...(p.allergies || []), p.customAllergy].filter(Boolean).join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 2: ALLERGIE & EQUILIBRIO BUFFET
        ========================================================= */}
        {!isSyncing && activeTab === 'balance' && (
          <div className="space-y-6">
            {/* SEZIONE 1: GRAFICO EQUILIBRIO CATEGORIE BUFFET */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                    <PieChart className="w-5 h-5 text-amber-400" />
                    Equilibrio del Buffet ({analytics.totalDishes} / {analytics.targetDishes} portate)
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                    Target ideale per cena a buffet da 19 persone: ~62% Antipasti, ~22% Primi, ~16% Dolci.
                  </p>
                </div>
              </div>

              {/* BARRA DISTRIBUZIONE STACKED */}
              {analytics.totalDishes > 0 && (
                <div className="mb-6">
                  <div className="h-5 w-full bg-slate-800 rounded-full overflow-hidden flex p-0.5 gap-0.5">
                    {DISH_CATEGORIES.map((cat) => {
                      const count = analytics.categoryCounts[cat.id] || 0;
                      if (count === 0) return null;
                      const pct = (count / analytics.totalDishes) * 100;
                      return (
                        <div
                          key={cat.id}
                          style={{ width: `${pct}%` }}
                          className={`${cat.color} h-full first:rounded-l-full last:rounded-r-full transition-all duration-500 flex items-center justify-center text-[10px] font-bold text-slate-950`}
                          title={`${cat.label}: ${count} (${Math.round(pct)}%)`}
                        >
                          {pct >= 12 ? `${Math.round(pct)}%` : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* DETTAGLIO PER CATEGORIA */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
                {DISH_CATEGORIES.map((cat) => {
                  const count = analytics.categoryCounts[cat.id] || 0;
                  const currentPct =
                    analytics.totalDishes > 0
                      ? Math.round((count / analytics.totalDishes) * 100)
                      : 0;
                  const idealCount = Math.round((cat.idealPct / 100) * analytics.targetDishes);

                  return (
                    <div
                      key={cat.id}
                      className="bg-slate-950/80 border border-slate-800 rounded-xl p-4"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-sm font-bold ${cat.text}`}>{cat.label}</span>
                        <span className="text-lg font-extrabold text-white">{count}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Attuale: {currentPct}%</span>
                        {cat.idealPct > 0 && (
                          <span>
                            Ideale: ~{cat.idealPct}% ({idealCount})
                          </span>
                        )}
                      </div>
                      <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2.5 overflow-hidden">
                        <div
                          className={`${cat.color} h-full transition-all duration-500`}
                          style={{
                            width: `${
                              idealCount > 0
                                ? Math.min(100, (count / idealCount) * 100)
                                : count > 0
                                ? 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ALERT INTELLIGENTI DI EQUILIBRIO */}
              <div className="space-y-2.5">
                {analytics.balanceAlerts.map((al, i) => (
                  <div
                    key={i}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                      al.type === 'warning'
                        ? 'bg-amber-950/40 border-amber-500/40 text-amber-100'
                        : al.type === 'success'
                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300'
                    }`}
                  >
                    {al.type === 'warning' ? (
                      <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    ) : al.type === 'success' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Info className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-sm font-bold">{al.title}</div>
                      <div className="text-xs opacity-85 mt-0.5">{al.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* SEZIONE 2: DOPPIONI RILEVATI & BACHECA ALLERGIE */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* CONTROLLO DOPPIONI */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6">
                <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-1">
                  <AlertTriangle className="w-5 h-5 text-rose-400" />
                  Controllo Piatti Ripetuti / Simili
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Confronto automatico tra i nomi dei piatti per evitare di portare le stesse cose.
                </p>

                {analytics.duplicatePairs.length === 0 ? (
                  <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-4 flex items-center gap-3 text-emerald-200 text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    <span>Ottimo! Al momento non ci sono piatti duplicati nel menu.</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {analytics.duplicatePairs.map((pair, idx) => (
                      <div
                        key={idx}
                        className="bg-rose-950/40 border border-rose-500/40 rounded-xl p-3.5 space-y-2"
                      >
                        <div className="text-xs font-bold uppercase tracking-wide text-rose-300">
                          Possibile doppione #{idx + 1}
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                          <div className="bg-slate-950/80 px-3 py-2 rounded-lg border border-slate-800 flex-1">
                            <span className="font-bold text-amber-300">{pair.dishA.person}:</span>{' '}
                            <span className="text-white">{pair.dishA.name}</span>
                          </div>
                          <span className="text-xs font-bold text-rose-400 text-center">VS</span>
                          <div className="bg-slate-950/80 px-3 py-2 rounded-lg border border-slate-800 flex-1">
                            <span className="font-bold text-amber-300">{pair.dishB.person}:</span>{' '}
                            <span className="text-white">{pair.dishB.name}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* BACHECA ALLERGIE & INTOLLERANZE */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6">
                <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-1">
                  <ShieldAlert className="w-5 h-5 text-rose-400" />
                  Bacheca Allergie & Intolleranze
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Promemoria per chi cucina: tenete conto di queste segnalazioni o mettete un bigliettino vicino al piatto!
                </p>

                {analytics.allergiesBoard.length === 0 ? (
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-sm text-slate-400">
                    Nessuna allergia o intolleranza segnalata finora.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {analytics.allergiesBoard.map((item) => (
                      <div
                        key={item.person}
                        className="bg-slate-950/80 border border-rose-500/30 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="font-bold text-white text-sm">{item.person}</div>
                        <div className="flex flex-wrap gap-1.5">
                          {item.tags.map((t) => (
                            <span
                              key={t}
                              className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold"
                            >
                              {t}
                            </span>
                          ))}
                          {item.note && (
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs">
                              {item.note}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =========================================================
            TAB 3: SPESA COMUNE & QUOTE BEVANDE
        ========================================================= */}
        {!isSyncing && activeTab === 'expenses' && (
          <div className="space-y-6">
            {/* RIEPILOGO COSTI PER CATEGORIA */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold uppercase mb-1">
                  <ShoppingBag className="w-4 h-4 text-slate-300" />
                  Utensili & Varie
                </div>
                <div className="text-2xl font-extrabold text-white">
                  {formatEuro(expenseSummary.totalUtensils)}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Diviso su tutti i 19 ({formatEuro(expenseSummary.totalUtensils / 19)} a testa)
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold uppercase mb-1">
                  <GlassWater className="w-4 h-4 text-sky-400" />
                  Bevande Analcoliche
                </div>
                <div className="text-2xl font-extrabold text-white">
                  {formatEuro(expenseSummary.totalSoftDrinks)}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Diviso su tutti i 19 ({formatEuro(expenseSummary.totalSoftDrinks / 19)} a testa)
                </p>
              </div>

              <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase mb-1">
                  <Wine className="w-4 h-4 text-amber-400" />
                  Bevande Alcoliche
                </div>
                <div className="text-2xl font-extrabold text-amber-400">
                  {formatEuro(expenseSummary.totalAlcohol)}
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Diviso solo tra i {analytics.drinkersCount} che bevono (
                  {formatEuro(expenseSummary.alcoholSharePerDrinker)} a testa)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* FORM AGGIUNTA SPESA & LISTA SCONTRINI */}
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
                    <Plus className="w-5 h-5 text-amber-400" />
                    Aggiungi voce di spesa comune
                  </h3>
                  <form onSubmit={handleAddExpense} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Cosa hai comprato?
                      </label>
                      <input
                        type="text"
                        value={expDesc}
                        onChange={(e) => setExpDesc(e.target.value)}
                        placeholder="Es. 6 bottiglie spumante, piatti e bicchieri..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Importo (€)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder="0.00"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Chi ha anticipato?
                        </label>
                        <select
                          value={expPaidBy}
                          onChange={(e) => setExpPaidBy(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                        >
                          {PARTICIPANTS_LIST.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Categoria di ripartizione
                      </label>
                      <select
                        value={expCategory}
                        onChange={(e) => setExpCategory(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={isAddingExpense}
                      className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      {isAddingExpense ? 'Aggiunta...' : 'Aggiungi al conto comune'}
                    </button>
                  </form>
                </div>

                {/* LISTA SPESE INSERITE */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                  <h3 className="text-base font-bold text-white mb-3">
                    Spese registrate ({expensesList.length})
                  </h3>
                  {expensesList.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Nessuna spesa ancora registrata. Usa il modulo qui sopra per inserirle!
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {expensesList.map((exp) => {
                        const catObj =
                          EXPENSE_CATEGORIES.find((c) => c.id === exp.category) ||
                          EXPENSE_CATEGORIES[0];
                        return (
                          <div
                            key={exp.id}
                            className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-3"
                          >
                            <div>
                              <div className="text-sm font-semibold text-white">
                                {exp.description}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${catObj.badgeClass}`}
                                >
                                  {exp.category}
                                </span>
                                <span className="text-xs text-slate-400">
                                  Anticipato da <strong className="text-slate-200">{exp.paidBy}</strong>
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-bold text-amber-300 text-sm">
                                {formatEuro(exp.amount)}
                              </span>
                              <button
                                onClick={() => handleDeleteExpense(exp.id)}
                                title="Elimina spesa"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/50 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* TABELLA QUOTE INDIVIDUALI */}
              <div className="lg:col-span-7">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <Calculator className="w-5 h-5 text-amber-400" />
                        Divisione Quote Individuali (19)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Puoi cambiare il flag Alcol/No-Alcol anche cliccando direttamente sul badge nella tabella.
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                          <th className="py-2.5 px-2">Amico</th>
                          <th className="py-2.5 px-2">Bevande</th>
                          <th className="py-2.5 px-2 text-right">Base + Alcol</th>
                          <th className="py-2.5 px-2 text-right">Quota Tot.</th>
                          <th className="py-2.5 px-2 text-right">Saldo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                        {expenseSummary.perPersonBreakdown.map((row) => (
                          <tr key={row.person} className="hover:bg-slate-800/40 transition">
                            <td className="py-2.5 px-2 font-bold text-white">{row.person}</td>
                            <td className="py-2.5 px-2">
                              <button
                                onClick={async () => {
                                  if (!user) return;
                                  const ref = doc(
                                    db,
                                    'artifacts',
                                    appId,
                                    'public',
                                    'data',
                                    'profiles',
                                    row.person
                                  );
                                  const existing = profilesMap[row.person] || {
                                    name: row.person,
                                    dishes: [],
                                    allergies: [],
                                    customAllergy: '',
                                  };
                                  await setDoc(ref, {
                                    ...existing,
                                    drinksAlcohol: !row.drinks,
                                    updatedAt: Date.now(),
                                  });
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                  row.drinks
                                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                                    : 'bg-sky-500/15 border-sky-500/40 text-sky-300 hover:bg-sky-500/25'
                                }`}
                              >
                                {row.drinks ? (
                                  <>
                                    <Wine className="w-3 h-3" /> Sì Alcol
                                  </>
                                ) : (
                                  <>
                                    <GlassWater className="w-3 h-3" /> No Alcol
                                  </>
                                )}
                              </button>
                            </td>
                            <td className="py-2.5 px-2 text-right text-slate-400 text-xs">
                              {formatEuro(row.baseShare)} +{' '}
                              <span className={row.drinks ? 'text-amber-300' : 'text-slate-500'}>
                                {formatEuro(row.alcoholShare)}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right font-bold text-white">
                              {formatEuro(row.totalOwed)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-bold">
                              {row.alreadyPaid > 0 ? (
                                <span
                                  className={
                                    row.netBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }
                                >
                                  {row.netBalance >= 0
                                    ? `+${formatEuro(row.netBalance)}`
                                    : formatEuro(row.netBalance)}
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  -{formatEuro(row.totalOwed)}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>
                      * <strong className="text-emerald-400">Saldo positivo (+)</strong>: deve ricevere soldi dal gruppo.
                    </span>
                    <span>
                      <strong className="text-rose-400">Saldo negativo (-)</strong>: deve versare la quota.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
