// Icônes au trait, dessinées pour JetPix.
type P = { size?: number }
const s = (size = 20) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true })
export const Check = ({ size }: P) => <svg {...s(size)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
export const Cross = ({ size }: P) => <svg {...s(size)}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const Search = ({ size }: P) => <svg {...s(size)}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
export const Camera = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 4v2M12 18v2M4 12h2M18 12h2" /></svg>
export const Shield = ({ size }: P) => <svg {...s(size)}><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6l8-3z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
export const Pin = ({ size }: P) => <svg {...s(size)}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0119 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
export const Clock = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
export const Box = ({ size }: P) => <svg {...s(size)}><path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5v-9z" /><path d="M3 7.5L12 12l9-4.5M12 12v9" /></svg>
export const Truck = ({ size }: P) => <svg {...s(size)}><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></svg>
export const Plane = ({ size }: P) => <svg {...s(size)}><path d="M21 15.5l-8-5V5a1.5 1.5 0 00-3 0v5.5l-8 5V17l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-4.5l8 2.5z" /></svg>
export const Link = ({ size }: P) => <svg {...s(size)}><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" /></svg>
export const Upload = ({ size }: P) => <svg {...s(size)}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
export const Spark = ({ size }: P) => <svg {...s(size)}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" /></svg>
export const Lock = ({ size }: P) => <svg {...s(size)}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
export const Arrow = ({ size }: P) => <svg {...s(size)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
