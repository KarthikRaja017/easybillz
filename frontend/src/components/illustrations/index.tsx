/* Original SVG illustration system — brand palette, professional flat style.
   Each scene is distinct; never repeat the same illustration on one page. */
const B = "#6D4AFF", L = "#9878FF", O = "#F97316", G = "#16A36A", Y = "#E9A23B", R = "#E05252", S = "#E8EAF2", D = "#171923";
type P = { className?: string };
const wrap = (cls: string | undefined, inner: React.ReactNode) => (
  <svg viewBox="0 0 240 180" className={cls} role="img" aria-hidden="true">{inner}</svg>);

export const EmptyIllustration = ({ className }: P) => wrap(className, <>
  <circle cx="120" cy="88" r="66" fill="#EFEAFF" /><circle cx="52" cy="42" r="7" fill={Y} /><circle cx="192" cy="52" r="5" fill={O} /><circle cx="186" cy="132" r="8" fill="#D9F2E6" />
  <path d="M66 122a54 40 0 0 1 108 0Z" fill="#fff" stroke={B} strokeWidth="4" />
  <circle cx="120" cy="76" r="7" fill={O} /><rect x="54" y="122" width="132" height="9" rx="4.5" fill={B} />
  <rect x="86" y="142" width="68" height="7" rx="3.5" fill={S} /><path d="M40 96h14M186 96h14" stroke={L} strokeWidth="4" strokeLinecap="round" />
</>);
export const ErrorIllustration = ({ className }: P) => wrap(className, <>
  <circle cx="120" cy="88" r="66" fill="#FDECEC" /><circle cx="48" cy="50" r="6" fill={Y} /><circle cx="194" cy="120" r="7" fill="#EFEAFF" />
  <rect x="78" y="44" width="84" height="96" rx="12" fill="#fff" stroke={R} strokeWidth="4" />
  <path d="M96 66h48M96 84h34" stroke={S} strokeWidth="7" strokeLinecap="round" />
  <circle cx="120" cy="116" r="15" fill={R} /><path d="M120 108v10" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><circle cx="120" cy="123" r="2.4" fill="#fff" />
</>);
export const SuccessIllustration = ({ className }: P) => wrap(className, <>
  <circle cx="120" cy="88" r="66" fill="#E2F5EC" /><circle cx="46" cy="60" r="6" fill={O} /><circle cx="196" cy="46" r="5" fill={B} /><circle cx="188" cy="134" r="7" fill={Y} />
  <circle cx="120" cy="90" r="38" fill={G} /><path d="m102 90 13 13 24-26" stroke="#fff" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  <path d="M62 138h116" stroke={S} strokeWidth="7" strokeLinecap="round" />
</>);
export const OnboardingIllustration = ({ className }: P) => wrap(className, <>
  <rect x="28" y="30" width="184" height="124" rx="18" fill="#EFEAFF" />
  <rect x="48" y="52" width="86" height="82" rx="12" fill="#fff" />
  <path d="M62 72h58M62 90h42M62 108h50" stroke={S} strokeWidth="8" strokeLinecap="round" />
  <circle cx="168" cy="82" r="26" fill={B} /><path d="M152 96a16 12 0 0 1 32 0Z" fill="#fff" /><circle cx="168" cy="78" r="4" fill={O} />
  <rect x="146" y="118" width="46" height="12" rx="6" fill={O} /><circle cx="52" cy="140" r="5" fill={G} />
</>);
export const KitchenIllustration = ({ className }: P) => wrap(className, <>
  <circle cx="120" cy="90" r="64" fill="#FFF1E6" />
  <path d="M88 118V76a16 16 0 0 1 10-15 20 20 0 0 1 44 0 16 16 0 0 1 10 15v42Z" fill="#fff" stroke={D} strokeWidth="4" />
  <rect x="82" y="118" width="76" height="16" rx="6" fill={B} /><path d="M104 92v18M120 88v22M136 92v18" stroke={L} strokeWidth="5" strokeLinecap="round" />
  <path d="M56 140h128" stroke={O} strokeWidth="6" strokeLinecap="round" />
</>);
export const ChartIllustration = ({ className }: P) => wrap(className, <>
  <rect x="34" y="26" width="172" height="128" rx="16" fill="#EAF2FF" />
  <rect x="58" y="96" width="22" height="38" rx="6" fill={B} /><rect x="92" y="76" width="22" height="58" rx="6" fill={O} />
  <rect x="126" y="56" width="22" height="78" rx="6" fill={G} /><rect x="160" y="42" width="22" height="92" rx="6" fill={Y} />
  <path d="M52 84 104 62l36-14 44-18" stroke={D} strokeWidth="4" fill="none" strokeLinecap="round" />
</>);
export const PosIllustration = ({ className }: P) => wrap(className, <>
  <rect x="52" y="34" width="100" height="116" rx="14" fill={D} /><rect x="64" y="48" width="76" height="44" rx="8" fill="#EFEAFF" />
  <path d="M74 64h56M74 78h34" stroke={B} strokeWidth="6" strokeLinecap="round" />
  {[0,1,2].map(r=>[0,1,2].map(c=><rect key={`${r}${c}`} x={66+c*26} y={102+r*15} width="20" height="10" rx="3" fill={r===2&&c===2?O:"#3A3F55"} />))}
  <rect x="142" y="58" width="52" height="80" rx="8" fill="#fff" stroke={S} strokeWidth="3" />
  <path d="M152 76h32M152 90h24M152 104h28" stroke={S} strokeWidth="6" strokeLinecap="round" /><circle cx="168" cy="124" r="8" fill={G} />
</>);
export const QrIllustration = ({ className }: P) => wrap(className, <>
  <rect x="66" y="24" width="108" height="136" rx="16" fill="#fff" stroke={B} strokeWidth="4" />
  <rect x="84" y="44" width="30" height="30" rx="6" fill="none" stroke={D} strokeWidth="5" /><rect x="126" y="44" width="30" height="30" rx="6" fill="none" stroke={D} strokeWidth="5" />
  <rect x="84" y="86" width="30" height="30" rx="6" fill="none" stroke={D} strokeWidth="5" />
  <path d="M128 88h12v12h-12zM146 106h10v10h-10zM128 122h28" fill={O} />
  <rect x="90" y="132" width="60" height="10" rx="5" fill={B} />
</>);

