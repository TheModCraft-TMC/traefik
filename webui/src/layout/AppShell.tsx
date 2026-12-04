import { styled } from '@traefik-labs/faency'
import { ReactNode } from 'react'

import { LAPTOP_BP } from './navigation/constants'

const Shell = styled('div', {
  display: 'grid',
  gridTemplateColumns: 'var(--app-shell-sidebar-width) minmax(0, 1fr)',
  gap: 'var(--app-shell-gap)',
  minHeight: '100vh',
  p: 'var(--app-shell-gap)',
  boxSizing: 'border-box',
  background: 'var(--app-shell-background)',

  [`@media (max-width:${LAPTOP_BP}px)`]: {
    gridTemplateColumns: 'var(--app-shell-sidebar-width-compact) minmax(0, 1fr)',
  },
})

const SidebarRegion = styled('aside', {
  position: 'sticky',
  top: 'var(--app-shell-gap)',
  alignSelf: 'start',
  height: 'calc(100vh - (var(--app-shell-gap) * 2))',
  minWidth: 0,
  zIndex: 20,
})

const Workspace = styled('div', {
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr)',
  gap: 'var(--app-shell-gap)',
  minWidth: 0,
})

export const AppShellSurface = styled('div', {
  border: '1px solid var(--app-shell-border)',
  borderRadius: 'var(--app-shell-radius)',
  background: 'var(--app-shell-glass)',
  boxShadow: 'var(--app-shell-shadow)',
  backdropFilter: 'blur(28px) saturate(160%)',
  WebkitBackdropFilter: 'blur(28px) saturate(160%)',

  '&::before': {
    position: 'absolute',
    inset: 0,
    borderRadius: 'inherit',
    background: 'var(--app-shell-highlight)',
    pointerEvents: 'none',
    content: '""',
  },
})

const HeaderRegion = styled(AppShellSurface, {
  position: 'sticky',
  top: 'var(--app-shell-gap)',
  display: 'flex',
  alignItems: 'center',
  minHeight: 'var(--app-shell-header-height)',
  px: '$3',
  zIndex: 10,
})

const ContentRegion = styled('main', {
  minWidth: 0,
  pb: 'var(--app-shell-gap)',
})

interface AppShellProps {
  sidebar: ReactNode
  header?: ReactNode
  children?: ReactNode
}

const AppShell = ({ sidebar, header, children }: AppShellProps) => (
  <Shell data-testid="app-shell">
    <SidebarRegion data-testid="app-shell-sidebar">{sidebar}</SidebarRegion>
    <Workspace>
      {header ? <HeaderRegion data-testid="app-shell-header">{header}</HeaderRegion> : null}
      <ContentRegion data-testid="app-shell-content">{children}</ContentRegion>
    </Workspace>
  </Shell>
)

export default AppShell
