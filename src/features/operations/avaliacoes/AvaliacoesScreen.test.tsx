import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
import { AvaliacoesScreen } from './AvaliacoesScreen';

vi.mock('react-native', async () => {
  const R = await import('react');
  const element = (name: string) => ({ children, ...props }: { children?: React.ReactNode }) => R.createElement(name, props, children);
  return { ActivityIndicator: element('activity'), Button: element('button'), Pressable: element('pressable'), ScrollView: element('scroll'), StyleSheet: { create: (styles: unknown) => styles }, Text: element('text'), View: element('view') };
});

it('mostra reputação agregada e comentários sem expor metadados de quem avaliou', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const listar = vi.fn().mockResolvedValue({ items: [{ nota: 5, comentario: 'Excelente', nome: 'Pessoa privada', data: '2026-01-01', endereco: 'Rua privada' }], page: 1, pageSize: 20, total: 1 });
  let view!: ReactTestRenderer;
  await act(async () => { view = create(<AvaliacoesScreen api={{ listar } as any} profissionalId="p" nomeExibicao="Profissional" reputacao={{ media: 4.5, quantidade: 2 }} onBack={() => {}} />); });
  const rendered = JSON.stringify(view.toJSON());
  expect(listar).toHaveBeenCalledWith('p', 1, expect.any(AbortSignal));
  expect(rendered).toContain('4,5');
  expect(rendered).toContain('Excelente');
  expect(rendered).toContain('Para proteger quem avaliou');
  expect(rendered).not.toContain('Pessoa privada');
  expect(rendered).not.toContain('2026-01-01');
  expect(rendered).not.toContain('Rua privada');
  await act(async () => view.unmount());
});
