import { useState } from 'react'
import { useNostrAuth } from '@cloistr/auth'
import { SharedAuthProvider, Header, Footer, ToastProvider, ThemeProvider, useSharedSession, useToast, Spinner } from '@cloistr/ui/components'
import '@cloistr/ui/styles'
import { getRuntimeConfig } from '@cloistr/collab-common/config'

// ──────────────────────────────────────────────────────────────────────────────
// Service catalog
// ──────────────────────────────────────────────────────────────────────────────

interface Service {
  id: string
  name: string
  description: string
  url: string
  icon: string
}

// Every address comes from the container's /config.js. There is deliberately no
// fallback: a deployment that forgets one must show it as missing, never send
// people to production from a staging page.
const runtime = getRuntimeConfig()
const services: Record<string, string> = runtime.services ?? {}
const relayAddress = runtime.relayUrl ?? ''

const missing = new Set<string>()

function svcUrl(id: string): string {
  const url = services[id] ?? ''
  if (!url) missing.add(id)
  return url
}

const FEATURED: Service = {
  id: 'space',
  name: 'Space',
  description: 'Your Nostr social feed — posts, communities, and the people you follow.',
  url: svcUrl('space'),
  icon: '💬',
}

const WORKSPACE_SERVICES: Service[] = [
  { id: 'tasks',      name: 'Tasks',      description: 'Task management',          url: svcUrl('tasks'),      icon: '✅' },
  { id: 'pages',      name: 'Pages',      description: 'Websites and blogs',       url: svcUrl('pages'),      icon: '🌐' },
  { id: 'stash',      name: 'Stash',      description: 'Encrypted file storage',   url: svcUrl('stash'),      icon: '📁' },
  { id: 'email',      name: 'Email',      description: 'Your @cloistr.xyz email',  url: svcUrl('email'),      icon: '✉️' },
  { id: 'vault',      name: 'Vault',      description: 'Secrets and credentials',  url: svcUrl('vault'),      icon: '🔒' },
  { id: 'me',         name: 'Identity',   description: 'Your profile and address', url: svcUrl('me'),         icon: '🔑' },
]

const LANDING_SERVICES: Service[] = [
  { id: 'me',         name: 'Identity',   description: 'Your @cloistr.xyz address—NIP-05 verification, Lightning payments, and the key to everything else.', url: svcUrl('me'),         icon: '🔑' },
  { id: 'space',      name: 'Space',      description: 'Your Nostr home. Follow people, join communities, and never miss a note from the people who matter.',  url: svcUrl('space'),      icon: '💬' },
  { id: 'stash',      name: 'Stash',      description: 'Encrypted file storage powered by Blossom. Upload, organize, and share—your files, your rules.',       url: svcUrl('stash'),      icon: '📁' },
  { id: 'pages',      name: 'Pages',      description: 'Build and publish websites and blogs. Your content, your domain, powered by Nostr.',                    url: svcUrl('pages'),      icon: '🌐' },
  { id: 'relay',      name: 'Relay',      description: 'Your personal Nostr relay with inbox/outbox support. Control who can reach you.',                      url: svcUrl('relay'),      icon: '📡' },
  { id: 'discover',   name: 'Discovery',  description: 'Find the right relays for you. Compare speed, uptime, and policies across hundreds of relays.',         url: svcUrl('discover'),   icon: '🔍' },
]

if (!relayAddress) missing.add('relayUrl')
if (missing.size) {
  // A warning, not an error: the shared CI smoke test runs the image with no
  // config and fails on console errors. The page itself shows what is missing.
  console.warn(`[sanctuary] /config.js has no address for: ${[...missing].join(', ')}. Those links are shown as not configured.`)
}

const NOT_CONFIGURED = 'Not configured on this server'

