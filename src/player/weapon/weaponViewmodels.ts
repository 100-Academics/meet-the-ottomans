import { DEFAULT_WEAPON_VIEWMODEL_BY_ARCHETYPE, type WeaponViewmodelId } from './weaponEras';

/**
 * Era-specific 2D HUD SVG weapon viewmodels.
 * Keyed by WeaponViewmodelId so upgraded versions of a weapon concept across
 * eras render visually distinct hardware (e.g., Flintlock -> Revolver ->
 * Service Pistol -> Tactical Pistol; Long Rifle -> Bolt-Action -> Sniper Rifle).
 */
export function getWeaponViewmodelSvg(viewmodelIdOrName: string): string {
  const id = (DEFAULT_WEAPON_VIEWMODEL_BY_ARCHETYPE[viewmodelIdOrName] ?? viewmodelIdOrName) as WeaponViewmodelId;

  switch (id) {
    // --- Slot 1: Melee ---
    case 'kilij':
    case 'sword':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 108 14 Q 68 58 64 112 L 78 114 Q 84 66 118 22 Z" fill="#cfd8e3" stroke="#39414a" stroke-width="2.5"/>
        <rect x="46" y="108" width="48" height="10" rx="4" fill="#d4a759" stroke="#5c4114" stroke-width="2"/>
        <rect x="63" y="118" width="14" height="30" rx="3" fill="#5c3317" stroke="#2a1507" stroke-width="2"/>
        <circle cx="70" cy="150" r="7" fill="#d4a759" stroke="#5c4114" stroke-width="2"/>
      </svg>`;
    case 'shamshir':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 122 20 Q 70 40 60 112 L 72 114 Q 84 52 128 28 Z" fill="#dfe6ee" stroke="#39414a" stroke-width="2.2"/>
        <path d="M 44 109 Q 70 100 96 109 L 94 117 Q 70 112 46 117 Z" fill="#e0b863" stroke="#5a3f12" stroke-width="2"/>
        <path d="M 64 117 H 76 V 144 Q 76 154 62 152 L 58 144 Q 64 142 64 134 Z" fill="#3a2315" stroke="#1b0f08" stroke-width="2"/>
        <circle cx="70" cy="128" r="2.2" fill="#e0b863"/>
      </svg>`;
    case 'saber':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 102 10 Q 72 56 66 112 L 78 113 Q 84 62 110 18 Z" fill="#d8e0e8" stroke="#2e363f" stroke-width="2.2"/>
        <path d="M 66 112 Q 44 126 60 148 L 69 148 Q 56 128 76 118" fill="none" stroke="#d4a759" stroke-width="6"/>
        <rect x="64" y="114" width="14" height="32" rx="3" fill="#2c2a29" stroke="#141312" stroke-width="2"/>
        <path d="M 64 122 H 78 M 64 130 H 78 M 64 138 H 78" stroke="#d4a759" stroke-width="1.5"/>
        <rect x="52" y="109" width="42" height="7" rx="3" fill="#d4a759" stroke="#5a3f12" stroke-width="2"/>
      </svg>`;
    case 'trenchKnife':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <polygon points="70,18 82,88 58,88" fill="#aeb7c0" stroke="#262b30" stroke-width="2.5"/>
        <line x1="70" y1="22" x2="70" y2="86" stroke="#dce2e8" stroke-width="2"/>
        <rect x="48" y="88" width="44" height="8" rx="2" fill="#8b6935" stroke="#30210e" stroke-width="2"/>
        <rect x="60" y="96" width="20" height="46" rx="4" fill="#5e3e22" stroke="#23160a" stroke-width="2"/>
        <path d="M 60 96 Q 38 106 42 119 Q 38 132 60 142" fill="none" stroke="#b38a45" stroke-width="6"/>
        <polygon points="40,104 33,108 41,112" fill="#b38a45"/>
        <polygon points="39,119 32,121 39,126" fill="#b38a45"/>
        <polygon points="41,132 34,136 44,139" fill="#b38a45"/>
      </svg>`;
    case 'combatKnife':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 74 16 Q 85 48 82 94 H 58 L 62 34 Q 65 20 74 16 Z" fill="#6f7982" stroke="#1f252a" stroke-width="2.5"/>
        <path d="M 62 56 L 56 60 L 62 64 L 56 68 L 62 72 L 56 76 L 62 80" fill="none" stroke="#252c31" stroke-width="2"/>
        <rect x="46" y="94" width="48" height="9" rx="2" fill="#3b4136" stroke="#161a14" stroke-width="2"/>
        <rect x="60" y="103" width="20" height="40" rx="3" fill="#4f5741" stroke="#1d2117" stroke-width="2"/>
        <path d="M 60 112 H 80 M 60 120 H 80 M 60 128 H 80 M 60 136 H 80" stroke="#2d3325" stroke-width="2.5"/>
        <rect x="57" y="143" width="26" height="8" rx="2" fill="#2e3236" stroke="#14171a" stroke-width="2"/>
      </svg>`;
    case 'tacticalKnife':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 78 14 L 84 94 H 56 L 62 38 Q 66 20 78 14 Z" fill="#2f353d" stroke="#111519" stroke-width="2.5"/>
        <path d="M 78 18 L 81 88" stroke="#64707d" stroke-width="2"/>
        <path d="M 59 64 L 53 68 L 59 72 L 53 76 L 59 80 L 53 84 L 59 88" fill="none" stroke="#111519" stroke-width="2.2"/>
        <rect x="44" y="94" width="52" height="8" rx="2" fill="#1d2227" stroke="#0d0f12" stroke-width="2"/>
        <path d="M 58 102 H 82 L 80 145 Q 70 154 60 145 Z" fill="#22272d" stroke="#0d0f12" stroke-width="2"/>
        <circle cx="70" cy="112" r="2.5" fill="#4d5761"/>
        <circle cx="70" cy="136" r="2.5" fill="#4d5761"/>
        <path d="M 61 124 H 79" stroke="#d97724" stroke-width="2.5"/>
      </svg>`;

    // --- Slot 2: Rapid-Fire ---
    case 'volleyGun':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="10" y="28" width="96" height="8" rx="2" fill="#707880" stroke="#22262a" stroke-width="1.8"/>
        <rect x="10" y="36" width="96" height="8" rx="2" fill="#828b94" stroke="#22262a" stroke-width="1.8"/>
        <rect x="10" y="44" width="96" height="8" rx="2" fill="#636b73" stroke="#22262a" stroke-width="1.8"/>
        <path d="M 76 52 H 134 L 180 68 V 88 L 128 65 H 76 Z" fill="#7b4626" stroke="#2c170b" stroke-width="2.5"/>
        <rect x="52" y="26" width="8" height="28" fill="#d4a759" stroke="#4f370f" stroke-width="1.5"/>
        <rect x="92" y="26" width="10" height="28" fill="#d4a759" stroke="#4f370f" stroke-width="1.5"/>
        <path d="M 106 32 L 116 20 L 122 30" fill="none" stroke="#cb9947" stroke-width="4"/>
      </svg>`;
    case 'leverRepeater':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="10" y="32" width="106" height="9" rx="2" fill="#464d54" stroke="#1b1e22" stroke-width="2"/>
        <rect x="16" y="41" width="86" height="6" rx="2" fill="#636a70" stroke="#1b1e22" stroke-width="1.6"/>
        <rect x="98" y="31" width="38" height="22" rx="3" fill="#d0a452" stroke="#4d360d" stroke-width="2.2"/>
        <path d="M 136 42 L 182 58 V 82 L 134 56 Z" fill="#7c4223" stroke="#2c160a" stroke-width="2.5"/>
        <path d="M 110 53 Q 112 72 132 66 Q 138 60 128 53" fill="none" stroke="#c89a44" stroke-width="4"/>
        <rect x="54" y="30" width="8" height="19" fill="#d0a452"/>
      </svg>`;
    case 'smg':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="12" y="36" width="46" height="9" rx="2" fill="#3a4046" stroke="#15181c" stroke-width="2"/>
        <rect x="54" y="32" width="82" height="19" rx="3" fill="#4a525a" stroke="#171b20" stroke-width="2.5"/>
        <path d="M 64 38 H 100" stroke="#1f2328" stroke-width="3" stroke-dasharray="5 4"/>
        <rect x="78" y="51" width="14" height="40" rx="2" transform="rotate(6 85 51)" fill="#353b42" stroke="#14171a" stroke-width="2"/>
        <polygon points="106,51 124,51 118,86 100,86" fill="#6d4325" stroke="#26160b" stroke-width="2"/>
        <path d="M 136 37 L 182 47 V 68 L 136 53 Z" fill="#7d4a26" stroke="#2c180a" stroke-width="2.5"/>
      </svg>`;
    case 'assaultRifle':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="8" y="38" width="46" height="7" rx="1.5" fill="#2e343a" stroke="#121518" stroke-width="2"/>
        <polygon points="44,38 56,24 62,24 60,38" fill="#2f353b" stroke="#121518" stroke-width="1.6"/>
        <rect x="50" y="33" width="38" height="17" rx="2" fill="#7b4827" stroke="#2c180b" stroke-width="2"/>
        <rect x="86" y="32" width="54" height="20" rx="2" fill="#3a4046" stroke="#15181b" stroke-width="2.4"/>
        <path d="M 88 52 Q 86 78 74 96 L 88 99 Q 102 78 103 52 Z" fill="#5b3b24" stroke="#1f140b" stroke-width="2"/>
        <polygon points="114,52 128,52 123,88 109,88" fill="#6f4122" stroke="#24140a" stroke-width="2"/>
        <path d="M 140 36 L 184 44 V 69 L 140 52 Z" fill="#7b4827" stroke="#2c180b" stroke-width="2.4"/>
      </svg>`;
    case 'modernCarbine':
    case 'gun':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="8" y="38" width="32" height="6" rx="1.5" fill="#22272e" stroke="#0d1014" stroke-width="1.8"/>
        <rect x="38" y="33" width="48" height="16" rx="2" fill="#2b3138" stroke="#101317" stroke-width="2"/>
        <path d="M 44 37 H 82 M 44 45 H 82" stroke="#48515c" stroke-width="1.5" stroke-dasharray="5 4"/>
        <rect x="58" y="49" width="9" height="18" rx="2" fill="#1d2126" stroke="#0b0d10" stroke-width="1.6"/>
        <rect x="84" y="32" width="54" height="20" rx="2" fill="#272d34" stroke="#101317" stroke-width="2.4"/>
        <rect x="94" y="21" width="24" height="11" rx="2" fill="#1f252b" stroke="#0d1014" stroke-width="2"/>
        <circle cx="106" cy="26.5" r="2.2" fill="#ff4d3d"/>
        <path d="M 90 52 Q 90 76 80 93 L 94 96 Q 105 76 105 52 Z" fill="#1e2328" stroke="#0b0d10" stroke-width="2"/>
        <polygon points="116,52 130,52 126,88 112,88" fill="#1d2126" stroke="#0b0d10" stroke-width="2"/>
        <rect x="138" y="37" width="16" height="8" fill="#22272e"/>
        <path d="M 152 33 H 184 V 66 L 170 66 L 154 50 Z" fill="#2b3138" stroke="#101317" stroke-width="2.2"/>
      </svg>`;

    // --- Slot 3: Bow ---
    case 'recurveBow':
    case 'bow':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 92 14 Q 68 24 62 44 Q 34 80 62 116 Q 68 136 92 146" fill="none" stroke="#8a5a2b" stroke-width="9" stroke-linecap="round"/>
        <line x1="90" y1="16" x2="90" y2="144" stroke="#e8dcc4" stroke-width="2"/>
        <line x1="34" y1="80" x2="112" y2="80" stroke="#d4b483" stroke-width="3.5"/>
        <polygon points="24,80 38,73 38,87" fill="#c7d0d9"/>
      </svg>`;
    case 'longbow':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 86 6 Q 38 80 86 154" fill="none" stroke="#744720" stroke-width="8" stroke-linecap="round"/>
        <rect x="52" y="72" width="12" height="16" rx="2" fill="#3a2310"/>
        <line x1="85" y1="8" x2="85" y2="152" stroke="#ece0c8" stroke-width="2"/>
        <line x1="28" y1="80" x2="114" y2="80" stroke="#cda972" stroke-width="3.5"/>
        <polygon points="18,80 34,74 34,86" fill="#cfd6de"/>
      </svg>`;
    case 'compositeBow':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 96 14 Q 72 22 60 44 Q 30 80 60 116 Q 72 138 96 146" fill="none" stroke="#6c391c" stroke-width="10" stroke-linecap="round"/>
        <path d="M 82 26 Q 48 80 82 134" fill="none" stroke="#d4a759" stroke-width="2.5"/>
        <line x1="94" y1="16" x2="94" y2="144" stroke="#f0e4cd" stroke-width="2"/>
        <line x1="34" y1="80" x2="112" y2="80" stroke="#d4b483" stroke-width="3.5"/>
        <polygon points="24,80 38,73 38,87" fill="#dce3eb"/>
      </svg>`;
    case 'huntingBow':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 88 12 Q 30 80 88 148" fill="none" stroke="#85562b" stroke-width="9" stroke-linecap="round"/>
        <rect x="44" y="68" width="12" height="24" rx="3" fill="#4f3318" stroke="#221508" stroke-width="1.5"/>
        <line x1="87" y1="14" x2="87" y2="146" stroke="#e4dac8" stroke-width="2"/>
        <line x1="32" y1="80" x2="114" y2="80" stroke="#c89f68" stroke-width="3.5"/>
        <polygon points="22,80 36,73 36,87" fill="#b9c3cc"/>
      </svg>`;
    case 'steelRecurveBow':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 92 14 Q 68 26 60 48 Q 36 80 60 112 Q 68 134 92 146" fill="none" stroke="#4f5862" stroke-width="8" stroke-linecap="round"/>
        <rect x="42" y="65" width="14" height="30" rx="3" fill="#2c333a" stroke="#121518" stroke-width="1.8"/>
        <line x1="90" y1="16" x2="90" y2="144" stroke="#d8dde2" stroke-width="2"/>
        <line x1="30" y1="80" x2="114" y2="80" stroke="#b5bec7" stroke-width="3.2"/>
        <polygon points="20,80 34,73 34,87" fill="#dfe5ec"/>
      </svg>`;
    case 'compoundBowClassic':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 88 22 L 56 54 L 54 106 L 88 138" fill="none" stroke="#4a553d" stroke-width="8" stroke-linejoin="round"/>
        <circle cx="92" cy="20" r="10" fill="#2b3127" stroke="#131611" stroke-width="2.5"/>
        <circle cx="92" cy="140" r="10" fill="#2b3127" stroke="#131611" stroke-width="2.5"/>
        <line x1="96" y1="20" x2="96" y2="140" stroke="#d8dce0" stroke-width="1.8"/>
        <line x1="88" y1="26" x2="94" y2="134" stroke="#9aa3ad" stroke-width="1.4"/>
        <line x1="26" y1="80" x2="114" y2="80" stroke="#c8ced4" stroke-width="3"/>
        <polygon points="16,80 30,74 30,86" fill="#dce3ea"/>
      </svg>`;
    case 'compoundBowModern':
      return `<svg viewBox="0 0 140 160" aria-hidden="true">
        <path d="M 88 20 L 58 48 L 52 80 L 58 112 L 88 140" fill="none" stroke="#222830" stroke-width="9" stroke-linejoin="round"/>
        <path d="M 52 80 H 26" stroke="#2c343d" stroke-width="4" stroke-linecap="round"/>
        <circle cx="92" cy="18" r="11" fill="#1b2026" stroke="#d97724" stroke-width="2.2"/>
        <circle cx="92" cy="142" r="11" fill="#1b2026" stroke="#d97724" stroke-width="2.2"/>
        <circle cx="52" cy="70" r="4" fill="#1a1e24" stroke="#53ff78" stroke-width="1.6"/>
        <line x1="98" y1="18" x2="98" y2="142" stroke="#dbe2e8" stroke-width="1.8"/>
        <line x1="86" y1="24" x2="95" y2="136" stroke="#7d8894" stroke-width="1.5"/>
        <line x1="22" y1="80" x2="116" y2="80" stroke="#2d353e" stroke-width="3.2"/>
        <polygon points="12,80 28,73 28,87" fill="#e6edf3"/>
        <polygon points="104,80 116,74 114,80 116,86" fill="#ff5b36"/>
      </svg>`;

    // --- Slot 4: Heavy Hitscan / Splash ---
    case 'handCannon':
      return `<svg viewBox="0 0 185 110" aria-hidden="true">
        <rect x="82" y="42" width="96" height="12" rx="4" fill="#704224" stroke="#2b170b" stroke-width="2.5"/>
        <polygon points="16,28 88,34 88,58 16,64" fill="#9c7544" stroke="#362511" stroke-width="2.8"/>
        <rect x="28" y="31" width="7" height="30" fill="#5e4422"/>
        <rect x="64" y="33" width="7" height="26" fill="#5e4422"/>
        <circle cx="78" cy="24" r="5" fill="#ff7a29"/>
        <path d="M 78 29 Q 80 35 76 38" stroke="#c9b48a" stroke-width="3" fill="none"/>
      </svg>`;
    case 'musket':
      return `<svg viewBox="0 0 180 110" aria-hidden="true">
        <rect x="14" y="38" width="120" height="12" rx="2" fill="#6b727d" stroke="#22262c" stroke-width="2.5"/>
        <polygon points="90,48 164,62 158,82 86,58" fill="#6e4524" stroke="#2b190b" stroke-width="3"/>
        <rect x="108" y="32" width="10" height="12" rx="1" fill="#d4a759"/>
      </svg>`;
    case 'coachGun':
      return `<svg viewBox="0 0 185 110" aria-hidden="true">
        <rect x="14" y="33" width="104" height="10" rx="2" fill="#515962" stroke="#1c2024" stroke-width="2.2"/>
        <rect x="14" y="42" width="104" height="8" rx="2" fill="#40474f" stroke="#1c2024" stroke-width="2"/>
        <rect x="96" y="32" width="28" height="22" rx="3" fill="#c79e4e" stroke="#47340e" stroke-width="2"/>
        <path d="M 122 44 L 176 62 V 86 L 122 58 Z" fill="#704022" stroke="#261409" stroke-width="2.6"/>
        <path d="M 116 32 L 124 22 L 128 31" fill="none" stroke="#505860" stroke-width="4"/>
      </svg>`;
    case 'trenchShotgun':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="10" y="32" width="98" height="11" rx="2" fill="#49515a" stroke="#181c20" stroke-width="2.2"/>
        <path d="M 28 37 H 88" stroke="#1d2126" stroke-width="3.5" stroke-dasharray="4 4"/>
        <rect x="38" y="44" width="46" height="12" rx="3" fill="#7b4a27" stroke="#29170b" stroke-width="2"/>
        <rect x="94" y="33" width="42" height="18" rx="2" fill="#3a4149" stroke="#15181c" stroke-width="2.2"/>
        <path d="M 134 40 L 184 54 V 78 L 134 55 Z" fill="#724322" stroke="#26150a" stroke-width="2.5"/>
      </svg>`;
    case 'grenadeLauncherM79':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="14" y="29" width="84" height="26" rx="3" fill="#41484f" stroke="#16191c" stroke-width="2.6"/>
        <rect x="12" y="27" width="8" height="30" rx="2" fill="#2c3136" stroke="#121417" stroke-width="2"/>
        <rect x="66" y="18" width="12" height="11" rx="1" fill="#2f353b" stroke="#131619" stroke-width="1.8"/>
        <rect x="96" y="34" width="32" height="18" rx="2" fill="#525a62" stroke="#1a1d21" stroke-width="2"/>
        <path d="M 126 38 L 184 50 V 78 L 126 55 Z" fill="#7d4a26" stroke="#2b1709" stroke-width="2.6"/>
        <path d="M 98 52 L 94 64 L 114 64 L 114 52" fill="none" stroke="#22262a" stroke-width="3"/>
      </svg>`;
    case 'grenadeLauncherModern':
      return `<svg viewBox="0 0 190 110" aria-hidden="true">
        <rect x="12" y="30" width="76" height="24" rx="3" fill="#282f37" stroke="#0e1115" stroke-width="2.6"/>
        <circle cx="80" cy="42" r="19" fill="#353d47" stroke="#0e1115" stroke-width="2.5"/>
        <circle cx="74" cy="36" r="4" fill="#d97724"/>
        <circle cx="86" cy="36" r="4" fill="#d97724"/>
        <circle cx="74" cy="48" r="4" fill="#d97724"/>
        <circle cx="86" cy="48" r="4" fill="#d97724"/>
        <rect x="44" y="21" width="24" height="9" rx="2" fill="#1f252c" stroke="#0b0d10" stroke-width="1.8"/>
        <rect x="98" y="35" width="36" height="16" rx="2" fill="#252b32" stroke="#0e1115" stroke-width="2"/>
        <polygon points="104,51 118,51 113,85 99,85" fill="#1c2126" stroke="#0b0d10" stroke-width="2"/>
        <path d="M 134 36 H 184 V 68 L 166 68 L 134 52 Z" fill="#2b3138" stroke="#0e1115" stroke-width="2.4"/>
      </svg>`;

    // --- Slot 9: Fast Sidearm ---
    case 'flintlockPistol':
      return `<svg viewBox="0 0 160 110" aria-hidden="true">
        <path d="M24 41 H112 Q137 47 129 90 L108 95 Q108 59 84 58 H24Z" fill="#834627" stroke="#321e16" stroke-width="3"/>
        <path d="M67 54 Q77 85 99 55 M92 42 L103 23 L90 20" fill="none" stroke="#cb9947" stroke-width="5"/>
        <rect x="13" y="32" width="82" height="12" rx="3" fill="#9ea5aa" stroke="#333"/>
        <path d="M24 32 V49 M108 93 L132 87" stroke="#e2b75d" stroke-width="7"/>
      </svg>`;
    case 'revolver':
      return `<svg viewBox="0 0 160 110" aria-hidden="true">
        <rect x="16" y="30" width="66" height="12" rx="2" fill="#5e666f" stroke="#1e2226" stroke-width="2.4"/>
        <rect x="24" y="42" width="46" height="6" rx="2" fill="#464d54" stroke="#1c2024" stroke-width="1.6"/>
        <rect x="78" y="29" width="26" height="28" rx="4" fill="#858e97" stroke="#22262a" stroke-width="2.5"/>
        <line x1="84" y1="31" x2="84" y2="55" stroke="#393f45" stroke-width="2"/>
        <line x1="98" y1="31" x2="98" y2="55" stroke="#393f45" stroke-width="2"/>
        <path d="M 104 34 L 116 20 L 122 28 L 110 42 Z" fill="#4a5158" stroke="#1a1d20" stroke-width="1.8"/>
        <path d="M 104 42 Q 130 48 134 92 L 110 95 Q 112 64 96 58 Z" fill="#7c4422" stroke="#2c160a" stroke-width="2.6"/>
      </svg>`;
    case 'servicePistol':
      return `<svg viewBox="0 0 160 110" aria-hidden="true">
        <rect x="28" y="28" width="96" height="20" rx="3" fill="#565e66" stroke="#1d2126" stroke-width="2.5"/>
        <rect x="96" y="31" width="22" height="14" fill="#40464d"/>
        <path d="M 96 48 H 120 L 128 94 H 100 Z" fill="#6a4024" stroke="#25150b" stroke-width="2.6"/>
        <path d="M 70 48 Q 72 67 98 65" fill="none" stroke="#363c42" stroke-width="4"/>
        <rect x="34" y="23" width="6" height="5" fill="#2c3136"/>
      </svg>`;
    case 'semiAutoPistol':
      return `<svg viewBox="0 0 160 110" aria-hidden="true">
        <rect x="24" y="28" width="102" height="21" rx="2" fill="#3a4148" stroke="#14171a" stroke-width="2.5"/>
        <rect x="24" y="47" width="96" height="8" rx="1" fill="#5c646c" stroke="#1c2024" stroke-width="1.8"/>
        <path d="M 94 53 H 122 L 130 96 H 100 Z" fill="#2b3036" stroke="#101215" stroke-width="2.6"/>
        <path d="M 66 54 Q 68 71 96 69" fill="none" stroke="#2b3036" stroke-width="4"/>
        <rect x="30" y="23" width="6" height="5" fill="#1d2126"/>
      </svg>`;
    case 'tacticalPistol':
      return `<svg viewBox="0 0 160 110" aria-hidden="true">
        <rect x="12" y="32" width="22" height="12" rx="2" fill="#1e2329" stroke="#0b0d10" stroke-width="2"/>
        <rect x="32" y="29" width="92" height="18" rx="2" fill="#2a3138" stroke="#0e1114" stroke-width="2.5"/>
        <rect x="86" y="18" width="20" height="11" rx="2" fill="#1c2126" stroke="#0b0d10" stroke-width="1.8"/>
        <circle cx="96" cy="23.5" r="2" fill="#53ff78"/>
        <rect x="34" y="47" width="44" height="8" rx="1" fill="#1f242a" stroke="#0b0d10" stroke-width="1.8"/>
        <path d="M 92 50 H 120 L 128 96 H 98 Z" fill="#22272c" stroke="#0c0e11" stroke-width="2.6"/>
        <path d="M 66 55 Q 68 72 95 70" fill="none" stroke="#1f242a" stroke-width="4"/>
        <path d="M 102 64 H 120 M 103 74 H 121 M 104 84 H 122" stroke="#39414a" stroke-width="2"/>
      </svg>`;

    // --- Slot 0: Long-Range Precision Rifle ---
    case 'longRifle':
      return `<svg viewBox="0 0 190 105" aria-hidden="true">
        <path d="M6 35 H130 V43 H6Z M20 35 V29 H24 V35 M104 35 V25 H111 V35" fill="#535f66" stroke="#1b2126" stroke-width="2"/>
        <path d="M32 43 H137 L177 59 V81 L125 55 H72Z" fill="#83482c" stroke="#311e14" stroke-width="3"/>
        <path d="M49 35 V49 M94 35 V54 M171 58 V80 M105 55 Q113 72 125 55" fill="none" stroke="#d6ac60" stroke-width="4"/>
      </svg>`;
    case 'sharpsRifle':
      return `<svg viewBox="0 0 190 105" aria-hidden="true">
        <rect x="6" y="34" width="128" height="8" rx="1.5" fill="#464f57" stroke="#171b20" stroke-width="2"/>
        <rect x="44" y="21" width="66" height="7" rx="2" fill="#cfa352" stroke="#4f370f" stroke-width="1.8"/>
        <line x1="56" y1="28" x2="56" y2="34" stroke="#cfa352" stroke-width="3"/>
        <line x1="98" y1="28" x2="98" y2="34" stroke="#cfa352" stroke-width="3"/>
        <path d="M 38 42 H 136 L 180 58 V 82 L 128 56 H 74 Z" fill="#7c4223" stroke="#2c160a" stroke-width="2.6"/>
        <rect x="100" y="33" width="22" height="19" rx="2" fill="#565e66" stroke="#1b1f23" stroke-width="2"/>
      </svg>`;
    case 'boltActionRifle':
      return `<svg viewBox="0 0 190 105" aria-hidden="true">
        <rect x="4" y="35" width="132" height="7" rx="1.5" fill="#424a52" stroke="#15191c" stroke-width="2"/>
        <rect x="74" y="18" width="54" height="11" rx="3" fill="#2c3238" stroke="#111417" stroke-width="2"/>
        <rect x="70" y="16" width="8" height="15" rx="2" fill="#23282e"/>
        <rect x="124" y="17" width="8" height="13" rx="2" fill="#23282e"/>
        <line x1="88" y1="29" x2="88" y2="35" stroke="#2c3238" stroke-width="3"/>
        <line x1="112" y1="29" x2="112" y2="35" stroke="#2c3238" stroke-width="3"/>
        <path d="M 38 42 H 140 L 184 56 V 79 L 132 56 H 72 Z" fill="#7c4724" stroke="#2c180a" stroke-width="2.6"/>
        <circle cx="116" cy="48" r="3.5" fill="#2c3238"/>
      </svg>`;
    case 'marksmanRifle':
      return `<svg viewBox="0 0 190 105" aria-hidden="true">
        <rect x="4" y="36" width="134" height="7" rx="1.5" fill="#32383e" stroke="#121518" stroke-width="2"/>
        <rect x="72" y="17" width="60" height="12" rx="3" fill="#262c32" stroke="#0f1215" stroke-width="2"/>
        <line x1="88" y1="29" x2="88" y2="36" stroke="#262c32" stroke-width="3"/>
        <line x1="114" y1="29" x2="114" y2="36" stroke="#262c32" stroke-width="3"/>
        <rect x="42" y="42" width="46" height="11" rx="2" fill="#6b4122" stroke="#24150b" stroke-width="2"/>
        <rect x="86" y="34" width="52" height="19" rx="2" fill="#384047" stroke="#14181b" stroke-width="2.2"/>
        <polygon points="104,53 118,53 114,76 100,76" fill="#252b31" stroke="#0e1114" stroke-width="2"/>
        <path d="M 138 41 H 184 V 74 L 166 74 L 160 54 H 138 Z" fill="#6e4324" stroke="#24150b" stroke-width="2.4"/>
      </svg>`;
    case 'sniperRifle':
      return `<svg viewBox="0 0 190 105" aria-hidden="true">
        <rect x="2" y="34" width="16" height="11" rx="2" fill="#1e2329" stroke="#0b0d10" stroke-width="1.8"/>
        <rect x="16" y="36" width="118" height="7" rx="1.5" fill="#252b32" stroke="#0c0f12" stroke-width="2"/>
        <rect x="44" y="43" width="6" height="22" transform="rotate(-18 47 43)" fill="#1d2228" stroke="#0b0d10" stroke-width="1.6"/>
        <rect x="66" y="14" width="72" height="14" rx="3" fill="#1e242a" stroke="#0b0d10" stroke-width="2.2"/>
        <rect x="62" y="12" width="10" height="18" rx="2" fill="#181c21" stroke="#090b0d" stroke-width="1.8"/>
        <rect x="134" y="13" width="8" height="16" rx="2" fill="#181c21" stroke="#090b0d" stroke-width="1.8"/>
        <line x1="86" y1="28" x2="86" y2="36" stroke="#2a3138" stroke-width="3.5"/>
        <line x1="118" y1="28" x2="118" y2="36" stroke="#2a3138" stroke-width="3.5"/>
        <rect x="38" y="42" width="106" height="12" rx="2" fill="#2f363e" stroke="#101317" stroke-width="2.2"/>
        <polygon points="94,54 114,54 110,78 90,78" fill="#1d2227" stroke="#0a0c0f" stroke-width="2"/>
        <rect x="144" y="38" width="42" height="15" rx="2" fill="#252b32" stroke="#0d1014" stroke-width="2.2"/>
        <rect x="150" y="33" width="24" height="5" rx="1" fill="#37404a"/>
        <rect x="178" y="38" width="8" height="32" rx="2" fill="#1c2126" stroke="#0b0d10" stroke-width="2"/>
      </svg>`;
  }
}
