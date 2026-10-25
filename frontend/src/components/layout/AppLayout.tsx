import { useState, useRef, useEffect, useLayoutEffect, Fragment } from "react";
import type { ReactNode, CSSProperties } from "react";
import { createPortal } from "react-dom";
import { NavLink, Outlet, useNavigate, useLocation, Link } from "react-router-dom";
import { Search as SearchIcon, UserPlus, Wallet, UsersRound, Receipt, FolderPlus, HelpCircle, LifeBuoy, GraduationCap, Compass, Sun, Moon, Monitor, LogOut, Star, PanelLeft, GripVertical, ChevronDown, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useLocalPref } from "@/lib/cmd";
import { authApi } from "@/api/auth";
import toast from "react-hot-toast";
import GlobalSearch from "./GlobalSearch";
import BranchSwitcher from "./BranchSwitcher";
import { CommandPalette, SplitButton, Kbd, Menu, openPalette, type Command, type MenuItem } from "@/components/ui";
import { TourHost, startTour } from "@/components/tour/TourHost";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { SupportModal, openSupport } from "@/components/support/SupportModal";
import { setThemeMode } from "@/lib/theme";

/* ===== SVG ikonlar (feather uslubi, maketdagidek) ===== */
const ICONS: Record<string, ReactNode> = {
  home: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  students: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  groups: <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></>,
  check: <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></>,
  edit: <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z" /></>,
  leads: <><path d="M9 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-4" /><rect x="9" y="2" width="6" height="6" rx="1" /></>,
  dollar: <><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
  expense: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></>,
  wallet: <><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" /><path d="M3 5v14a2 2 0 0 0 2 2h16v-5" /><path d="M18 12a2 2 0 0 0 0 4h4v-4z" /></>,
  branch: <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></>,
  book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>,
  staff: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><line x1="19" y1="8" x2="19" y2="14" /><line x1="22" y1="11" x2="16" y2="11" /></>,
  bell: <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></>,
  journal: <><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></>,
  meal: <><path d="M3 2v7a3 3 0 0 0 3 3 3 3 0 0 0 3-3V2" /><line x1="6" y1="12" x2="6" y2="22" /><path d="M18 2v20" /><path d="M18 9c2 0 3-1.5 3-4s-1-3-3-3" /></>,
  dish: <><circle cx="12" cy="13" r="7" /><path d="M3 13h18" /><line x1="12" y1="2" x2="12" y2="6" /></>,
  receipt: <><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z" /><line x1="8" y1="8" x2="16" y2="8" /><line x1="8" y1="13" x2="14" y2="13" /></>,
  alert: <><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></>,
  chart: <><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></>,
  sparkles: <><path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z" /></>,
  building: <><path d="M3 21h18" /><path d="M5 21V7l7-4 7 4v14" /><path d="M9 9h.01M9 13h.01M9 17h.01M15 9h.01M15 13h.01M15 17h.01" /></>,
  door: <><path d="M3 21h18" /><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17" /><circle cx="14" cy="12" r="1" /></>,
  plug: <><path d="M12 22v-5" /><path d="M9 8V2" /><path d="M15 8V2" /><path d="M18 8v4a6 6 0 0 1-12 0V8z" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>,
};

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

interface NavItem {
  to: string;
  label: string;
  icon: string;
  roles?: string[];
  subtitle?: string;
}
interface NavSection {
  label: string;
  items: NavItem[];
}

const ADMINS = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ADMIN"];
const TEACHERS = ["TEACHER", "ASSISTANT_TEACHER"];
const KITCHEN = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "COOK"];

