import { Link } from "@/i18n/navigation";
import { UserPlus, LogIn } from "lucide-react";
import type { SiteConfigData } from "@/lib/site-config/default-site-config";

interface CustomerCTABannerProps {
  config: SiteConfigData;
}

export function CustomerCTABanner({ config }: CustomerCTABannerProps) {
  return (
    <section className="py-4 md:py-5 bg-neutral-50 dark:bg-neutral-900/50 border-y border-neutral-200 dark:border-neutral-800 my-0">
      <div className="container mx-auto px-4 max-w-4xl flex flex-col md:flex-row items-center justify-between gap-3 text-center md:text-left">
        <div>
          <h2 className="text-lg md:text-xl font-bold tracking-tight mb-0.5">
            {config.ctaBannerTitle}
          </h2>
          <p className="text-xs md:text-sm text-neutral-600 dark:text-neutral-400 whitespace-pre-wrap">
            {config.ctaBannerDescription}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 shrink-0 w-full md:w-auto">
          <Link
            href="/registro"
            className="w-full sm:w-auto px-4 py-1.5 text-xs md:text-sm bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {config.ctaBannerPrimaryLabel}
          </Link>
          <Link
            href="/login"
            className="w-full sm:w-auto px-4 py-1.5 text-xs md:text-sm bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 font-medium rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 transition-colors flex items-center justify-center gap-1.5 shadow-sm"
          >
            <LogIn className="w-3.5 h-3.5" />
            {config.ctaBannerSecondaryLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}
