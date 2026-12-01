import { CheckCircle2, Copy, ExternalLink, KeyRound, ShieldCheck } from 'lucide-react'
import PageHeader from '../components/PageHeader'

const steps = [
  {
    title: 'Create a Clerk application',
    detail: 'Create an application in the Clerk dashboard and enable the sign-in methods your users need.',
  },
  {
    title: 'Add the React SDK',
    detail: 'Install the SDK in this project, then add your publishable key to a local environment file.',
  },
  {
    title: 'Wrap the application',
    detail: 'Add ClerkProvider in main.jsx and replace the temporary demo authentication flow with Clerk components.',
  },
  {
    title: 'Connect the user model',
    detail: 'Save Clerk user IDs in your database so app data, roles, and scan history are linked to the authenticated user.',
  },
]

function CodeBlock({ children }) {
  return (
    <pre className="overflow-x-auto rounded-2xl bg-ink p-4 text-sm leading-6 text-cream">
      <code>{children}</code>
    </pre>
  )
}

export default function ClerkIntegration() {
  const configured = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY)

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10 sm:px-8">
      <PageHeader
        kicker="Authentication"
        title="Clerk integration"
        subtitle="A secure sign-in setup checklist for PackPramaan. The existing demo login stays in place until Clerk is configured."
      />

      <section className="mt-8 rounded-3xl border border-line bg-cream p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className={`rounded-full p-2 ${configured ? 'bg-forest/10 text-forest' : 'bg-gold/15 text-gold'}`}>
              <ShieldCheck size={22} />
            </span>
            <div>
              <h2 className="font-display text-2xl">Configuration status</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {configured
                  ? 'A Clerk publishable key was detected. You can now add the ClerkProvider.'
                  : 'No Clerk publishable key is configured yet.'}
              </p>
            </div>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${configured ? 'bg-forest text-cream' : 'bg-gold/20 text-ink'}`}>
            {configured ? 'Ready to connect' : 'Setup required'}
          </span>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="rounded-3xl border border-line bg-cream p-6">
          <h2 className="font-display text-2xl">Setup steps</h2>
          <ol className="mt-5 space-y-5">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-cream">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-ink-soft">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <a
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-medium hover:bg-paper"
            href="https://clerk.com/docs/quickstarts/react"
            target="_blank"
            rel="noreferrer"
          >
            Open Clerk React guide <ExternalLink size={15} />
          </a>
        </section>

        <section className="space-y-5">
          <div className="rounded-3xl border border-line bg-cream p-6">
            <div className="flex items-center gap-2 text-forest"><KeyRound size={19} /><h2 className="font-display text-xl">Environment</h2></div>
            <p className="mt-3 text-sm text-ink-soft">Create a <code className="rounded bg-paper px-1">.env.local</code> file. It is already ignored by Git.</p>
            <CodeBlock>{'VITE_CLERK_PUBLISHABLE_KEY=pk_test_...'}</CodeBlock>
          </div>
          <div className="rounded-3xl border border-line bg-cream p-6">
            <div className="flex items-center gap-2 text-forest"><Copy size={19} /><h2 className="font-display text-xl">Install</h2></div>
            <CodeBlock>{'npm install @clerk/clerk-react'}</CodeBlock>
            <p className="text-sm leading-6 text-ink-soft">After installation, import <code className="rounded bg-paper px-1">ClerkProvider</code>, <code className="rounded bg-paper px-1">SignIn</code>, and <code className="rounded bg-paper px-1">UserButton</code> where needed.</p>
          </div>
        </section>
      </div>

      <p className="mt-8 flex items-center gap-2 text-sm text-ink-soft"><CheckCircle2 size={16} className="text-forest" />Database and model folders have been added for the server-side connection.</p>
    </main>
  )
}