const NAV_SECTIONS: NavSection[] = [
  {
    label: "Asosiy",
    items: [
      { to: "/owner", label: "Bosh sahifa", icon: "home", roles: ["OWNER", "SUPER_ADMIN"], subtitle: "Bugungi umumiy ko'rsatkichlar" },
      { to: "/admin", label: "Bosh sahifa", icon: "home", roles: ["BRANCH_ADMIN", "ADMIN", "ACCOUNTANT", "HR_MANAGER", "RECEPTIONIST"], subtitle: "Bugungi umumiy ko'rsatkichlar" },
      { to: "/teacher", label: "Bosh sahifa", icon: "home", roles: TEACHERS, subtitle: "Bugungi darslaringiz" },
      { to: "/students", label: "Bolalar", icon: "students", roles: [...ADMINS, "RECEPTIONIST", "NURSE"], subtitle: "Bolalar ro'yxati va boshqaruvi" },
      { to: "/groups", label: "Guruhlar", icon: "groups", roles: [...ADMINS, "RECEPTIONIST"], subtitle: "Guruhlar boshqaruvi" },
      { to: "/teacher/groups", label: "Guruhlarim", icon: "groups", roles: TEACHERS, subtitle: "Sizga biriktirilgan guruhlar" },
      { to: "/schedule", label: "Faoliyat jadvali", icon: "calendar", roles: [...ADMINS, "TEACHER"], subtitle: "Xonalar va oylik dars rejasi" },
      { to: "/attendance", label: "Davomat", icon: "check", roles: ADMINS, subtitle: "Oylik jadval, kiritish va tarix" },
      { to: "/teacher/attendance/monthly", label: "Davomat", icon: "check", roles: TEACHERS, subtitle: "Kunlik belgilash va oylik jadval" },
      { to: "/journal", label: "Kunlik jurnal", icon: "journal", roles: [...TEACHERS, ...ADMINS], subtitle: "Ovqat, uyqu, kayfiyat va sog'liq" },
      { to: "/menu", label: "Ovqatlanish", icon: "meal", roles: [...ADMINS, ...TEACHERS, "COOK", "NURSE"], subtitle: "Kunlik menyu va allergiya nazorati" },
      { to: "/menu/dishes", label: "Taomlar", icon: "dish", roles: KITCHEN, subtitle: "Taom kartotekasi va allergenlar" },
      { to: "/leads", label: "Qabul", icon: "leads", roles: [...ADMINS, "RECEPTIONIST"], subtitle: "Lead voronkasi va qabul jarayoni" },
    ],
  },
  {
    label: "Moliya",
    items: [
      { to: "/payments", label: "To'lovlar", icon: "dollar", roles: [...ADMINS, "ACCOUNTANT"], subtitle: "Moliyaviy operatsiyalar" },
      { to: "/tariffs", label: "Tariflar", icon: "receipt", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"], subtitle: "Tarif va qo'shimcha xizmatlar" },
      { to: "/debtors", label: "Qarzdorlik", icon: "alert", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"], subtitle: "Muddat bo'yicha qarzdorlar" },
      { to: "/expenses", label: "Xarajatlar", icon: "expense", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"], subtitle: "Xarajatlar hisobi" },
      { to: "/payroll", label: "Maosh", icon: "wallet", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "HR_MANAGER", "ACCOUNTANT"], subtitle: "Xodimlar ish haqi" },
      { to: "/staff-attendance", label: "Xodim davomati", icon: "check", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "HR_MANAGER"], subtitle: "Ishlangan kun/soat va avans" },
    ],
  },
  {
    label: "Boshqaruv",
    items: [
      { to: "/reports", label: "Hisobotlar", icon: "chart", roles: ADMINS, subtitle: "Operatsion va moliyaviy hisobotlar" },
      { to: "/ai", label: "AI yordamchi", icon: "sparkles", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ADMIN", "ACCOUNTANT", "HR_MANAGER"], subtitle: "Savol-javob va tahlil" },
      { to: "/branches", label: "Filiallar", icon: "branch", roles: ["OWNER", "SUPER_ADMIN"], subtitle: "Filiallar reytingi va statistikasi" },
      { to: "/organizations", label: "Tashkilotlar", icon: "building", roles: ["OWNER", "SUPER_ADMIN"], subtitle: "Tarif va foydalanish" },
      { to: "/integrations", label: "Integratsiyalar", icon: "plug", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ADMIN"], subtitle: "SMS/Email va yetkazish jurnali" },
      { to: "/courses", label: "Kurslar", icon: "book", roles: ADMINS, subtitle: "Kurslar katalogi" },
      { to: "/rooms", label: "Xonalar", icon: "door", roles: ADMINS, subtitle: "Filial xonalari va konflikt nazorati" },
      { to: "/employees", label: "Xodimlar", icon: "staff", roles: ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "HR_MANAGER"], subtitle: "Xodimlar va maosh tarixi" },
      { to: "/notifications", label: "Bildirishnomalar", icon: "bell", subtitle: "Tizim xabarlari" },
      { to: "/settings", label: "Sozlamalar", icon: "settings", subtitle: "Ko'rinish, shrift o'lchami va afzalliklar" },
    ],
  },
];

const EXACT_PATHS = ["/owner", "/admin", "/teacher", "/attendance", "/groups"];

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useLocalPref<boolean>("sidebar:collapsed", false);
  const [pinned, setPinned] = useLocalPref<string[]>("sidebar:pinned", []);
  const [navOrder, setNavOrder] = useLocalPref<Record<string, string[]>>("sidebar:order", {});
  const [collapsedSections, setCollapsedSections] = useLocalPref<string[]>("sidebar:collapsedSections", []);
  const [pinnedOpen, setPinnedOpen] = useLocalPref<boolean>("sidebar:pinnedOpen", true);
  const [tip, setTip] = useState<{ label: string; top: number; left: number } | null>(null);
  const [navQuery, setNavQuery] = useState("");
  const toggleSection = (label: string) => setCollapsedSections((cs) => (cs.includes(label) ? cs.filter((x) => x !== label) : [...cs, label]));
  const dragTo = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  // Scroll'da tepaga o'tgan bo'limlar avtomatik yig'iladi (sakrashsiz — scrollTop kompensatsiyasi bilan)
  const navRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>();
  const foldAnchor = useRef<{ top: number; height: number } | null>(null);
  const foldInstant = useRef(false);
  const revealing = useRef(false); // programmatik "reveal" davomida scroll-kompensatsiya o'chiriladi
  const [scrollFolded, setScrollFolded] = useState<string[]>([]);
  const onNavScroll = () => {
    if (revealing.current) return; // reveal davomida fold hisoblanmaydi (race/oscillatsiyaning oldini oladi)
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const cont = navRef.current;
      if (!cont) return;
      const cTop = cont.getBoundingClientRect().top;
      const hs = [...cont.querySelectorAll<HTMLElement>("[data-nh]")].sort((a, b) => Number(a.dataset.idx) - Number(b.dataset.idx));
      const stuck = hs.map((h) => h.getBoundingClientRect().top <= cTop + Number(h.dataset.idx) * NAV_HEADER_H + 1);
      const folded: string[] = [];
      hs.forEach((h, k) => { if (k + 1 < hs.length && stuck[k + 1]) folded.push(h.dataset.label as string); });
      setScrollFolded((prev) => {
        if (prev.length === folded.length && prev.every((x, i) => x === folded[i])) return prev;
        // Reveal paytida kompensatsiya qilmaymiz — aks holda oscillatsiya bo'lib yomon nuqtaga tushadi
        foldAnchor.current = revealing.current ? null : { top: cont.scrollTop, height: cont.scrollHeight };
        foldInstant.current = true;
        return folded;
      });
    });
  };
  // Yig'ilgandan keyin scrollTop'ni to'g'rilash — ko'rinishdagi kontent joyida qoladi
  useLayoutEffect(() => {
    const cont = navRef.current;
    if (cont && foldAnchor.current) {
      cont.scrollTop = foldAnchor.current.top - (foldAnchor.current.height - cont.scrollHeight);
      foldAnchor.current = null;
    }
    foldInstant.current = false;
  }, [scrollFolded]);

  // Qidiruv o'zgarganda ro'yxat tepaga qaytadi va eski scroll-yig'ish holati tozalanadi
  useEffect(() => {
    setScrollFolded([]);
    if (navRef.current) navRef.current.scrollTop = 0;
  }, [navQuery]);

  // Global "/" — istalgan bo'limда sahifadagi qidiruv maydoniga fokus (kursor ichida)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const el = document.querySelector<HTMLInputElement>("[data-search]");
      if (el) { e.preventDefault(); el.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const { user, clearAuth } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const sections = NAV_SECTIONS.map((s) => ({
    ...s,
    items: s.items.filter((i) => !i.roles || (user && i.roles.includes(user.role))),
  })).filter((s) => s.items.length > 0);

  // Joriy sahifa sarlavhasi (eng uzun mos yo'l)
  const allItems = sections.flatMap((s) => s.items);
  const togglePin = (to: string) => setPinned((ps) => (ps.includes(to) ? ps.filter((p) => p !== to) : [...ps, to]));
  const pinnedItems = pinned.map((to) => allItems.find((i) => i.to === to)).filter(Boolean) as NavItem[];
  const q = navQuery.trim().toLowerCase();
  // Sidebar bo'limlarini foydalanuvchi tartibiga solish (drag-and-drop).
  // DIQQAT: quyidagi visibleSections shuni chaqiradi — e'lon undan OLDIN turishi shart (TDZ).
  const orderSectionItems = (section: NavSection) => {
    const ord = navOrder[section.label];
    if (!ord) return section.items;
    return [...section.items].sort((a, b) => {
      const ia = ord.indexOf(a.to), ib = ord.indexOf(b.to);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });
  };
  // Nom va tavsif bo'yicha qidiramiz ("davomat", "oylik jadval" — ikkalasi ham topadi)
  const matchesQuery = (i: NavItem) =>
    !q || i.label.toLowerCase().includes(q) || (i.subtitle ?? "").toLowerCase().includes(q);
  // Hamma bo'limlarni bittada ochish/yopish
  const hasPinned = pinnedItems.length > 0;
  // Stacking sticky sarlavhalar uchun
  const NAV_HEADER_H = 34;
  const showTezkorSection = q === "" && hasPinned;
  const visibleSections = sections.filter((s) => orderSectionItems(s).some(matchesQuery));
  // height NAV_HEADER_H+1 → qo'shni sarlavhalar 1px ustma-ust tushib, orasida kontent ko'rinmaydi
  // willChange/translateZ — sarlavhani alohida GPU qatlamiga ko'taradi: scroll paytida
  // kontent sarlavha ustidan "sizib" ko'rinmaydi (kompozitsiya flicker'ining oldini oladi).
  const stickyHeaderStyle = (idx: number): CSSProperties => ({
    position: "sticky",
    top: idx * NAV_HEADER_H,
    height: NAV_HEADER_H + 1,
    zIndex: 30 - idx,
    background: "var(--sidebar-bg)",
    willChange: "transform",
    transform: "translateZ(0)",
    backfaceVisibility: "hidden",
  });
  // Scroll tufayli yig'ilgan (stacked) sarlavhani bosganda — uni ko'rinishga scroll qilib ochamiz.
  // Fold'ni vaqtincha tozalab, to'liq yoyilgan layoutda offsetTop'ni o'lchaymiz, so'ng shu bo'lim
  // o'z sticky uyasiga tushadigan scrollTop'ga o'tamiz — tepadagilar yana yig'iladi, bu bo'lim ochiq qoladi.
  const revealSection = (idx: number, label: string) => {
    const cont = navRef.current;
    if (!cont) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    foldAnchor.current = null;
    revealing.current = true;
    if (label === "__pinned") setPinnedOpen(true);
    else setCollapsedSections((cs) => cs.filter((x) => x !== label));
    // idx dan yuqoridagilar yig'ilgan (stacked) qoladi, bosilgan bo'lim va undan pastdagilar ochiladi.
    // scrollTop=0 → bosilgan bo'lim yuqoridagi ingichka sarlavhalar ostida ochiq turadi (deterministik, oscillatsiyasiz).
    const order = [showTezkorSection ? "__pinned" : null, ...visibleSections.map((s) => s.label)].filter(Boolean) as string[];
    // foldInstant qo'yilmaydi → grid-template-rows 220ms transition ishlaydi (yengil ochilish animatsiyasi).
    // scrollTop esa instant (smooth scroll reveal davomida qayta-yig'ishni keltirib chiqaradi).
    setScrollFolded(order.slice(0, idx));
    cont.scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { revealing.current = false; }));
  };
  const allOpen = sections.every((s) => !collapsedSections.includes(s.label)) && (!hasPinned || pinnedOpen);
  const toggleAll = () => {
    if (allOpen) { setCollapsedSections(sections.map((s) => s.label)); if (hasPinned) setPinnedOpen(false); }
    else { setCollapsedSections([]); setPinnedOpen(true); }
  };

  const handleNavDrop = (sectionLabel: string, targetTo: string) => {
    const from = dragTo.current;
    dragTo.current = null; setDragOver(null);
    if (!from || from === targetTo) return;
    // "Tezkor" bo'limi ichida tartiblash
    if (sectionLabel === "__pinned") {
      const list = [...pinned];
      const fi = list.indexOf(from);
      if (fi < 0) return;
      list.splice(fi, 1);
      const ti = list.indexOf(targetTo);
      list.splice(ti < 0 ? list.length : ti, 0, from);
      setPinned(list);
      return;
    }
    const section = sections.find((s) => s.label === sectionLabel);
    if (!section) return;
    const list = orderSectionItems(section).map((i) => i.to);
    const fi = list.indexOf(from);
    if (fi < 0) return; // faqat shu bo'lim ichida
    list.splice(fi, 1);
    const ti = list.indexOf(targetTo);
    list.splice(ti < 0 ? list.length : ti, 0, from);
    setNavOrder({ ...navOrder, [sectionLabel]: list });
  };
  const current =
    allItems
      .filter((i) => location.pathname === i.to || location.pathname.startsWith(i.to + "/"))
      .sort((a, b) => b.to.length - a.to.length)[0] ?? null;

  const initials = user?.full_name
    ?.split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // ── Global "+ Yaratish" (split-button) ──
  const createItems: MenuItem[] = [
    { id: "c-student", label: "Yangi bola", icon: <UserPlus className="w-4 h-4" />, onSelect: () => navigate("/students?new=1") },
    { id: "c-payment", label: "Yangi to'lov", icon: <Wallet className="w-4 h-4" />, onSelect: () => navigate("/payments") },
    { id: "c-lead", label: "Yangi so'rov (lead)", icon: <UsersRound className="w-4 h-4" />, onSelect: () => navigate("/leads") },
    { separator: true },
    { id: "c-group", label: "Yangi guruh", icon: <FolderPlus className="w-4 h-4" />, onSelect: () => navigate("/groups") },
    { id: "c-expense", label: "Yangi xarajat", icon: <Receipt className="w-4 h-4" />, onSelect: () => navigate("/expenses") },
  ];

  // ── Command palette buyruqlari: navigatsiya + yaratish ──
  const commands: Command[] = [
    ...allItems.map((i) => ({
      id: `go:${i.to}`,
      title: i.label,
      group: "O'tish",
      keywords: i.subtitle,
      icon: <Icon name={i.icon} size={16} />,
      perform: () => navigate(i.to),
    })),
    { id: "new-student", title: "Yangi bola qo'shish", group: "Yaratish", keywords: "bola o'quvchi qo'shish create", icon: <UserPlus className="w-4 h-4" />, perform: () => navigate("/students?new=1") },
    { id: "new-payment", title: "To'lov qabul qilish", group: "Yaratish", keywords: "to'lov pul kassa", icon: <Wallet className="w-4 h-4" />, perform: () => navigate("/payments") },
    { id: "new-lead", title: "Yangi so'rov (lead)", group: "Yaratish", keywords: "lead qabul mijoz", icon: <UsersRound className="w-4 h-4" />, perform: () => navigate("/leads") },
    { id: "new-group", title: "Yangi guruh", group: "Yaratish", keywords: "guruh sinf", icon: <FolderPlus className="w-4 h-4" />, perform: () => navigate("/groups") },
    // ── Yordam va sozlamalar ──
    { id: "page-tour", title: "Ushbu sahifa qo'llanmasi", group: "Yordam", keywords: "tur qo'llanma o'rganish tutor help tour", icon: <GraduationCap className="w-4 h-4" />, perform: () => startTour() },
    { id: "welcome-tour", title: "Umumiy tanishuv (tur)", group: "Yordam", keywords: "welcome tanishuv boshlash onboarding", icon: <Compass className="w-4 h-4" />, perform: () => startTour("welcome") },
    { id: "support", title: "Qo'llab-quvvatlash", group: "Yordam", keywords: "support yordam aloqa telegram muammo", icon: <LifeBuoy className="w-4 h-4" />, perform: () => openSupport() },
    { id: "theme-light", title: "Mavzu: Yorqin", group: "Sozlamalar", keywords: "theme mavzu yorqin light kunduzgi", icon: <Sun className="w-4 h-4" />, perform: () => setThemeMode("light") },
    { id: "theme-dark", title: "Mavzu: Tungi", group: "Sozlamalar", keywords: "theme mavzu tungi dark tun qorong'i", icon: <Moon className="w-4 h-4" />, perform: () => setThemeMode("dark") },
    { id: "theme-system", title: "Mavzu: Sistema", group: "Sozlamalar", keywords: "theme mavzu sistema system avtomatik", icon: <Monitor className="w-4 h-4" />, perform: () => setThemeMode("system") },
    { id: "logout", title: "Tizimdan chiqish", group: "Sozlamalar", keywords: "logout chiqish exit", icon: <LogOut className="w-4 h-4" />, perform: () => handleLogout() },
  ];

  const handleLogout = async () => {
    try {
      const refresh = localStorage.getItem("refresh_token") || "";
      await authApi.logout(refresh);
    } catch {}
    clearAuth();
    navigate("/login");
    toast.success("Chiqish muvaffaqiyatli");
  };

  const renderNavItem = (item: NavItem, opts: { pinnable?: boolean; sectionLabel?: string } = {}) => {
    const isPinned = pinned.includes(item.to);
    const canDrag = !!opts.sectionLabel && !collapsed;
    return (
      <li
        key={item.to}
        draggable={canDrag}
        onDragStart={canDrag ? (e) => { dragTo.current = item.to; e.dataTransfer.effectAllowed = "move"; } : undefined}
        onDragOver={canDrag ? (e) => { e.preventDefault(); if (dragOver !== item.to) setDragOver(item.to); } : undefined}
        onDragEnd={canDrag ? () => { dragTo.current = null; setDragOver(null); } : undefined}
        onDrop={canDrag ? () => handleNavDrop(opts.sectionLabel!, item.to) : undefined}
        className={`group/nav relative ${canDrag ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        {dragOver === item.to && dragTo.current && dragTo.current !== item.to && (
          <span className="absolute left-2 right-2 -top-px h-0.5 rounded-full z-10" style={{ background: "var(--accent)" }} />
        )}
        <NavLink
          to={item.to}
          end={EXACT_PATHS.includes(item.to)}
          onClick={() => setMobileOpen(false)}
          onMouseEnter={collapsed ? (e) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ label: item.label, top: r.top + r.height / 2, left: r.right + 10 }); } : undefined}
          onMouseLeave={collapsed ? () => setTip(null) : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 ${collapsed ? "md:justify-center md:px-0" : "pr-9"} px-3 py-2.5 rounded-lg text-[0.88rem] transition-colors ${
              isActive ? "font-semibold" : "font-medium hover:bg-[var(--sidebar-hover)]"
            }`
          }
          style={({ isActive }) => ({
            background: isActive ? "var(--sidebar-active)" : undefined,
            color: isActive ? "var(--sidebar-active-text)" : "var(--sidebar-text)",
          })}
        >
          <span className="w-5 h-5 flex items-center justify-center shrink-0">
            <Icon name={item.icon} />
          </span>
          {!collapsed && <span className="truncate flex-1">{item.label}</span>}
        </NavLink>
        {/* O'ng tomon amallar: sudrash tutqichi + pin — yoyilgan holatda hoverda */}
        {opts.pinnable && !collapsed && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); togglePin(item.to); }}
              title={isPinned ? "Tezkordan olib tashlash" : "Tezkorga qo'shish"}
              className={`p-1 rounded-md transition-opacity ${isPinned ? "opacity-100" : "opacity-0 group-hover/nav:opacity-100"}`}
              style={{ color: isPinned ? "#fbbf24" : "var(--sidebar-label)" }}
            >
              <Star className="w-3.5 h-3.5" fill={isPinned ? "currentColor" : "none"} />
            </button>
            {canDrag && (
              <span title="Sudrab tartibini o'zgartiring" className="p-0.5 opacity-0 group-hover/nav:opacity-100 transition-opacity cursor-grab" style={{ color: "var(--sidebar-label)" }}>
                <GripVertical className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "var(--bg)" }}>
      {/* Mobil backdrop */}
      {mobileOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 md:hidden animate-fade-in" onClick={() => setMobileOpen(false)} />
      )}

      {/* ===== SIDEBAR ===== */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 w-[260px] ${collapsed ? "md:w-[76px]" : "md:w-[260px]"} flex flex-col shrink-0 overflow-hidden transition-[transform,width] duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
        style={{ background: "var(--sidebar-bg)", borderRight: "1px solid var(--sidebar-border)" }}
      >
        {/* Logo + yig'ish/yoyish — sticky (tepada qotib turadi) */}
        <div className={`shrink-0 flex items-center gap-3 pt-6 pb-4 ${collapsed ? "md:flex-col md:gap-3 md:px-3" : "justify-between px-6"} px-6`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0" style={{ background: "var(--accent)" }}>
              <Icon name="branch" size={22} />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <h1 className="text-lg font-bold leading-none" style={{ color: "var(--text-primary)" }}>BogchaCRM</h1>
                <span className="text-[0.7rem] block mt-1" style={{ color: "var(--sidebar-text)" }}>
                  Boshqaruv tizimi
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-1">
            {/* Yig'ish / yoyish (macOS uslubidagi sidebar ikoni) */}
            <button
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? "Panelni yoyish" : "Panelni yig'ish"}
              className="hidden md:flex items-center justify-center w-8 h-8 rounded-lg text-[color:var(--sidebar-label)] hover:text-[color:var(--text-primary)] hover:bg-[var(--sidebar-hover)] transition-colors"
            >
              <PanelLeft className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={() => setMobileOpen(false)}
              className="md:hidden text-[color:var(--sidebar-label)] hover:text-[color:var(--text-primary)] text-xl leading-none"
              aria-label="Yopish"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Tezkor qidiruv — bo'limlar bo'yicha tez o'tish */}
        {!collapsed && (
          <div className="shrink-0 px-4 pb-2 flex items-center gap-1.5">
            <div className="relative flex-1">
              <SearchIcon className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: "var(--sidebar-label)" }} />
              <input
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Bo'limlarda qidirish…"
                className="w-full h-8 pl-8 pr-7 rounded-lg text-[0.82rem] placeholder:text-[color:var(--sidebar-label)] focus:outline-none focus:ring-1 focus:ring-[color:var(--accent)]"
                style={{ color: "var(--text-primary)", background: "var(--sidebar-hover)" }}
              />
              {navQuery && (
                <button onClick={() => setNavQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--sidebar-label)] hover:text-[color:var(--text-primary)] text-sm leading-none">✕</button>
              )}
            </div>
            {!q && (
              <button onClick={toggleAll} title={allOpen ? "Hammasini yig'ish" : "Hammasini ochish"} className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg text-[color:var(--sidebar-label)] hover:text-[color:var(--text-primary)] hover:bg-[var(--sidebar-hover)] transition-colors">
                {allOpen ? <ChevronsDownUp className="w-4 h-4" /> : <ChevronsUpDown className="w-4 h-4" />}
              </button>
            )}
          </div>
        )}

        {/* Bo'limlar — scroll. Sarlavha tepaga yetganda o'sha bo'lim avtomatik yig'iladi (sakrashsiz).
            DIQQAT: bu yerda padding-top BO'LMASLIGI kerak. `position:sticky; top:0` content box'ga
            nisbatan o'lchanadi — padding-top bo'lsa sarlavha shuncha px pastda qotadi va tepasida
            kontent ko'rinib qoladigan tirqish hosil bo'ladi. */}
        <div ref={navRef} onScroll={onNavScroll} className="relative flex-1 overflow-y-auto overflow-x-hidden pb-2">
          {/* Tezkor — teng bo'lim, sticky sarlavha (idx 0) */}
          {showTezkorSection && (
            collapsed ? (
              <div className="mb-1">
                <ul className="flex flex-col gap-0.5 px-3">
                  {pinnedItems.map((item) => renderNavItem(item, { pinnable: true, sectionLabel: "__pinned" }))}
                </ul>
                <div className="mx-3 my-2 h-px" style={{ background: "var(--sidebar-border)" }} />
              </div>
            ) : (() => {
              const open = pinnedOpen && !scrollFolded.includes("__pinned");
              return (
                <Fragment>
                  <button data-nh data-idx={0} data-label="__pinned" onClick={() => scrollFolded.includes("__pinned") ? revealSection(0, "__pinned") : setPinnedOpen((o) => !o)} style={{ ...stickyHeaderStyle(0), letterSpacing: "0.08em", color: "var(--sidebar-label)" }} className="w-full flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase px-6 hover:text-[color:var(--text-primary)] transition-colors">
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
                    <Star className="w-3 h-3" fill="currentColor" /> Tezkor
                  </button>
                  <div className="grid px-3 mb-1" style={{ gridTemplateRows: open ? "1fr" : "0fr", transition: foldInstant.current ? "none" : "grid-template-rows 220ms cubic-bezier(.4,0,.2,1)" }}>
                    <div className="overflow-hidden">
                      <ul className="flex flex-col gap-0.5">
                        {pinnedItems.map((item) => renderNavItem(item, { pinnable: true, sectionLabel: "__pinned" }))}
                      </ul>
                    </div>
                  </div>
                </Fragment>
              );
            })()
          )}

          {visibleSections.map((section, i) => {
            const items = orderSectionItems(section).filter(matchesQuery);
            const idx = (showTezkorSection ? 1 : 0) + i;
            if (collapsed) {
              return (
                <div key={section.label} data-tour={`nav-${section.label.toLowerCase()}`} className="mb-1">
                  <div className="mx-3 mt-3 mb-1 h-px" style={{ background: "var(--sidebar-border)" }} />
                  <ul className="flex flex-col gap-0.5 px-3">
                    {items.map((item) => renderNavItem(item, { pinnable: true, sectionLabel: section.label }))}
                  </ul>
                </div>
              );
            }
            // Qidiruv paytida scroll-yig'ish e'tiborga olinmaydi — aks holda topilgan bo'lim yopiq qolardi
            const open = q ? true : !collapsedSections.includes(section.label) && !scrollFolded.includes(section.label);
            return (
              <Fragment key={section.label}>
                <button
                  data-tour={`nav-${section.label.toLowerCase()}`}
                  data-nh data-idx={idx} data-label={section.label}
                  onClick={() => { if (q) return; if (scrollFolded.includes(section.label)) revealSection(idx, section.label); else toggleSection(section.label); }}
                  style={{ ...stickyHeaderStyle(idx), letterSpacing: "0.08em", color: "var(--sidebar-label)" }}
                  className="w-full flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase px-6 hover:text-[color:var(--text-primary)] transition-colors"
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
                  {section.label}
                </button>
                <div className="grid px-3 mb-1" style={{ gridTemplateRows: open ? "1fr" : "0fr", transition: foldInstant.current ? "none" : "grid-template-rows 220ms cubic-bezier(.4,0,.2,1)" }}>
                  <div className="overflow-hidden">
                    <ul className="flex flex-col gap-0.5">
                      {items.map((item) => renderNavItem(item, { pinnable: true, sectionLabel: section.label }))}
                    </ul>
                  </div>
                </div>
              </Fragment>
            );
          })}

          {q && visibleSections.length === 0 && (
            <p className="px-6 py-6 text-[0.78rem] text-center" style={{ color: "var(--sidebar-label)" }}>
              «{navQuery.trim()}» bo'yicha bo'lim topilmadi
            </p>
          )}
        </div>

        {/* Foydalanuvchi — sticky (pastda qotib turadi) */}
        <div className="shrink-0 p-4" style={{ borderTop: "1px solid var(--sidebar-border)" }}>
          <div className={`flex items-center gap-2.5 p-2 rounded-lg ${collapsed ? "md:flex-col md:gap-2 md:p-1" : ""}`}>
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0"
              style={{ background: "var(--accent)" }}
              title={collapsed ? `${user?.full_name} · ${user?.role}` : undefined}
            >
              {initials || "?"}
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <div className="text-[0.82rem] font-semibold truncate" style={{ color: "var(--text-primary)" }}>{user?.full_name}</div>
                <div className="text-[0.68rem]" style={{ color: "var(--sidebar-text)" }}>
                  {user?.role}
                </div>
              </div>
            )}
            <button
              onClick={handleLogout}
              className="text-[color:var(--sidebar-label)] hover:text-red-400 transition-colors p-1"
              title="Chiqish"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </aside>

      {/* Yig'ilgan panelда hover tooltip (animatsiyali) */}
      {collapsed && tip && createPortal(
        <div
          style={{ position: "fixed", left: tip.left, top: tip.top, transform: "translateY(-50%)" }}
          className="z-[60] pointer-events-none px-2.5 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-medium shadow-xl whitespace-nowrap animate-tip ring-1 ring-white/10"
        >
          {tip.label}
        </div>,
        document.body,
      )}

      {/* ===== MAIN ===== */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header
          className="flex items-center gap-4 px-4 md:px-8 py-4 bg-white shrink-0"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          <button
            onClick={() => setMobileOpen(true)}
            className="md:hidden p-1 -ml-1"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Menyu"
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          {/* Mobil sarlavha */}
          <h2 className="md:hidden flex-1 min-w-0 text-base font-bold truncate" style={{ color: "var(--text-primary)" }}>
            {current?.label ?? "BogchaCRM"}
          </h2>

          {/* Markaziy Google-uslub qidiruv (⌘K) */}
          <button
            data-tour="cmdk"
            onClick={openPalette}
            className="hidden md:flex items-center gap-3 h-11 flex-1 max-w-xl mx-auto px-4 rounded-full text-sm transition-all hover:shadow-sm"
            style={{ background: "var(--bg)", color: "var(--text-muted)" }}
            title="Buyruqlar (⌘K)"
          >
            <SearchIcon className="w-[18px] h-[18px]" />
            <span className="text-[13px] flex-1 text-left truncate">Hamma narsani qidirish yoki buyruq berish…</span>
            <Kbd>⌘K</Kbd>
          </button>

          {/* §4.6 — global qidiruv va filial switcher */}
          <div className="md:hidden"><GlobalSearch /></div>
          <span data-tour="branch"><BranchSwitcher /></span>

          {/* Global "+ Yaratish" */}
          <div className="hidden sm:block" data-tour="create">
            <SplitButton label="Yaratish" onClick={() => navigate("/students?new=1")} items={createItems} />
          </div>

          {/* Mavzu (Yorqin / Tungi / Sistema) */}
          <ThemeToggle />

          {/* Qo'llanma va yordam */}
          <Menu
            align="right"
            items={[
              { header: "Yordam" },
              { id: "page-tour", label: "Ushbu sahifa qo'llanmasi", icon: <GraduationCap className="w-4 h-4" />, onSelect: () => startTour() },
              { id: "welcome-tour", label: "Umumiy tanishuv", icon: <Compass className="w-4 h-4" />, onSelect: () => startTour("welcome") },
              { separator: true },
              { id: "support", label: "Qo'llab-quvvatlash", icon: <LifeBuoy className="w-4 h-4" />, onSelect: () => openSupport() },
            ]}
            trigger={({ toggle, open }) => (
              <button
                data-tour="help"
                onClick={toggle}
                className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center transition-colors hover:bg-gray-50"
                style={{ borderColor: "var(--border)", color: open ? "var(--accent)" : "var(--text-secondary)" }}
                title="Yordam va qo'llanma"
              >
                <HelpCircle className="w-[18px] h-[18px]" />
              </button>
            )}
          />

          <Link
            to="/notifications"
            className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center relative transition-colors hover:bg-gray-50"
            style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
            title="Bildirishnomalar"
          >
            <Icon name="bell" size={18} />
          </Link>
        </header>

        {/* ⌘K command palette */}
        <CommandPalette commands={commands} />

        {/* Qo'llanma (Tutor) hosti + qo'llab-quvvatlash */}
        <TourHost />
        <SupportModal />

        {/* Kontent */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