export const DashboardIllustration = ({ className }: P) => wrap(className, <>
  <rect x="30" y="24" width="180" height="132" rx="16" fill="#fff" stroke={S} strokeWidth="3" />
  <rect x="30" y="24" width="180" height="26" rx="13" fill={B} /><circle cx="48" cy="37" r="5" fill="#fff" /><rect x="62" y="32" width="52" height="9" rx="4.5" fill="#fff" opacity=".75" />
  <rect x="46" y="64" width="44" height="34" rx="9" fill="#EFEAFF" /><rect x="98" y="64" width="44" height="34" rx="9" fill="#FFF1E6" /><rect x="150" y="64" width="44" height="34" rx="9" fill="#E2F5EC" />
  <path d="M46 132l28-18 24 10 30-22 26 8 40-24" stroke={O} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  <circle cx="194" cy="86" r="6" fill={G} />
</>);
export const TeamIllustration = ({ className }: P) => wrap(className, <>
  <circle cx="120" cy="88" r="64" fill="#EFEAFF" />
  <circle cx="88" cy="76" r="17" fill={B} /><path d="M58 126a30 22 0 0 1 60 0Z" fill={B} />
  <circle cx="150" cy="76" r="17" fill={O} /><path d="M120 126a30 22 0 0 1 60 0Z" fill={O} />
  <circle cx="119" cy="62" r="14" fill={D} /><path d="M94 108a25 19 0 0 1 50 0Z" fill={D} />
  <rect x="84" y="134" width="72" height="9" rx="4.5" fill={S} />
</>);
export const InventoryIllustration = ({ className }: P) => wrap(className, <>
  <rect x="34" y="40" width="172" height="10" rx="5" fill={S} /><rect x="34" y="96" width="172" height="10" rx="5" fill={S} /><rect x="34" y="148" width="172" height="10" rx="5" fill={S} />
  <rect x="52" y="14" width="34" height="26" rx="5" fill={B} /><rect x="98" y="14" width="34" height="26" rx="5" fill={Y} /><rect x="144" y="14" width="34" height="26" rx="5" fill={G} />
  <rect x="62" y="62" width="40" height="34" rx="6" fill={O} /><rect x="118" y="62" width="40" height="34" rx="6" fill="#EFEAFF" stroke={B} strokeWidth="3" />
  <rect x="52" y="114" width="34" height="34" rx="6" fill="#EAF2FF" stroke={L} strokeWidth="3" /><rect x="104" y="114" width="34" height="34" rx="6" fill={B} /><rect x="156" y="114" width="34" height="34" rx="6" fill={R} />
</>);
export const LoyaltyIllustration = ({ className }: P) => wrap(className, <>
  <rect x="40" y="42" width="160" height="100" rx="18" fill={B} /><rect x="40" y="42" width="160" height="30" rx="15" fill={D} opacity=".22" />
  <path d="M120 118s-26-15-26-32a14 14 0 0 1 26-7 14 14 0 0 1 26 7c0 17-26 32-26 32Z" fill="#fff" />
  <circle cx="66" cy="57" r="6" fill={Y} /><rect x="82" y="52" width="46" height="9" rx="4.5" fill="#fff" opacity=".8" />
  <path d="M58 128h52" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity=".75" />
</>);
export const BranchIllustration = ({ className }: P) => wrap(className, <>
  <path d="M120 84 62 52M120 84l58-32M120 84v44" stroke={S} strokeWidth="6" strokeLinecap="round" />
  <circle cx="120" cy="84" r="17" fill={B} /><path d="M110 84a10 8 0 0 1 20 0Z" fill="#fff" />
  <rect x="34" y="28" width="56" height="42" rx="11" fill="#FFF1E6" stroke={O} strokeWidth="3" /><path d="M46 52h32M46 62h20" stroke={O} strokeWidth="5" strokeLinecap="round" />
  <rect x="150" y="28" width="56" height="42" rx="11" fill="#E2F5EC" stroke={G} strokeWidth="3" /><path d="M162 52h32M162 62h20" stroke={G} strokeWidth="5" strokeLinecap="round" />
  <rect x="92" y="122" width="56" height="42" rx="11" fill="#EFEAFF" stroke={B} strokeWidth="3" /><path d="M104 146h32M104 156h20" stroke={B} strokeWidth="5" strokeLinecap="round" />
</>);
export const ShieldIllustration = ({ className }: P) => wrap(className, <>
  <circle cx="120" cy="90" r="64" fill="#EFEAFF" />
  <path d="M120 34l44 15v34c0 30-19 50-44 62-25-12-44-32-44-62V49Z" fill={B} />
  <path d="M120 46l32 11v26c0 23-14 38-32 48-18-10-32-25-32-48V57Z" fill="#fff" opacity=".16" />
  <path d="m99 91 15 15 29-31" stroke="#fff" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  <circle cx="52" cy="48" r="6" fill={O} /><circle cx="190" cy="130" r="7" fill={G} />
</>);
