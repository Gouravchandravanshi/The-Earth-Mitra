import logo from './assets/EarthMitra_logo_01.png'

export default function BrandLogo({ className = '' }) {
  return <img src={logo} alt="Earth Mitra Farmers" width="1500" height="1237" className={`h-auto shrink-0 rounded-lg bg-white p-1.5 object-contain ${className}`} />
}
