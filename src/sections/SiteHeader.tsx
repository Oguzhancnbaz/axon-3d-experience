import { SITE_CONFIG } from '../content/projectConfig'
import type { PrologueMode } from '../components/SynapticPrologueOverlay'

interface SiteHeaderProps {
  prologueMode: PrologueMode
  mobileOpen: boolean
  onToggleMobile: () => void
  onJump: (href: string) => void
  onOpenCoa: () => void
  onReplayPrologue: () => void
}

/**
 * Sakin, neon ve yeşil nokta karmaşasından arındırılmış İsviçre mimari üst çubuğu.
 * Mobilde yalnızca marka adı ve "Menü" düğmesi kalır — dar ekranda sıkışma yaratmaz.
 */
export function SiteHeader({
  prologueMode,
  mobileOpen,
  onToggleMobile,
  onJump,
  onOpenCoa,
  onReplayPrologue,
}: SiteHeaderProps) {
  return (
    <header
      className={`site-header-bar fixed top-0 right-0 left-0 z-40 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        prologueMode === 'done'
          ? 'translate-y-0 opacity-100'
          : 'pointer-events-none -translate-y-4 opacity-0'
      }`}
    >
      <div className="mx-auto flex h-15 max-w-[1320px] items-center justify-between px-5 sm:px-10">
        <a
          href="#hero"
          onClick={(e) => {
            e.preventDefault()
            onJump('#hero')
          }}
          className="inline-flex items-baseline gap-2.5"
        >
          <span className="text-[14px] font-semibold tracking-[0.22em]">
            {SITE_CONFIG.brand.name}
          </span>
          <span className="c-muted hidden text-[12px] font-normal lg:inline">
            Laboratories
          </span>
        </a>

        <nav aria-label="Ana gezinme" className="hidden items-center gap-7 md:flex">
          {SITE_CONFIG.nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault()
                onJump(item.href)
              }}
              className="nav-link"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenCoa}
            className="hidden cursor-pointer rounded-full border b-line px-4 py-1.5 text-[13px] font-normal transition-colors hover:border-current md:inline-flex"
          >
            Analiz Sertifikası
          </button>

          <button
            type="button"
            aria-expanded={mobileOpen}
            onClick={onToggleMobile}
            className="cursor-pointer py-1.5 text-[13.5px] font-medium md:hidden"
          >
            {mobileOpen ? 'Kapat' : 'Menü'}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={onToggleMobile}
            className="fixed inset-x-0 top-15 bottom-0 bg-black/45 backdrop-blur-[2px] md:hidden"
          />
          <nav
            aria-label="Mobil gezinme"
            data-lenis-prevent
            className="b-line relative border-t bg-[rgb(var(--bg-rgb)/0.96)] px-5 pt-3 pb-6 backdrop-blur-xl md:hidden"
          >
            <div className="flex flex-col divide-y b-line">
              {SITE_CONFIG.nav.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault()
                    onJump(item.href)
                  }}
                  className="py-3.5 text-[15px] font-normal"
                >
                  {item.label}
                </a>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onToggleMobile()
                  onOpenCoa()
                }}
                className="btn-clinical w-full cursor-pointer py-3"
              >
                Bileşen ve analiz raporu
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleMobile()
                  onReplayPrologue()
                }}
                className="btn-ghost-world w-full cursor-pointer py-2.5 text-[13px]"
              >
                Açılış sahnesini yeniden izle
              </button>
            </div>
          </nav>
        </>
      )}
    </header>
  )
}
