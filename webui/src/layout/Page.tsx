import { globalCss, styled } from '@traefik-labs/faency'
import { ReactNode, useMemo, useState } from 'react'
import { useLocation } from 'react-router'

import AppShell from './AppShell'
import Container from './Container'
import PageTitle from './PageTitle'

import { ToastPool } from 'components/ToastPool'
import { ToastProvider } from 'contexts/toasts'
import { SideBarPanel, SideNav, TopNav } from 'layout/navigation'

export const LIGHT_PRIMARY_COLOR = '#217F97'
export const DARK_PRIMARY_COLOR = '#2AA2C1'

export const globalStyles = globalCss({
  '.light': {
    '--colors-primary': LIGHT_PRIMARY_COLOR,
    '--app-shell-background':
      'radial-gradient(circle at 8% 5%, rgba(33, 127, 151, 0.12), transparent 28rem), var(--colors-contentBg)',
    '--app-shell-glass': 'rgba(255, 255, 255, 0.72)',
    '--app-shell-border': 'rgba(255, 255, 255, 0.78)',
    '--app-shell-highlight': 'linear-gradient(135deg, rgba(255, 255, 255, 0.45), transparent 38%)',
    '--app-shell-shadow': '0 18px 50px rgba(31, 53, 72, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.72)',
    '--app-shell-scrollbar': 'rgba(71, 85, 105, 0.28)',
  },

  '.dark': {
    '--colors-primary': DARK_PRIMARY_COLOR,
    '--app-shell-background':
      'radial-gradient(circle at 8% 5%, rgba(42, 162, 193, 0.13), transparent 30rem), var(--colors-contentBg)',
    '--app-shell-glass': 'rgba(16, 23, 34, 0.72)',
    '--app-shell-border': 'rgba(255, 255, 255, 0.09)',
    '--app-shell-highlight': 'linear-gradient(135deg, rgba(255, 255, 255, 0.08), transparent 38%)',
    '--app-shell-shadow': '0 20px 55px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
    '--app-shell-scrollbar': 'rgba(255, 255, 255, 0.18)',
  },

  ':root': {
    '--app-shell-sidebar-width': '264px',
    '--app-shell-sidebar-width-compact': '64px',
    '--app-shell-header-height': '56px',
    '--app-shell-gap': '12px',
    '--app-shell-radius': '18px',
  },

  'html, body, #root': {
    minHeight: '100%',
  },

  body: {
    background: 'var(--app-shell-background)',
    m: 0,
  },
})

const PageContainer = styled(Container, {
  width: '100%',
  maxWidth: '100%',
  px: '$3',
  pb: '$5',
  m: 0,
  boxSizing: 'border-box',
})

export interface Props {
  title?: string
  children?: ReactNode
}

const Page = ({ children }: Props) => {
  const { pathname } = useLocation()
  const [isSideBarPanelOpen, setIsSideBarPanelOpen] = useState(false)
  const location = useLocation()

  const isDemoPage = useMemo(() => pathname.includes('hub-dashboard'), [pathname])

  const renderedContent = useMemo(() => {
    if (isDemoPage) {
      return children
    }

    return (
      <PageContainer data-testid={`${location.pathname} page`} direction="column">
        {children}
      </PageContainer>
    )
  }, [children, isDemoPage, location.pathname])

  return (
    <ToastProvider>
      {globalStyles()}
      <PageTitle />
      <SideBarPanel isOpen={isSideBarPanelOpen} onOpenChange={setIsSideBarPanelOpen} />
      <AppShell
        sidebar={
          <SideNav
            isExpanded={isSideBarPanelOpen}
            onSidePanelToggle={() => setIsSideBarPanelOpen(true)}
            isResponsive
          />
        }
        header={isDemoPage ? undefined : <TopNav />}
      >
        {renderedContent}
      </AppShell>
      <ToastPool />
    </ToastProvider>
  )
}

export default Page
