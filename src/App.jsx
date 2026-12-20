import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock, CreditCard, QrCode, CheckCircle2, XCircle, Ticket,
  ChevronRight, ChevronLeft, ArrowRight, Accessibility,
  Sparkles, Loader2, X
} from 'lucide-react';

// ============================================================================
// UTILITÁRIOS E FORMATADORES (PORTUGUÊS BR / R$)
// ============================================================================
const formatBRL = (value) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);

const generateId = (prefix = 'id') =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const generateQRToken = () =>
  `PLL-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

const getTodayStr = () => new Date().toISOString().split('T')[0];

const getOffsetDateStr = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

const formatDateBR = (dateStr) => {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return String(dateStr);
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
};

const formatTimer = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

// ============================================================================
// LEITURA SEGURA DE VARIÁVEIS DE AMBIENTE (VITE / VERCEL / GLOBAL)
// ============================================================================
const readSupabaseEnv = () => {
  try {
    let viteEnv = {};
    try {
      viteEnv = Function('return typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : {}')();
    } catch {
      viteEnv = {};
    }
    const globalEnv = typeof window !== 'undefined' && window.__ENV__ ? window.__ENV__ : {};
    const supaConfig = typeof window !== 'undefined' && window.__SUPABASE_CONFIG__ ? window.__SUPABASE_CONFIG__ : {};

    const url =
      viteEnv.VITE_SUPABASE_URL ||
      viteEnv.NEXT_PUBLIC_SUPABASE_URL ||
      viteEnv.SUPABASE_URL ||
      globalEnv.VITE_SUPABASE_URL ||
      globalEnv.NEXT_PUBLIC_SUPABASE_URL ||
      globalEnv.SUPABASE_URL ||
      supaConfig.url ||
      '';

    const anonKey =
      viteEnv.VITE_SUPABASE_ANON_KEY ||
      viteEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
      viteEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      viteEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
      viteEnv.SUPABASE_ANON_KEY ||
      globalEnv.VITE_SUPABASE_ANON_KEY ||
      globalEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
      globalEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      globalEnv.SUPABASE_ANON_KEY ||
      supaConfig.anonKey ||
      '';

    return {
      url: String(url || '').trim(),
      anonKey: String(anonKey || '').trim(),
    };
  } catch {
    return { url: '', anonKey: '' };
  }
};

// ============================================================================
// CLIENTE REST LEVE PARA SINCRONIZAR COM AS TABELAS DO SUPABASE
// ============================================================================
const createSupabaseRestClient = (url, anonKey) => {
  const cleanUrl = String(url || '').replace(/\/+$/, '');
  const cleanKey = String(anonKey || '').trim();
  const enabled = Boolean(cleanUrl && cleanKey);

  const headers = {
    apikey: cleanKey,
    Authorization: `Bearer ${cleanKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };

  const selectTable = async (table, orderBy = '') => {
    if (!enabled) return { data: null, error: null };
    try {
      const qs = orderBy ? `?order=${encodeURIComponent(orderBy)}` : '';
      const res = await fetch(`${cleanUrl}/rest/v1/${table}${qs}`, { headers });
      if (!res.ok) return { data: null, error: `HTTP ${res.status}` };
      const data = await res.json();
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err?.message || 'Erro de rede' };
    }
  };

  const upsertRows = async (table, rows, onConflict = 'id') => {
    if (!enabled || !Array.isArray(rows) || rows.length === 0) return { ok: true };
    try {
      const res = await fetch(`${cleanUrl}/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(rows),
      });
      return { ok: res.ok };
    } catch {
      return { ok: false };
    }
  };

  return { enabled, selectTable, upsertRows };
};

// ============================================================================
// COMPONENTE DE QR CODE VISUAL DETERMINÍSTICO (SVG)
// ============================================================================
const QRCodeSVG = ({ value = 'PLL-0000-0000', size = 156 }) => {
  const cells = 21;
  const matrix = useMemo(() => {
    const grid = Array.from({ length: cells }, () => Array(cells).fill(false));
    const drawFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = isBorder || isCenter;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, cells - 7);
    drawFinder(cells - 7, 0);

    let hash = 2166136261;
    const safeVal = String(value || 'PLL-0000-0000');
    for (let i = 0; i < safeVal.length; i++) {
      hash ^= safeVal.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= cells - 8;
        const inBottomLeft = r >= cells - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;
        const seed = Math.abs(Math.sin((r * 31 + c * 17 + hash) * 12.9898) * 43758.5453);
        grid[r][c] = (seed - Math.floor(seed)) > 0.48;
      }
    }
    return grid;
  }, [value]);

  const cellSize = size / cells;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="bg-white p-1.5 rounded-lg border border-slate-200">
      {matrix.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c * cellSize}
              y={r * cellSize}
              width={cellSize + 0.15}
              height={cellSize + 0.15}
              fill="#09090B"
            />
          ) : null
        )
      )}
    </svg>
  );
};

// ============================================================================
// GERADOR DA PLANTA DO AUDITÓRIO (FILEIRAS A ATÉ P)
// ============================================================================
const ALL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const buildRowSeats = (row, seatCount, startNumber = 1) => {
  const safeCount = Math.max(2, Math.min(28, Number(seatCount) || 14));
  const seats = [];

  if (row === 'A' || row === 'B') {
    const leftCount = Math.max(1, Math.min(6, Math.floor(safeCount * 0.22)));
    const rightCount = Math.max(1, Math.min(6, Math.floor(safeCount * 0.22)));
    const centerCount = Math.max(1, safeCount - leftCount - rightCount);

    let num = startNumber;
    seats.push({ id: `${row}_gap_start`, type: 'gap' });
    for (let i = 0; i < leftCount; i++) {
      seats.push({ id: `${row}${num}`, row, number: num, type: 'standard' });
      num++;
    }
    seats.push({ id: `${row}_gap_left`, type: 'gap' });
    for (let i = 0; i < centerCount; i++) {
      const isPCD = row === 'A' && (i === 0 || i === centerCount - 1);
      const isCompanion = row === 'A' && (i === 1 || i === centerCount - 2);
      seats.push({
        id: `${row}${num}`,
        row,
        number: num,
        type: isPCD ? 'pcd' : isCompanion ? 'companion' : 'standard',
      });
      num++;
    }
    seats.push({ id: `${row}_gap_right`, type: 'gap' });
    for (let i = 0; i < rightCount; i++) {
      seats.push({ id: `${row}${num}`, row, number: num, type: 'standard' });
      num++;
    }
    seats.push({ id: `${row}_gap_end`, type: 'gap' });
    return { seats, nextNumber: num };
  }

  let num = startNumber;
  for (let idx = 1; idx <= safeCount; idx++) {
    if (safeCount >= 10 && (idx === 5 || idx === safeCount - 3)) {
      seats.push({ id: `${row}_gap_${idx}`, type: 'gap' });
    }
    const isVIP = ['H', 'I', 'J'].includes(row) && idx >= Math.ceil(safeCount * 0.35) && idx <= Math.floor(safeCount * 0.72);
    const isPCD = row === 'G' && (idx === 1 || idx === safeCount);
    const isCompanion = row === 'G' && (idx === 2 || idx === safeCount - 1);
    seats.push({
      id: `${row}${num}`,
      row,
      number: num,
      type: isPCD ? 'pcd' : isCompanion ? 'companion' : isVIP ? 'vip' : 'standard',
    });
    num++;
  }
  return { seats, nextNumber: num };
};

const createAuditoriumLayout = (rowCount = 16, defaultSeatsPerRow = 14, customRowCounts = {}) => {
  const safeRowCount = Math.max(1, Math.min(26, Number(rowCount) || 16));
  const activeRows = ALL_LETTERS.slice(0, safeRowCount);
  const layout = {};
  let runningNumber = 1;
  activeRows.forEach((row) => {
    const countForRow = customRowCounts[row] ?? defaultSeatsPerRow;
    const { seats, nextNumber } = buildRowSeats(row, countForRow, runningNumber);
    layout[row] = seats;
    runningNumber = nextNumber;
  });
  return layout;
};

// ============================================================================
// DADOS INICIAIS (SUBSTITUÍDOS PELO SUPABASE QUANDO CONECTADO)
// ============================================================================
const INITIAL_MOVIES = [
  {
    id: 'mov_1',
    title: 'Vingadores: Doutor Destino',
    synopsis: 'Os heróis mais poderosos da Terra se unem em uma batalha multiversal contra o genial e implacável Doutor Destino para evitar o colapso de todas as realidades.',
    duration: 152,
    rating: '14',
    genre: 'Ação / Aventura / Ficção Científica',
    status: 'em_cartaz',
    poster: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=600&q=80',
  },
];

const INITIAL_SESSIONS = [
  { id: 'ses_1', movieId: 'mov_1', date: getTodayStr(), time: '14:30', room: 'Sala 1', audio: 'Dublado', format: '2D', price: 32, status: 'ativa' },
  { id: 'ses_2', movieId: 'mov_1', date: getTodayStr(), time: '19:00', room: 'Sala 1', audio: 'Legendado', format: '3D', price: 42, status: 'ativa' },
  { id: 'ses_3', movieId: 'mov_1', date: getOffsetDateStr(1), time: '21:15', room: 'Sala 2', audio: 'Legendado', format: '3D', price: 42, status: 'ativa' },
];

const INITIAL_PRODUCTS = [];
const INITIAL_COMBOS = [];

const INITIAL_COUPONS = [
  { id: 'cpn_1', code: 'PLL10', type: 'percent', value: 10, minOrder: 0, active: true },
  { id: 'cpn_2', code: 'PIPOCA15', type: 'fixed', value: 15, minOrder: 50, active: true },
  { id: 'cpn_3', code: 'CINEMA10', type: 'percent', value: 10, minOrder: 0, active: true },
];

const INITIAL_CLUB_PLAN = {
  name: 'Club PLL Mensal',
  price: 59.9,
  monthlySessionsLimit: 4,
  description: 'Assinatura mensal no cartão de crédito com cota de sessões por mês.',
  active: true,
};

const INITIAL_SEAT_STATES = {
  ses_1: { sold: ['H6', 'H7', 'H8', 'I7', 'I8', 'J6', 'J7'], blocked: ['A1', 'A12'], reserved: [] },
  ses_2: { sold: ['E5', 'E6', 'G7', 'G8', 'H5', 'H6', 'H7', 'H8', 'I5', 'I6', 'I7', 'I8', 'P7', 'P8'], blocked: ['B1', 'B2'], reserved: [] },
};

const INITIAL_SETTINGS = {
  cinemaName: 'Cinemas PLL',
  logoText: 'PLL',
  primaryColor: '#9333EA',
  address: 'Curitiba - PR',
  reservationMinutes: 10,
  acceptPix: true,
  acceptCard: true,
  posterUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=800&q=80',
  bannerUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1400&q=80',
  featuredMovieId: 'mov_1',
  comboPromoTitle: 'Promoção de Combos & Pipocas',
  comboPromoSubtitle: 'Garanta pipoca crocante e bebidas geladas com preço especial para a sua sessão.',
  comboPromoBadge: 'Oferta da Sessão',
  comboPromoCtaText: 'Ver combos e lanches',
};

const STORAGE_KEY = 'cinemas_pll_public_v1';

// ============================================================================
// APP PÚBLICO (SINCRONIZADO COM O SUPABASE)
// ============================================================================
export default function App() {
  const loadState = (key, fallback) => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed[key] !== undefined ? parsed[key] : fallback;
    } catch {
      return fallback;
    }
  };

  const [settings, setSettings] = useState(() => loadState('settings', INITIAL_SETTINGS));
  const [movies, setMovies] = useState(() => loadState('movies', INITIAL_MOVIES));
  const [sessions, setSessions] = useState(() => loadState('sessions', INITIAL_SESSIONS));
  const [products, setProducts] = useState(() => loadState('products', INITIAL_PRODUCTS));
  const [combos, setCombos] = useState(() => loadState('combos', INITIAL_COMBOS));
  const [coupons, setCoupons] = useState(() => loadState('coupons', INITIAL_COUPONS));
  const [clubPlan, setClubPlan] = useState(() => loadState('clubPlan', INITIAL_CLUB_PLAN));
  const [clubSubscriptions, setClubSubscriptions] = useState(() => loadState('clubSubscriptions', []));
  const [auditoriumLayout, setAuditoriumLayout] = useState(() => loadState('auditoriumLayout', createAuditoriumLayout(16, 14, {})));
  const [seatStates, setSeatStates] = useState(() => loadState('seatStates', INITIAL_SEAT_STATES));
  const [orders, setOrders] = useState(() => loadState('orders', []));
  const [toast, setToast] = useState(null);

  const [navSection, setNavSection] = useState('cartaz');
  const [bookingStep, setBookingStep] = useState(0);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSession, setSelectedSession] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [halfPriceSeats, setHalfPriceSeats] = useState([]);
  const [cartItems, setCartItems] = useState({});
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponMessage, setCouponMessage] = useState(null);
  const [customer, setCustomer] = useState({ name: '', email: '', cpf: '' });
  const [paymentMethod, setPaymentMethod] = useState('Pix');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isGoingToPayment, setIsGoingToPayment] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [activeLocks, setActiveLocks] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [detailMovie, setDetailMovie] = useState(null);
  const [highlightedMovieId, setHighlightedMovieId] = useState(null);
  const [secretCouponRevealed, setSecretCouponRevealed] = useState(false);
  const [clubForm, setClubForm] = useState({
    subscriberName: '',
    subscriberEmail: '',
    cardLast4: '',
    cardHolder: '',
    cardExpiry: '',
  });

  const carouselRef = useRef(null);
  const catalogSectionRef = useRef(null);
  const movieCardRefs = useRef({});
  const primary = settings.primaryColor || '#9333EA';

  const envVars = useMemo(() => readSupabaseEnv(), []);
  const supaClient = useMemo(() => createSupabaseRestClient(envVars.url, envVars.anonKey), [envVars.url, envVars.anonKey]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  };

  // Busca dados publicados no Supabase para todos os visitantes
  useEffect(() => {
    let active = true;
    if (!supaClient.enabled) return;

    const pullFromSupabase = async () => {
      const [movRes, sesRes, prodRes, cmbRes, cpnRes, seatRes, setRes] = await Promise.all([
        supaClient.selectTable('movies'),
        supaClient.selectTable('sessions'),
        supaClient.selectTable('products'),
        supaClient.selectTable('combos'),
        supaClient.selectTable('coupons'),
        supaClient.selectTable('seat_states'),
        supaClient.selectTable('settings'),
      ]);
      if (!active) return;

      if (Array.isArray(movRes.data) && movRes.data.length > 0) setMovies(movRes.data);
      if (Array.isArray(sesRes.data) && sesRes.data.length > 0) {
        setSessions(
          sesRes.data.map((s) => ({
            ...s,
            movieId: s.movie_id || s.movieId,
            price: Number(s.price) || 32,
          }))
        );
      }
      if (Array.isArray(prodRes.data)) setProducts(prodRes.data);
      if (Array.isArray(cmbRes.data)) setCombos(cmbRes.data);
      if (Array.isArray(cpnRes.data) && cpnRes.data.length > 0) setCoupons(cpnRes.data);
      if (Array.isArray(seatRes.data) && seatRes.data.length > 0) {
        const mapped = {};
        seatRes.data.forEach((row) => {
          const sid = row.session_id || row.sessionId;
          if (sid) {
            mapped[sid] = {
              sold: Array.isArray(row.sold) ? row.sold : [],
              blocked: Array.isArray(row.blocked) ? row.blocked : [],
              reserved: Array.isArray(row.reserved) ? row.reserved : [],
            };
          }
        });
        setSeatStates((prev) => ({ ...prev, ...mapped }));
      }
      if (Array.isArray(setRes.data) && setRes.data.length > 0) {
        const rowData = setRes.data[0]?.data;
        if (rowData && typeof rowData === 'object') {
          setSettings((prev) => ({ ...prev, ...rowData }));
          if (rowData.clubPlan && typeof rowData.clubPlan === 'object') {
            setClubPlan((prev) => ({ ...prev, ...rowData.clubPlan }));
          }
          if (rowData.auditoriumConfig && typeof rowData.auditoriumConfig === 'object') {
            setAuditoriumLayout(
              createAuditoriumLayout(
                rowData.auditoriumConfig.rowCount || 16,
                rowData.auditoriumConfig.defaultSeatsPerRow || 14,
                rowData.auditoriumConfig.rowSeatCounts || {}
              )
            );
          }
        }
      }
    };

    pullFromSupabase();
    const poll = setInterval(pullFromSupabase, 15000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [supaClient]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ clubSubscriptions, seatStates, orders, coupons })
      );
    } catch {
      // Ignora erro de storage
    }
  }, [clubSubscriptions, seatStates, orders, coupons]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!selectedSession || !activeLocks[selectedSession.id]) {
        setRemainingSeconds(0);
        return;
      }
      const left = Math.max(0, Math.floor((activeLocks[selectedSession.id].expiresAt - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0) {
        setActiveLocks((prev) => {
          const copy = { ...prev };
          delete copy[selectedSession.id];
          return copy;
        });
        setSelectedSeats([]);
        setHalfPriceSeats([]);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [selectedSession, activeLocks]);

  useEffect(() => {
    const targets = Array.from(document.querySelectorAll('.scroll-reveal'));
    if (targets.length === 0) return;
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' }
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [bookingStep, navSection, movies.length, combos.length]);

  const handleRevealSecretCoupon = () => {
    setSecretCouponRevealed(true);
    setCouponCode('CINEMA10');
    setCoupons((prev) => {
      const exists = prev.some((c) => c.code.toUpperCase() === 'CINEMA10');
      if (exists) {
        return prev.map((c) => (c.code.toUpperCase() === 'CINEMA10' ? { ...c, active: true, type: 'percent', value: 10 } : c));
      }
      return [{ id: generateId('cpn'), code: 'CINEMA10', type: 'percent', value: 10, minOrder: 0, active: true }, ...prev];
    });
    showToast('Cupom secreto CINEMA10 (10% OFF) desbloqueado!');
  };

  const scrollCarousel = (direction) => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: direction * 360, behavior: 'smooth' });
  };

  const handleJumpToFeaturedMovie = (movie) => {
    if (!movie) return;
    setNavSection('cartaz');
    setHighlightedMovieId(movie.id);
    setTimeout(() => {
      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const cardEl = movieCardRefs.current[movie.id];
      if (cardEl && carouselRef.current) {
        carouselRef.current.scrollTo({
          left: Math.max(0, cardEl.offsetLeft - carouselRef.current.offsetLeft),
          behavior: 'smooth',
        });
      }
    }, 60);
    setTimeout(() => {
      setHighlightedMovieId((curr) => (curr === movie.id ? null : curr));
    }, 3200);
  };

  const handleGoToPayment = () => {
    if (isGoingToPayment) return;
    setIsGoingToPayment(true);
    setTimeout(() => {
      setIsGoingToPayment(false);
      setBookingStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 700);
  };

  const handleSubscribeClub = (e) => {
    e.preventDefault();
    if (!clubPlan?.active) {
      showToast('A assinatura do Club PLL está pausada no momento.', 'error');
      return;
    }
    if (!clubForm.subscriberName.trim() || !clubForm.subscriberEmail.trim() || clubForm.cardLast4.trim().length < 4) {
      showToast('Preencha seu nome, e-mail e os 4 dígitos finais do cartão de crédito.', 'error');
      return;
    }
    const cleanLast4 = clubForm.cardLast4.replace(/\D/g, '').slice(-4);
    const limit = Math.max(1, Number(clubPlan.monthlySessionsLimit) || 1);
    const newSub = {
      id: generateId('club'),
      createdAt: new Date().toISOString(),
      planName: clubPlan.name || 'Club PLL Mensal',
      monthlyPrice: Number(clubPlan.price) || 0,
      monthlySessionsLimit: limit,
      usedSessionsThisMonth: 0,
      subscriberName: clubForm.subscriberName.trim(),
      subscriberEmail: clubForm.subscriberEmail.trim(),
      cardHolder: (clubForm.cardHolder || clubForm.subscriberName).trim(),
      cardLast4: cleanLast4,
      cardExpiry: clubForm.cardExpiry.trim() || '12/28',
      billingCycle: 'Mensal (Cartão de Crédito)',
      status: 'Ativa',
    };
    setClubSubscriptions((prev) => [newSub, ...prev]);
    setClubForm({ subscriberName: '', subscriberEmail: '', cardLast4: '', cardHolder: '', cardExpiry: '' });
    showToast(`Assinatura do ${newSub.planName} ativada (${limit} sessões/mês)!`);
  };

  const resetBooking = () => {
    setBookingStep(0);
    setSelectedMovie(null);
    setSelectedDate('');
    setSelectedSession(null);
    setSelectedSeats([]);
    setHalfPriceSeats([]);
    setCartItems({});
    setCouponCode('');
    setAppliedCoupon(null);
    setCouponMessage(null);
    setConfirmedOrder(null);
    setRemainingSeconds(0);
  };

  const startMovieBooking = (movie) => {
    const mSessions = sessions.filter((s) => (s.movieId || s.movie_id) === movie.id && s.status === 'ativa');
    const dates = [...new Set(mSessions.map((s) => s.date))].sort();
    setSelectedMovie(movie);
    setSelectedDate(dates[0] || getTodayStr());
    setSelectedSession(null);
    setSelectedSeats([]);
    setHalfPriceSeats([]);
    setBookingStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSession = (session) => {
    setSelectedSession(session);
    setSelectedSeats([]);
    setHalfPriceSeats([]);
    setBookingStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleSeat = (seatId) => {
    if (!selectedSession) return;
    const sState = seatStates[selectedSession.id] || { sold: [], blocked: [], reserved: [] };
    if (sState.sold.includes(seatId) || sState.blocked.includes(seatId) || (sState.reserved || []).includes(seatId)) return;

    setSelectedSeats((prev) => {
      const exists = prev.includes(seatId);
      const next = exists ? prev.filter((id) => id !== seatId) : [...prev, seatId];
      if (exists) setHalfPriceSeats((hp) => hp.filter((id) => id !== seatId));

      if (next.length > 0) {
        const expiresAt = activeLocks[selectedSession.id]?.expiresAt || Date.now() + settings.reservationMinutes * 60 * 1000;
        setActiveLocks((locks) => ({ ...locks, [selectedSession.id]: { seatIds: next, expiresAt } }));
      } else {
        setActiveLocks((locks) => {
          const copy = { ...locks };
          delete copy[selectedSession.id];
          return copy;
        });
      }
      return next;
    });
  };

  const toggleSeatHalfPrice = (seatId) => {
    setHalfPriceSeats((prev) => (prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId]));
  };

  const getSeatPrice = (seatId) => {
    const fullPrice = Number(selectedSession?.price || 0);
    return halfPriceSeats.includes(seatId) ? fullPrice * 0.5 : fullPrice;
  };

  const updateCartItem = (item, delta, isCombo = false) => {
    setCartItems((prev) => {
      const current = prev[item.id]?.qty || 0;
      const nextQty = Math.max(0, current + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      return { ...prev, [item.id]: { id: item.id, name: item.name, price: Number(item.price), qty: nextQty, isCombo } };
    });
  };

  const ticketsTotal = selectedSession ? selectedSeats.reduce((acc, seatId) => acc + getSeatPrice(seatId), 0) : 0;
  const productsTotal = Object.values(cartItems).reduce((acc, item) => acc + item.price * item.qty, 0);
  const subtotal = ticketsTotal + productsTotal;

  const handleApplyCoupon = () => {
    const clean = couponCode.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      setCouponMessage({ ok: false, text: 'Digite um cupom.' });
      return;
    }
    const found = coupons.find((c) => c.code.toUpperCase() === clean && c.active);
    if (!found) {
      setAppliedCoupon(null);
      setCouponMessage({ ok: false, text: 'Cupom inválido ou inativo.' });
      return;
    }
    if (subtotal < Number(found.minOrder || 0)) {
      setAppliedCoupon(null);
      setCouponMessage({ ok: false, text: `Valor mínimo de ${formatBRL(found.minOrder)} exigido.` });
      return;
    }
    setAppliedCoupon(found);
    setCouponMessage({ ok: true, text: `Cupom ${found.code} aplicado!` });
    showToast(`Cupom ${found.code} aplicado.`);
  };

  const discountAmount = useMemo(() => {
    if (!appliedCoupon || subtotal <= 0) return 0;
    const raw = appliedCoupon.type === 'percent' ? subtotal * (Number(appliedCoupon.value) / 100) : Number(appliedCoupon.value);
    return Math.min(subtotal, Math.max(0, Number(raw.toFixed(2))));
  }, [appliedCoupon, subtotal]);

  const grandTotal = Math.max(0, subtotal - discountAmount);

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    const cleanCpf = customer.cpf.replace(/\D/g, '');
    if (!customer.name.trim() || !customer.email.trim() || cleanCpf.length < 11) {
      showToast('Preencha nome, e-mail e um CPF válido com 11 dígitos.', 'error');
      return;
    }
    setIsProcessing(true);
    const orderId = `PED-${Math.floor(1050 + Math.random() * 8900)}`;
    const qrCode = generateQRToken();
    const newOrder = {
      id: orderId,
      createdAt: new Date().toISOString(),
      customerName: customer.name.trim(),
      customerEmail: customer.email.trim(),
      customerCpf: customer.cpf.trim(),
      movieTitle: selectedMovie.title,
      sessionId: selectedSession.id,
      sessionLabel: `${formatDateBR(selectedSession.date)} • ${selectedSession.time} • ${selectedSession.room} • ${selectedSession.format} ${selectedSession.audio}`,
      seats: [...selectedSeats],
      seatTypes: selectedSeats.map((id) => ({ seatId: id, isHalf: halfPriceSeats.includes(id), price: getSeatPrice(id) })),
      items: Object.values(cartItems),
      ticketsTotal,
      productsTotal,
      couponCode: appliedCoupon ? appliedCoupon.code : null,
      discount: discountAmount,
      total: grandTotal,
      paymentMethod,
      paymentStatus: 'Aprovado',
      qrCode,
      ticketUsed: false,
    };

    const currentSeatState = seatStates[selectedSession.id] || { sold: [], blocked: [], reserved: [] };
    const nextSold = [...new Set([...currentSeatState.sold, ...selectedSeats])];

    if (supaClient.enabled) {
      await Promise.all([
        supaClient.upsertRows(
          'orders',
          [
            {
              id: newOrder.id,
              created_at: newOrder.createdAt,
              customer_name: newOrder.customerName,
              customer_email: newOrder.customerEmail,
              customer_cpf: newOrder.customerCpf,
              movie_title: newOrder.movieTitle,
              session_id: newOrder.sessionId,
              session_label: newOrder.sessionLabel,
              seats: newOrder.seats,
              seat_types: newOrder.seatTypes,
              items: newOrder.items,
              tickets_total: newOrder.ticketsTotal,
              products_total: newOrder.productsTotal,
              coupon_code: newOrder.couponCode,
              discount: newOrder.discount,
              total: newOrder.total,
              payment_method: newOrder.paymentMethod,
              payment_status: newOrder.paymentStatus,
              qr_code: newOrder.qrCode,
              ticket_used: false,
            },
          ],
          'id'
        ),
        supaClient.upsertRows(
          'seat_states',
          [
            {
              session_id: selectedSession.id,
              sold: nextSold,
              blocked: currentSeatState.blocked || [],
              reserved: currentSeatState.reserved || [],
              updated_at: new Date().toISOString(),
            },
          ],
          'session_id'
        ),
      ]);
    }

    setOrders((prev) => [newOrder, ...prev]);
    setSeatStates((prev) => ({
      ...prev,
      [selectedSession.id]: { ...currentSeatState, sold: nextSold },
    }));
    setActiveLocks((prev) => {
      const copy = { ...prev };
      delete copy[selectedSession.id];
      return copy;
    });
    setConfirmedOrder(newOrder);
    setSelectedSeats([]);
    setHalfPriceSeats([]);
    setCartItems({});
    setIsProcessing(false);
    setBookingStep(5);
    showToast(`Pedido ${orderId} confirmado!`);
  };

  const nowShowing = useMemo(() => {
    const list = movies.filter((m) => m.status === 'em_cartaz');
    if (!settings.featuredMovieId) return list;
    const featuredIdx = list.findIndex((m) => m.id === settings.featuredMovieId);
    if (featuredIdx <= 0) return list;
    const copy = [...list];
    const [featuredItem] = copy.splice(featuredIdx, 1);
    return [featuredItem, ...copy];
  }, [movies, settings.featuredMovieId]);

  const movieSessions = selectedMovie
    ? sessions.filter((s) => (s.movieId || s.movie_id) === selectedMovie.id && s.status === 'ativa')
    : [];
  const availableDates = [...new Set(movieSessions.map((s) => s.date))].sort();
  const filteredSessions = movieSessions.filter((s) => s.date === selectedDate);

  const ratingBadgeColor = (rating) => {
    if (rating === 'L') return 'bg-emerald-600 text-white';
    if (rating === '10') return 'bg-sky-500 text-white';
    if (rating === '12') return 'bg-amber-500 text-white';
    if (rating === '14') return 'bg-orange-500 text-white';
    if (rating === '16') return 'bg-rose-600 text-white';
    return 'bg-zinc-800 text-white';
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07030F] text-zinc-100 font-sans antialiased overflow-x-hidden relative">
      <style>{`
        @keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes floatGlow { 0%, 100% { transform: translateY(0px) scale(1); opacity: 0.45; } 50% { transform: translateY(-10px) scale(1.06); opacity: 0.7; } }
        @keyframes featuredBounce { 0%, 100% { transform: translateY(0px) scale(1); } 30% { transform: translateY(-10px) scale(1.02); } 55% { transform: translateY(0px) scale(0.99); } 75% { transform: translateY(-5px) scale(1.01); } }
        .animate-fade-up { animation: fadeUp 0.5s ease-out both; }
        .animate-float-glow { animation: floatGlow 6s ease-in-out infinite; }
        .animate-featured-bounce { animation: featuredBounce 1.15s cubic-bezier(0.28, 0.84, 0.42, 1) 2; }
        .btn-glow:hover { box-shadow: 0 0 22px rgba(147, 51, 234, 0.55); transform: translateY(-1px) scale(1.02); }
        .scroll-reveal { opacity: 0; transform: translateY(24px) scale(0.985); transition: opacity 0.6s ease, transform 0.6s ease; }
        .scroll-reveal.is-visible { opacity: 1; transform: translateY(0) scale(1); }
      `}</style>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl border bg-zinc-900 text-zinc-100 border-zinc-700">
          {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
          {toast.type === 'error' && <XCircle className="w-5 h-5 text-rose-400 shrink-0" />}
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}

      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="animate-float-glow absolute -top-24 -left-24 w-96 h-96 rounded-full bg-purple-700/25 blur-3xl" />
        <div className="animate-float-glow absolute top-1/3 -right-24 w-80 h-80 rounded-full bg-fuchsia-600/20 blur-3xl" style={{ animationDelay: '2s' }} />
      </div>

      {/* CABEÇALHO PÚBLICO */}
      <header className="sticky top-0 z-40 bg-[#0B0516]/90 backdrop-blur-xl border-b border-purple-500/20 shadow-lg shadow-purple-950/30">
        <div className="max-w-md md:max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => { resetBooking(); setNavSection('cartaz'); }}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-black text-base shadow-lg tracking-tighter shrink-0" style={{ backgroundColor: primary }}>
              {settings.logoText || 'PLL'}
            </div>
            <div className="leading-none">
              <span className="font-black text-2xl sm:text-3xl text-white tracking-tight block">{settings.cinemaName}</span>
              <span className="text-xs sm:text-sm font-black text-zinc-200 mt-1 block tracking-wide">Bilheteria Online • {settings.address}</span>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1">
            {[
              { id: 'cartaz', label: 'Programação' },
              { id: 'bomboniere', label: 'Bomboniére' },
              { id: 'promocoes', label: 'Promoções & Club' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => { resetBooking(); setNavSection(item.id); }}
                className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${bookingStep === 0 && navSection === item.id ? 'text-white' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'}`}
                style={bookingStep === 0 && navSection === item.id ? { backgroundColor: primary } : undefined}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-md md:max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {bookingStep === 0 && (
          <div className="space-y-10">
            {(() => {
              const heroFeaturedMovie = movies.find((m) => m.id === settings.featuredMovieId) || nowShowing[0] || movies[0];
              return (
                <section className="animate-fade-up relative overflow-hidden bg-gradient-to-br from-purple-950/80 via-[#120724] to-black border border-purple-500/30 rounded-3xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-2xl">
                  {settings.bannerUrl && (
                    <img src={settings.bannerUrl} alt={settings.cinemaName} className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none" />
                  )}
                  <div className="flex flex-col gap-5 relative max-w-2xl">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-purple-500/20 text-purple-200 border border-purple-400/30 w-fit">
                      <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                      Bem-vindo ao {settings.cinemaName} • {settings.address}
                    </div>
                    <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
                      Sua sessão <span className="bg-gradient-to-r from-purple-400 via-fuchsia-400 to-purple-300 bg-clip-text text-transparent">começa aqui</span>
                    </h1>
                    <p className="text-sm sm:text-base text-purple-100/75">
                      Escolha seu filme favorito, selecione o horário, reserve seus assentos no mapa interativo e receba seu ingresso com QR Code na hora.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button onClick={() => setNavSection('cartaz')} className="btn-glow px-6 py-3.5 rounded-xl text-sm font-extrabold text-white flex items-center justify-center gap-2" style={{ backgroundColor: primary }}>
                        Ver filmes e horários <ArrowRight className="w-4 h-4" />
                      </button>
                      <button onClick={() => setNavSection('bomboniere')} className="px-6 py-3.5 rounded-xl text-sm font-bold border border-purple-500/30 bg-purple-950/40 text-purple-100 hover:bg-purple-900/50">
                        Explorar bomboniere
                      </button>
                    </div>
                  </div>
                  {heroFeaturedMovie && (
                    <button
                      type="button"
                      onClick={() => handleJumpToFeaturedMovie(heroFeaturedMovie)}
                      className="relative group text-left bg-zinc-950/90 border border-purple-400/50 rounded-2xl p-4 flex items-center gap-4 lg:max-w-sm w-full cursor-pointer"
                    >
                      <img src={heroFeaturedMovie.poster || settings.posterUrl} alt={heroFeaturedMovie.title} className="w-20 h-28 object-cover rounded-xl shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase text-white" style={{ backgroundColor: primary }}>Filme Principal</span>
                        <h2 className="text-lg font-black text-white truncate">{heroFeaturedMovie.title}</h2>
                        <p className="text-xs text-zinc-400 line-clamp-2">{heroFeaturedMovie.genre} • {heroFeaturedMovie.duration} min</p>
                      </div>
                    </button>
                  )}
                </section>
              );
            })()}

            {navSection === 'cartaz' && (
              <section ref={catalogSectionRef} className="scroll-reveal is-visible space-y-5 scroll-mt-24">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white">Programação • Em Cartaz</h2>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">Toque para escolher data e horário</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => scrollCarousel(-1)} className="p-2 rounded-xl border border-purple-500/30 bg-zinc-950 text-zinc-200"><ChevronLeft className="w-4 h-4" /></button>
                    <button type="button" onClick={() => scrollCarousel(1)} className="p-2 rounded-xl border border-purple-500/30 bg-zinc-950 text-zinc-200"><ChevronRight className="w-4 h-4" /></button>
                  </div>
                </div>
                <div ref={carouselRef} className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3">
                  {nowShowing.map((movie) => {
                    const mSessions = sessions.filter((s) => (s.movieId || s.movie_id) === movie.id && s.status === 'ativa');
                    const minPrice = mSessions.length > 0 ? Math.min(...mSessions.map((s) => Number(s.price))) : 0;
                    const isHighlighted = highlightedMovieId === movie.id;
                    return (
                      <article
                        key={movie.id}
                        ref={(el) => { if (el) movieCardRefs.current[movie.id] = el; }}
                        className={`group snap-start shrink-0 w-[82vw] sm:w-[320px] lg:w-[350px] bg-zinc-950 rounded-2xl overflow-hidden flex flex-col ${isHighlighted ? 'animate-featured-bounce border-2 border-fuchsia-400' : 'border border-zinc-800'}`}
                      >
                        <div className="relative h-64 bg-zinc-900 overflow-hidden">
                          <img src={movie.poster || settings.posterUrl} alt={movie.title} className="w-full h-full object-cover" />
                          <span className={`absolute top-3 right-3 w-7 h-7 rounded-md flex items-center justify-center text-xs font-extrabold ${ratingBadgeColor(movie.rating)}`}>{movie.rating}</span>
                        </div>
                        <div className="p-5 flex-1 flex flex-col">
                          <div className="flex items-center gap-2 text-xs text-zinc-400 mb-1.5">
                            <span>{movie.genre}</span><span>•</span><span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {movie.duration} min</span>
                          </div>
                          <h3 className="text-lg font-bold text-white">{movie.title}</h3>
                          <p className="text-sm text-zinc-400 mt-1.5 line-clamp-2 flex-1">{movie.synopsis}</p>
                          <div className="mt-4 pt-4 border-t border-zinc-800 flex items-center justify-between gap-3">
                            <div>
                              <span className="text-[11px] text-zinc-500 block">A partir de</span>
                              <span className="text-sm font-bold text-white">{minPrice > 0 ? formatBRL(minPrice) : 'Sem sessões'}</span>
                            </div>
                            <button onClick={() => startMovieBooking(movie)} disabled={mSessions.length === 0} className="px-4 py-2.5 rounded-xl text-sm font-bold text-white flex items-center gap-1.5 disabled:opacity-40" style={{ backgroundColor: primary }}>
                              <Ticket className="w-4 h-4" /> Comprar
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {navSection === 'promocoes' && (
              <section className="scroll-reveal is-visible space-y-6">
                <div className="bg-gradient-to-br from-purple-950/70 via-zinc-950 to-zinc-950 border border-purple-500/35 rounded-3xl p-6 space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-purple-500/20 pb-4">
                    <div>
                      <h2 className="text-2xl font-black text-white">{clubPlan.name}</h2>
                      <p className="text-sm text-zinc-300">{clubPlan.description}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-white">{formatBRL(clubPlan.price)}/mês</span>
                      <span className="block text-xs font-bold text-emerald-400">Até {clubPlan.monthlySessionsLimit} sessões/mês</span>
                    </div>
                  </div>
                  <form onSubmit={handleSubscribeClub} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input required placeholder="Seu nome completo *" value={clubForm.subscriberName} onChange={(e) => setClubForm({ ...clubForm, subscriberName: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm" />
                    <input required type="email" placeholder="Seu e-mail *" value={clubForm.subscriberEmail} onChange={(e) => setClubForm({ ...clubForm, subscriberEmail: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm" />
                    <input placeholder="Nome no cartão" value={clubForm.cardHolder} onChange={(e) => setClubForm({ ...clubForm, cardHolder: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm" />
                    <div className="grid grid-cols-2 gap-2">
                      <input required maxLength={4} placeholder="4 últimos dígitos *" value={clubForm.cardLast4} onChange={(e) => setClubForm({ ...clubForm, cardLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })} className="px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm font-mono" />
                      <input maxLength={5} placeholder="Validade (12/28)" value={clubForm.cardExpiry} onChange={(e) => setClubForm({ ...clubForm, cardExpiry: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm font-mono" />
                    </div>
                    <button type="submit" className="md:col-span-2 py-3 rounded-xl text-sm font-extrabold text-white" style={{ backgroundColor: primary }}>
                      Assinar por {formatBRL(clubPlan.price)}/mês
                    </button>
                  </form>
                </div>
              </section>
            )}

            {navSection === 'bomboniere' && (
              <section className="scroll-reveal is-visible space-y-5">
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">Bomboniére & Combos</h2>
                {combos.length === 0 && products.length === 0 ? (
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-400">
                    Os combos e pipocas serão adicionados em breve.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[...combos, ...products].map((item) => (
                      <div key={item.id} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                        <div>
                          <h4 className="font-bold text-white">{item.name}</h4>
                          <p className="text-xs text-zinc-400">{item.description}</p>
                        </div>
                        <span className="font-black text-white">{formatBRL(item.price)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ETAPA 1: SESSÕES */}
        {bookingStep === 1 && selectedMovie && (
          <div className="space-y-6">
            <button onClick={resetBooking} className="text-xs font-bold text-zinc-400 hover:text-white">← Voltar aos filmes</button>
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 flex gap-5">
              <img src={selectedMovie.poster} alt={selectedMovie.title} className="w-24 h-36 object-cover rounded-xl shrink-0" />
              <div>
                <h2 className="text-2xl font-extrabold text-white">{selectedMovie.title}</h2>
                <p className="text-xs text-zinc-400 mt-1">{selectedMovie.genre} • {selectedMovie.duration} min</p>
                <p className="text-sm text-zinc-300 mt-2">{selectedMovie.synopsis}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(availableDates.length > 0 ? availableDates : [getTodayStr()]).map((d) => (
                <button key={d} onClick={() => setSelectedDate(d)} className={`px-4 py-2.5 rounded-xl text-sm font-bold ${selectedDate === d ? 'text-white' : 'bg-zinc-950 border border-zinc-800 text-zinc-300'}`} style={selectedDate === d ? { backgroundColor: primary } : undefined}>
                  {formatDateBR(d)}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredSessions.map((ses) => (
                <button key={ses.id} onClick={() => handleSelectSession(ses)} className="text-left bg-zinc-950 border border-zinc-800 hover:border-purple-500/50 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-extrabold text-white">{ses.time}</span>
                    <span className="text-sm font-bold" style={{ color: primary }}>{formatBRL(ses.price)}</span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">{ses.room} • {ses.format} • {ses.audio}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ETAPA 2: ASSENTOS */}
        {bookingStep === 2 && selectedSession && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button onClick={() => setBookingStep(1)} className="text-xs font-bold text-zinc-400 hover:text-white">← Trocar horário</button>
              {selectedSeats.length > 0 && (
                <div className="px-3 py-1.5 rounded-full bg-amber-500/15 text-amber-300 text-xs font-bold">
                  Reserva expira em {formatTimer(remainingSeconds)}
                </div>
              )}
            </div>
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-5 overflow-x-auto">
              <div className="min-w-[600px] flex flex-col items-center gap-1.5">
                {Object.keys(auditoriumLayout).map((row) => (
                  <div key={row} className="flex items-center gap-1.5">
                    <span className="w-5 text-xs font-bold text-zinc-500 text-right mr-1">{row}</span>
                    {(auditoriumLayout[row] || []).map((seat) => {
                      if (seat.type === 'gap') return <div key={seat.id} className="w-7 h-7" />;
                      const sState = seatStates[selectedSession.id] || { sold: [], blocked: [], reserved: [] };
                      const isSold = sState.sold.includes(seat.id);
                      const isBlocked = sState.blocked.includes(seat.id);
                      const isReserved = (sState.reserved || []).includes(seat.id);
                      const isSelected = selectedSeats.includes(seat.id);
                      return (
                        <button
                          key={seat.id}
                          disabled={isSold || isBlocked || isReserved}
                          onClick={() => toggleSeat(seat.id)}
                          style={isSelected ? { backgroundColor: primary } : undefined}
                          className={`w-7 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center ${
                            isSold ? 'bg-zinc-800 text-zinc-600' : isReserved ? 'bg-purple-500 text-white' : isBlocked ? 'bg-amber-400 text-amber-950' : isSelected ? 'text-white' : 'bg-sky-500 text-white'
                          }`}
                        >
                          {seat.type === 'pcd' ? <Accessibility className="w-3.5 h-3.5" /> : seat.number}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              {selectedSeats.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-3 border-t border-zinc-800">
                  {selectedSeats.map((seatId) => {
                    const isHalf = halfPriceSeats.includes(seatId);
                    return (
                      <button
                        key={seatId}
                        type="button"
                        onClick={() => toggleSeatHalfPrice(seatId)}
                        className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-xs font-bold text-white"
                      >
                        {seatId}: {isHalf ? 'Meia Estudante' : 'Inteira'} ({formatBRL(getSeatPrice(seatId))})
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="flex items-center justify-between pt-4 border-t border-zinc-800">
                <span className="text-lg font-extrabold text-white">Total: {formatBRL(ticketsTotal)}</span>
                <button disabled={selectedSeats.length === 0} onClick={() => setBookingStep(3)} className="px-5 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40" style={{ backgroundColor: primary }}>
                  Continuar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ETAPA 3: BOMBONIERE OPCIONAL */}
        {bookingStep === 3 && (
          <div className="space-y-6">
            <div className="flex justify-between">
              <button onClick={() => setBookingStep(2)} className="text-xs font-bold text-zinc-400 hover:text-white">← Voltar</button>
              <button onClick={handleGoToPayment} disabled={isGoingToPayment} className="px-6 py-3 rounded-xl text-sm font-bold text-white flex items-center gap-2" style={{ backgroundColor: primary }}>
                {isGoingToPayment ? <><Loader2 className="w-4 h-4 animate-spin" /> Preparando pagamento...</> : <>Ir para pagamento <ChevronRight className="w-4 h-4" /></>}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...combos, ...products].map((item) => {
                const qty = cartItems[item.id]?.qty || 0;
                return (
                  <div key={item.id} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-white">{item.name}</h4>
                      <p className="text-sm font-extrabold text-white">{formatBRL(item.price)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {qty > 0 && <button onClick={() => updateCartItem(item, -1)} className="w-8 h-8 rounded-lg bg-zinc-800 text-white">-</button>}
                      {qty > 0 && <span className="font-bold">{qty}</span>}
                      <button onClick={() => updateCartItem(item, 1)} className="px-3 h-8 rounded-lg text-xs font-bold text-white" style={{ backgroundColor: primary }}>+</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ETAPA 4: CHECKOUT */}
        {bookingStep === 4 && (
          <form onSubmit={handleCheckoutSubmit} className="max-w-2xl mx-auto bg-zinc-950 border border-zinc-800 rounded-2xl p-6 space-y-4">
            <button type="button" onClick={() => setBookingStep(3)} className="text-xs font-bold text-zinc-400">← Voltar</button>
            <h2 className="text-xl font-extrabold text-white">Dados do Comprador e Pagamento</h2>
            <input required placeholder="Nome completo *" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm" />
            <input required type="email" placeholder="E-mail *" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm" />
            <input required maxLength={14} placeholder="CPF * (000.000.000-00)" value={customer.cpf} onChange={(e) => setCustomer({ ...customer, cpf: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-sm" />
            <div className="flex gap-2">
              <input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="Cupom de desconto" className="flex-1 px-3 py-2 rounded-xl border border-zinc-800 bg-zinc-900 text-white text-xs font-mono uppercase" />
              <button type="button" onClick={handleApplyCoupon} className="px-4 py-2 rounded-xl bg-zinc-800 text-white text-xs font-bold">Aplicar</button>
            </div>
            {couponMessage && <p className={`text-xs ${couponMessage.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{couponMessage.text}</p>}
            <button type="submit" disabled={isProcessing} className="w-full py-3.5 rounded-xl text-sm font-extrabold text-white" style={{ backgroundColor: primary }}>
              {isProcessing ? 'Processando pagamento...' : `Confirmar pagamento • ${formatBRL(grandTotal)}`}
            </button>
          </form>
        )}

        {/* ETAPA 5: INGRESSO DIGITAL */}
        {bookingStep === 5 && confirmedOrder && (
          <div className="max-w-lg mx-auto bg-zinc-950 border border-zinc-800 rounded-3xl p-6 text-center space-y-5">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <h2 className="text-2xl font-extrabold text-white">Seu Ingresso está Pronto</h2>
            <div className="flex flex-col items-center p-4 bg-zinc-900 rounded-2xl">
              <QRCodeSVG value={confirmedOrder.qrCode} size={164} />
              <span className="font-mono text-sm font-bold mt-2 text-white">{confirmedOrder.qrCode}</span>
            </div>
            <button onClick={resetBooking} className="w-full py-3 rounded-xl text-sm font-bold text-white" style={{ backgroundColor: primary }}>Voltar à programação</button>
          </div>
        )}
      </main>

      {/* RODAPÉ PÚBLICO */}
      <footer className="bg-zinc-950 border-t border-zinc-800 py-8 mt-12">
        <div className="max-w-md md:max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© {new Date().getFullYear()} {settings.cinemaName} • {settings.address}</p>
          {!secretCouponRevealed ? (
            <button type="button" onClick={handleRevealSecretCoupon} className="text-[11px] text-zinc-700 hover:text-purple-400 px-2 py-1">•••</button>
          ) : (
            <span className="text-purple-300 font-bold">Cupom 10% OFF: <strong className="font-mono text-white">CINEMA10</strong></span>
          )}
        </div>
      </footer>

      {detailMovie && (
        <div onClick={() => setDetailMovie(null)} className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-3xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-bold text-white">{detailMovie.title}</h3>
              <button onClick={() => setDetailMovie(null)} className="text-zinc-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-sm text-zinc-300">{detailMovie.synopsis}</p>
          </div>
        </div>
      )}
    </div>
  );
}
