import { Users, Package, ShieldCheck } from "lucide-react";
import type { SiteConfigData } from "@/lib/site-config/default-site-config";

interface SocialProofBannerProps {
  totalCustomers: number;
  totalProducts: number;
  config: SiteConfigData;
}

export function SocialProofBanner({ totalCustomers, totalProducts, config }: SocialProofBannerProps) {
  // Función para redondear a un número amigable (ej. 1243 -> 1200)
  const roundNumber = (num: number) => {
    if (num > 1000) return (Math.floor(num / 100) * 100).toLocaleString("es-VE");
    return num.toLocaleString("es-VE");
  };

  return (
    <div className="text-white py-2 md:py-2.5" style={{ backgroundColor: config.socialProofBgColor || "#2563EB" }}>
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-3 gap-2 text-center divide-x divide-white/20">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-0.5">
            <Users className="w-4 h-4 opacity-85 shrink-0" />
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5">
              <span className="text-base md:text-lg font-bold leading-tight">{roundNumber(totalCustomers)}+</span>
              <span className="text-[10px] md:text-xs font-medium text-white/85 uppercase tracking-wider">
                {config.socialProofCustomerLabel}
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-0.5">
            <Package className="w-4 h-4 opacity-85 shrink-0" />
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5">
              <span className="text-base md:text-lg font-bold leading-tight">{roundNumber(totalProducts)}+</span>
              <span className="text-[10px] md:text-xs font-medium text-white/85 uppercase tracking-wider">
                {config.socialProofProductLabel}
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-0.5">
            <ShieldCheck className="w-4 h-4 opacity-85 shrink-0" />
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5">
              <span className="text-base md:text-lg font-bold leading-tight">{config.socialProofThirdStatValue}</span>
              <span className="text-[10px] md:text-xs font-medium text-white/85 uppercase tracking-wider">
                {config.socialProofThirdStatLabel}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
