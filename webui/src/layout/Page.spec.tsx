import Page from './Page'

import { renderWithProviders } from 'utils/test'

describe('<Page />', () => {
  it('should render an empty page', () => {
    const { getByTestId } = renderWithProviders(<Page />, { route: '/test' })

    expect(getByTestId('app-shell')).toBeInTheDocument()
    expect(getByTestId('app-shell-sidebar')).toBeInTheDocument()
    expect(getByTestId('app-shell-header')).toBeInTheDocument()
    expect(getByTestId('app-shell-content')).toBeInTheDocument()
    expect(getByTestId('/test page')).toHaveStyle({ width: '100%', maxWidth: '100%', margin: 0 })
  })
})
