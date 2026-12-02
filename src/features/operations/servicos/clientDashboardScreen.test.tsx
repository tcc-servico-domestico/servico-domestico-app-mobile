import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import Home from '@/src/app/(tabs)/home';

const load = vi.hoisted(() => vi.fn());
vi.mock('@/src/features/operations/servicos/clientDashboard', () => ({ loadClientDashboard: load }));
vi.mock('@/src/shared/runtime', () => ({ imoveisApi: {}, servicosApi: {} }));
vi.mock('@/src/context/AuthContext', () => ({ useAuth: () => ({ session: { userId: 'cliente', roles: ['Cliente'] }, logout: vi.fn() }) }));
vi.mock('@/src/context/ExperienceContext', () => ({ useExperience: () => ({ role: 'Cliente' }) }));
vi.mock('@/src/context/TypographyContext', () => ({ usePrototypeFonts: () => false }));
vi.mock('expo-router', async () => ({ Redirect: () => null, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]) }));
vi.mock('@expo/vector-icons/MaterialCommunityIcons', () => ({ default: () => null }));
vi.mock('react-native', async () => {
  const R = await import('react');
  const element = (name: string) => ({ children, ...props }: { children?: React.ReactNode }) => R.createElement(name, props, children);
  return { ActivityIndicator: element('activity'), Pressable: element('pressable'), ScrollView: element('scroll'), Text: element('text'), View: element('view'), StyleSheet: { create: (styles: unknown) => styles }, useWindowDimensions: () => ({ width: 390, fontScale: 1 }) };
});

it('distingue falha de agenda vazia e atualiza ao tentar novamente', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  load.mockRejectedValueOnce(new Error('falha')).mockResolvedValueOnce({ pending: [], upcoming: [], properties: [] });
  let view!: ReactTestRenderer;
  await act(async () => { view = create(<Home />); });
  expect(JSON.stringify(view.toJSON())).toContain('Não foi possível carregar seus atendimentos');
  expect(JSON.stringify(view.toJSON())).not.toContain('Nada agendado');
  const retry = view.root.findAllByType('pressable' as React.ElementType).find((node) => node.findAllByType('text').some((child) => child.children.includes('Tentar novamente')))!;
  await act(async () => retry.props.onPress());
  expect(load).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(view.toJSON())).toContain('Nada agendado');
  await act(async () => view.unmount());
});

it('identifica carregamento sem apresentar agenda vazia antes da resposta', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  load.mockReset().mockImplementation(() => new Promise(() => {}));
  let view!: ReactTestRenderer;
  await act(async () => { view = create(<Home />); });
  const rendered = JSON.stringify(view.toJSON());
  expect(rendered).toContain('Carregando atendimentos');
  expect(rendered).not.toContain('Nada agendado');
  expect(rendered).not.toContain('Tudo em dia');
  await act(async () => view.unmount());
});
