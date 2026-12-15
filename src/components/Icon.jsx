// Ícones ilustrados (public/ui). `kind`: 's' = barra lateral, 'm' = página principal.
const base = import.meta.env.BASE_URL || '/';
export default function Icon({ kind = 's', name, size = 32 }) {
  return <img className={`ic ic-${kind}`} src={`${base}ui/${kind}-${name}.webp`} width={size} height={size} alt="" aria-hidden="true" draggable="false" />;
}
