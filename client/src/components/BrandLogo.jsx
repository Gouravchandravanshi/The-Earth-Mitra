import earthMitraLogo from '../assets/logo/EarthMitra_logo_01.png';

export default function BrandLogo({ className = '' }) {
    return <img src={earthMitraLogo} alt="Earth Mitra Farmers" width="1500" height="1237" className={`block h-auto object-contain ${className}`} />;
}
