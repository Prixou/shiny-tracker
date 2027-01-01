// Visuels Pokémon : sprites, types, Poké Balls, régions.
import { TYPE_BY_ID, ballSprite, BALL_BY_ID, typeIcon } from '../data/constants.js';
import { spriteUrl } from '../data/pokedex.js';
import { prefersDarkText } from '../lib/contrast.js';
import { imageSources, isIllustration, useRemoteImage } from './useRemoteImage.js';

/**
 * Image d'un Pokémon. Absente ou hors ligne : un autre visuel du même Pokémon, et une Ball grise en tout dernier.
 * `pixel` : agrandir sans lissage (petits sprites) ; une image de secours suit sa propre nature.
 * `className` : texte, ou fonction de cette nature (petit sprite ou illustration) pour ce qui en dépend.
 */
export function Sprite({ pokemon, src, className = 'w-16 h-16', alt, pixel = true, ...rest }) {
  const wanted = src || spriteUrl(pokemon);
  const { failed, img } = useRemoteImage(imageSources(wanted));
  const pixelated = !isIllustration(img.src) && (pixel || img.src !== wanted);
  const style = typeof className === 'function' ? className(pixelated) : className;
  if (failed) {
    return (
      <div role="img" className={`${style} flex items-center justify-center text-slate-400`} aria-label={(alt ?? pokemon?.name) || undefined} aria-hidden={alt === '' || undefined}>
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><circle cx="12" cy="12" r="3" fill="currentColor" /></svg>
      </div>
    );
  }
  return (
    <img
      {...img}
      alt={alt ?? pokemon?.name ?? ''}
      className={`${style} object-contain ${pixelated ? 'pixelated' : ''}`}
      loading="lazy"
      decoding="async"
      {...rest}
    />
  );
}

/** Pastille de région : numéro de génération sur la couleur de la région (mono : blanche, pour les boutons colorés). */
export function RegionIcon({ region, className = 'w-5 h-5', mono = false }) {
  const bg = mono ? '#fff' : region?.color;
  const fg = mono ? region?.color : '#fff';
  const label = String(region?.gen ?? '?');
  const size = label.length > 1 ? 10 : 12.5;
  // SVG : chiffre centré optiquement (ligne de base décalée de la moitié de la hauteur des chiffres).
  return (
    <svg viewBox="0 0 20 20" className={`${className} shrink-0`} aria-hidden="true">
      <circle cx="10" cy="10" r="10" fill={bg} />
      <circle cx="10" cy="10" r="8.6" fill="none" stroke={fg} strokeOpacity=".28" strokeWidth=".9" />
      <text x="10" y={10 + size * 0.355} textAnchor="middle" fontSize={size} fontWeight="900" fill={fg}
        style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>{label}</text>
    </svg>
  );
}

// Hors ligne (image pas encore gardée), un vide de même taille plutôt que le texte alternatif, qui déborderait.
export function BallIcon({ id, className = 'w-6 h-6' }) {
  const { failed, img } = useRemoteImage(ballSprite(id));
  const name = BALL_BY_ID[id]?.name;
  if (failed) return <span className={`${className} inline-block`} aria-hidden="true" />;
  return <img {...img} alt={name || 'Poké Ball'} title={name} loading="lazy" className={`${className} object-contain pixelated`} />;
}

export function TypeIcon({ type, className = 'w-3.5 h-3.5' }) {
  const { failed, img } = useRemoteImage(typeIcon(type));
  if (failed) return <span className={`${className} rounded-full bg-white/70 inline-block`} />;
  return <img {...img} alt="" className={`${className} object-contain`} loading="lazy" />;
}

/** Nom du type sur sa couleur : texte et icône foncés sur les couleurs claires (Électrik, Glace…), blancs sur les autres. */
export function TypeBadge({ type, small = false }) {
  const t = TYPE_BY_ID[type];
  if (!t) return null;
  const dark = prefersDarkText(t.color);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-bold ${dark ? 'text-slate-950' : 'text-white'} ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}
      style={{ backgroundColor: t.color }}
    >
      <TypeIcon type={type} className={`${small ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${dark ? 'brightness-0' : ''}`} />
      {t.name}
    </span>
  );
}