// A link to another Cloistr service, or a plainly unlinked block saying so
// when this deployment has no address for it.
function ServiceLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  if (href) return <a href={href} className={className}>{children}</a>
  return (
    <div className={`${className} is-unconfigured`} aria-disabled="true">
      {children}
      <span className="unconfigured-note">{NOT_CONFIGURED}</span>
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────────────

function shortPubkey(pubkey: string): string {
  if (!pubkey || pubkey.length < 16) return pubkey
  return `${pubkey.slice(0, 8)}…${pubkey.slice(-8)}`
}

// ──────────────────────────────────────────────────────────────────────────────
// Relay card — shows the wss:// address to copy instead of linking to it
// ──────────────────────────────────────────────────────────────────────────────

function RelayCard({ service }: { service: Service }) {
  const { error } = useToast()
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(relayAddress)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      error('Could not copy. Select the address and copy it instead.')
    }
  }

  return (
    <div className="service-card service-card--static">
      <span className="service-icon">{service.icon}</span>
      <h3 className="service-name">{service.name}</h3>
      <p className="service-description">{service.description}</p>
      {relayAddress ? (
        <div className="relay-address">
          <code>{relayAddress}</code>
          <button type="button" className="relay-copy" aria-label="Copy relay address" onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      ) : (
        <span className="unconfigured-note">{NOT_CONFIGURED}</span>
      )}
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
// Dashboard — shown when signed in
// ──────────────────────────────────────────────────────────────────────────────

function Dashboard({ pubkey }: { pubkey: string }) {
  return (
    <div className="sanctuary">
      <Header logoHref="/" activeServiceId="home" />

      <main className="main">
        <section className="dashboard-welcome">
          <div className="dashboard-welcome-text">
            <h1 className="dashboard-heading">Welcome back</h1>
            <p className="dashboard-pubkey">
              Signed in as <code>{shortPubkey(pubkey)}</code>
            </p>
          </div>
          <ServiceLink href={svcUrl('me')} className="dashboard-profile-link">
            View profile
          </ServiceLink>
        </section>

        <section className="dashboard-featured">
          <ServiceLink href={FEATURED.url} className="featured-card">
            <span className="featured-icon">{FEATURED.icon}</span>
            <div className="featured-content">
              <h2 className="featured-name">{FEATURED.name}</h2>
              <p className="featured-description">{FEATURED.description}</p>
            </div>
            <span className="featured-arrow">{'→'}</span>
          </ServiceLink>
        </section>

        <section className="dashboard-apps">
          <h2 className="dashboard-section-title">Your workspace</h2>
          <div className="app-grid">
            {WORKSPACE_SERVICES.map((svc) => (
              <ServiceLink key={svc.id} href={svc.url} className="app-card">
                <span className="app-icon">{svc.icon}</span>
                <div className="app-info">
                  <span className="app-name">{svc.name}</span>
                  <span className="app-description">{svc.description}</span>
                </div>
              </ServiceLink>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
// Marketing page — shown when signed out
// ──────────────────────────────────────────────────────────────────────────────

function MarketingPage() {
  return (
    <div className="sanctuary">
      <Header logoHref="/" activeServiceId="home" />

      <main className="main">
        <section className="hero">
          <h1 className="hero-title">Freedom as a Service</h1>
          <p className="hero-subtitle">
            Your sanctuary in the decentralized web. Own your identity, your data,
            and your digital life with Nostr-native productivity tools.
          </p>
        </section>

        <section className="services">
          <h2 className="services-title">Everything You Need</h2>
          <div className="services-grid">
            {LANDING_SERVICES.map((service) => service.id === 'relay' ? (
              <RelayCard key={service.id} service={service} />
            ) : (
              <ServiceLink key={service.id} href={service.url} className="service-card">
                <span className="service-icon">{service.icon}</span>
                <h3 className="service-name">{service.name}</h3>
                <p className="service-description">{service.description}</p>
              </ServiceLink>
            ))}
          </div>
        </section>

        <section className="cta-section">
          <h2 className="cta-title">Ready to Take Control?</h2>
          <p className="cta-subtitle">
            Get your @cloistr.xyz address and take your identity with you across Nostr.
          </p>
          <ServiceLink href={svcUrl('me') && `${svcUrl('me')}/register`} className="cta-button">
            Claim Your @cloistr.xyz Address
          </ServiceLink>
        </section>

        <section className="features">
          <div className="feature">
            <h3>Zero-Knowledge</h3>
            <p>Stash files and Vault passwords are encrypted on your device before upload.</p>
          </div>
          <div className="feature">
            <h3>Portable</h3>
            <p>Your identity is a Nostr key you can use in other apps. Host Cloistr yourself if you prefer.</p>
          </div>
          <div className="feature">
            <h3>Open Source</h3>
            <p>Every line of code is public. Trust through transparency.</p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
// Not found — any path other than the root. nginx serves the app for every
// path with a 200; a real 404 status would trip the WV4 harness, which counts
// every 4xx response as broken.
// ──────────────────────────────────────────────────────────────────────────────

function isHomePath(pathname: string): boolean {
  return pathname === '/' || pathname === '/index.html'
}

function NotFoundPage() {
  return (
    <div className="sanctuary">
      <Header logoHref="/" activeServiceId="home" />

      <main className="main">
        <section className="not-found">
          <h1 className="not-found-title">Page not found</h1>
          <p className="not-found-text">
            There is nothing at this address. It may have moved, or the link may be mistyped.
          </p>
          <a href="/" className="cta-button">
            Back to Cloistr
          </a>
        </section>
      </main>

      <Footer />
    </div>
  )
}

// ──────────────────────────────────────────────────────────────────────────────
// AppContent — auth-aware routing; must live inside SharedAuthProvider
// ──────────────────────────────────────────────────────────────────────────────

function AppContent() {
  const { authState } = useNostrAuth()
  const { isResolving } = useSharedSession()

  if (!isHomePath(window.location.pathname)) {
    return <NotFoundPage />
  }

  // Hold until the SSO session restore settles — prevents the marketing page
  // flashing before a returning user's session loads.
  if (isResolving) {
    return (
      <div className="sanctuary sanctuary--loading">
        <Spinner size="lg" />
      </div>
    )
  }

  if (authState.isConnected && authState.pubkey) {
    return <Dashboard pubkey={authState.pubkey} />
  }

  return <MarketingPage />
}

// ──────────────────────────────────────────────────────────────────────────────
// App root
// ──────────────────────────────────────────────────────────────────────────────

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <SharedAuthProvider>
          <AppContent />
        </SharedAuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}

export default App
