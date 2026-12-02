import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { ImoveisScreen } from './ImoveisScreen';
import { HttpProblemError } from '@/src/shared/contracts/http';

vi.mock('@expo/vector-icons/MaterialCommunityIcons', () => ({ default: () => null }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'test-id' }));
vi.mock('react-native', async () => {
  const react = await import('react');
  const el = (name: string) => ({ children, ...props }: any) => react.createElement(name, props, children);
  return {
    ActivityIndicator: el('activity'), Modal: el('modal'), Pressable: el('button'), RefreshControl: el('refresh'),
    ScrollView: el('scroll'), Text: el('text'), TextInput: el('input'), View: el('view'),
    FlatList: ({ ListHeaderComponent, data, renderItem }: any) => react.createElement('list', null, ListHeaderComponent, data.map((item: any) => react.createElement(react.Fragment, { key: item.id }, renderItem({ item })))),
    StyleSheet: { create: (value: unknown) => value, hairlineWidth: 1 }, useWindowDimensions: () => ({ fontScale: 1 }),
  };
});

const client = { userId: 'c', roles: ['Cliente'] } as any;
const property = { id: 'i', descricao: 'Casa', status: 'Ativo', endereco: { logradouro: 'Rua', numero: '1', bairro: 'Centro', cidade: 'Cidade', uf: 'SP', cep: '00000000' } };
const enable = () => Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe('lista de imóveis', () => {
  it('abre cadastro solicitado por outra jornada apenas para cliente', async () => {
    enable();
    const list = vi.fn().mockResolvedValue({ items: [], page: 1, total: 0 });
    const consumed = vi.fn();
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={{ list } as any} session={client} openCreateToken="novo-1" onCreateOpened={consumed} />); });
    expect(consumed).toHaveBeenCalledOnce();
    expect(JSON.stringify(view.toJSON())).toContain('Campos marcados com');
    await act(async () => view.unmount());
    consumed.mockClear(); list.mockClear();
    await act(async () => { view = create(<ImoveisScreen api={{ list } as any} session={{ userId: 'p', roles: ['Profissional'] } as any} openCreateToken="novo-2" onCreateOpened={consumed} />); });
    expect(consumed).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
    await act(async () => view.unmount());
  });

  it('mantém o formulário aberto quando chega outro pedido de cadastro', async () => {
    enable();
    const api = { list: vi.fn().mockResolvedValue({ items: [], page: 1, total: 0 }) };
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={api as any} session={client} openCreateToken="1" />); });
    const description = view.root.findAllByType('input').find((node) => node.props.accessibilityLabel === 'Descrição')!;
    await act(async () => description.props.onChangeText('Casa de teste'));
    await act(async () => view.update(<ImoveisScreen api={api as any} session={client} openCreateToken="2" />));
    expect(view.root.findAllByType('input').find((node) => node.props.accessibilityLabel === 'Descrição')!.props.value).toBe('Casa de teste');
    await act(async () => view.unmount());
  });

  it('direciona o foco ao primeiro campo inválido antes de criar', async () => {
    enable();
    const focusByLabel = new Map<string, ReturnType<typeof vi.fn>>();
    const scrollTo = vi.fn();
    const api = { list: vi.fn().mockResolvedValue({ items: [], page: 1, total: 0 }), create: vi.fn() };
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={api as any} session={client} openCreateToken="1" />, { createNodeMock: (node) => {
      if (node.type === 'scroll') return { scrollTo };
      if (node.type !== 'input') return null;
      const label = (node.props as { accessibilityLabel: string }).accessibilityLabel;
      const focus = focusByLabel.get(label) ?? vi.fn(); focusByLabel.set(label, focus); return { focus };
    } }); });
    const save = () => view.root.findAllByType('button').find((node) => node.props.accessibilityLabel === 'Salvar')!;
    const cepField = view.root.findAllByType('view').find((node) => node.props.onLayout && node.findAllByType('input').some((input) => input.props.accessibilityLabel === 'CEP, obrigatório'))!;
    await act(async () => cepField.props.onLayout({ nativeEvent: { layout: { y: 300 } } }));
    await act(async () => { await save().props.onPress(); });
    expect(scrollTo).toHaveBeenCalledWith({ y: 220, animated: false });
    expect(focusByLabel.get('CEP, obrigatório')).toHaveBeenCalledOnce();
    expect(api.create).not.toHaveBeenCalled();
    const cep = view.root.findAllByType('input').find((node) => node.props.accessibilityLabel === 'CEP, obrigatório')!;
    await act(async () => cep.props.onChangeText('70000000'));
    await act(async () => { await save().props.onPress(); });
    expect(focusByLabel.get('Logradouro, obrigatório')).toHaveBeenCalledOnce();
    expect(api.create).not.toHaveBeenCalled();
    await act(async () => view.unmount());
  });

  it('mostra o erro de envio e preserva os dados informados', async () => {
    enable();
    const scrollTo = vi.fn();
    const api = { list: vi.fn().mockResolvedValue({ items: [], page: 1, total: 0 }), create: vi.fn().mockRejectedValue(new Error('offline')) };
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={api as any} session={client} openCreateToken="1" />, { createNodeMock: (node) => node.type === 'scroll' ? { scrollTo } : null }); });
    for (const [label, value] of [['Descrição', 'Casa de teste'], ['CEP', '70000000'], ['Logradouro', 'Rua'], ['Bairro', 'Centro'], ['Cidade', 'Brasilia'], ['UF', 'DF'], ['Latitude', '-15'], ['Longitude', '-47']]) {
      const input = view.root.findAllByType('input').find((node) => node.props.accessibilityLabel?.startsWith(label))!;
      await act(async () => input.props.onChangeText(value));
    }
    const save = view.root.findAllByType('button').find((node) => node.props.accessibilityLabel === 'Salvar')!;
    await act(async () => { await save.props.onPress(); });
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
    expect(JSON.stringify(view.toJSON())).toContain('resultado não foi confirmado');
    expect(view.root.findAllByType('input').find((node) => node.props.accessibilityLabel === 'Descrição')!.props.value).toBe('Casa de teste');
    await act(async () => view.unmount());
  });

  it('preserva sucesso do cadastro se o retorno à outra jornada falhar', async () => {
    enable();
    const createProperty = vi.fn().mockResolvedValue({ ...property, latitude: -15, longitude: -47 });
    const api = { list: vi.fn().mockResolvedValue({ items: [], page: 1, total: 0 }), create: createProperty };
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={api as any} session={client} openCreateToken="1" onCreated={() => { throw new Error('navegação'); }} />); });
    for (const [label, value] of [['CEP', '70000000'], ['Logradouro', 'Rua'], ['Bairro', 'Centro'], ['Cidade', 'Brasilia'], ['UF', 'DF'], ['Latitude', '-15'], ['Longitude', '-47']]) {
      const input = view.root.findAllByType('input').find((node) => node.props.accessibilityLabel?.startsWith(label))!;
      await act(async () => input.props.onChangeText(value));
    }
    const save = view.root.findAllByType('button').find((node) => node.props.accessibilityLabel === 'Salvar')!;
    await act(async () => { await save.props.onPress(); });
    expect(createProperty).toHaveBeenCalledOnce();
    expect(JSON.stringify(view.toJSON())).toContain('O imóvel foi cadastrado');
    expect(JSON.stringify(view.toJSON())).not.toContain('resultado não foi confirmado');
    await act(async () => view.unmount());
  });

  it('não apaga ao desistir e envia versão do imóvel somente ao confirmar', async () => {
    enable();
    const current = { ...property, aggregateVersion: 3, latitude: -15, longitude: -47 };
    const api = { list: vi.fn().mockResolvedValue({ items: [current], page: 1, total: 1 }), get: vi.fn().mockResolvedValue(current), deactivate: vi.fn().mockResolvedValue(undefined) };
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={api as any} session={client} />); });
    const button = (label: string) => view.root.findAllByType('button').find((node) => node.props.accessibilityLabel === label)!;
    const propertyButton = view.root.findAllByType('button').find((node) => node.props.accessibilityLabel?.includes('Casa'))!;
    await act(async () => { await propertyButton.props.onPress(); });
    await act(async () => button('Apagar imóvel').props.onPress());
    await act(async () => button('Cancelar').props.onPress());
    expect(api.deactivate).not.toHaveBeenCalled();
    await act(async () => button('Apagar imóvel').props.onPress());
    await act(async () => { await button('Confirmar exclusão').props.onPress(); });
    expect(api.deactivate).toHaveBeenCalledOnce();
    expect(api.deactivate).toHaveBeenCalledWith('i', 3);
    expect(JSON.stringify(view.toJSON())).toContain('Nenhum imóvel ainda');
    expect(JSON.stringify(view.toJSON())).not.toContain('Ver imóvel Casa');
    await act(async () => view.unmount());
  });

  it('mantém o imóvel quando há serviço ativo e informa a restrição', async () => {
    enable();
    const current = { ...property, aggregateVersion: 3, latitude: -15, longitude: -47 };
    const api = { list: vi.fn().mockResolvedValue({ items: [current], page: 1, total: 1 }), get: vi.fn().mockResolvedValue(current), deactivate: vi.fn().mockRejectedValue(new HttpProblemError({ status: 409, title: 'Conflito' })) };
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={api as any} session={client} />); });
    const button = (label: string) => view.root.findAllByType('button').find((node) => node.props.accessibilityLabel === label)!;
    await act(async () => { await button('Ver imóvel Casa').props.onPress(); });
    await act(async () => button('Apagar imóvel').props.onPress());
    await act(async () => { await button('Confirmar exclusão').props.onPress(); });
    expect(JSON.stringify(view.toJSON())).toContain('vinculado a um serviço ativo');
    expect(JSON.stringify(view.toJSON())).toContain('Casa');
    await act(async () => view.unmount());
  });

  it('mostra carregamento enquanto a consulta inicial está pendente', async () => {
    enable();
    const list = vi.fn().mockImplementation(() => new Promise(() => {}));
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={{ list } as any} session={client} />); });
    expect(JSON.stringify(view.toJSON())).toContain('Carregando imóveis');
    expect(JSON.stringify(view.toJSON())).not.toContain('Nenhum imóvel ainda');
    await act(async () => view.unmount());
  });

  it('apresenta o estado vazio e permite iniciar cadastro', async () => {
    enable();
    const api = { list: vi.fn().mockResolvedValue({ items: [], page: 1, total: 0 }) };
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={api as any} session={client} />); });
    expect(JSON.stringify(view.toJSON())).toContain('Nenhum imóvel ainda');
    const add = view.root.findAllByType('button').find((node) => node.props.accessibilityLabel === 'Cadastrar imóvel')!;
    await act(async () => add.props.onPress());
    expect(JSON.stringify(view.toJSON())).toContain('Campos marcados com');
    await act(async () => view.unmount());
  });

  it('mostra erro e permite nova tentativa, sem afirmar que a lista está vazia', async () => {
    enable();
    const list = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ items: [property], page: 1, total: 1 });
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={{ list } as any} session={client} />); });
    expect(JSON.stringify(view.toJSON())).not.toContain('Nenhum imóvel ainda');
    const retry = view.root.findAllByType('button').find((node) => node.props.accessibilityLabel === 'Tentar novamente')!;
    await act(async () => retry.props.onPress());
    expect(JSON.stringify(view.toJSON())).toContain('Casa');
    expect(JSON.stringify(view.toJSON())).toContain('Ativos');
    await act(async () => view.unmount());
  });

  it('informa resposta incompleta ao invés de mostrar vazio', async () => {
    enable();
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={{ list: vi.fn().mockResolvedValue({ items: [], page: 1, total: 2 }) } as any} session={client} />); });
    expect(JSON.stringify(view.toJSON())).toContain('lista de imóveis veio incompleta');
    expect(JSON.stringify(view.toJSON())).not.toContain('Nenhum imóvel ainda');
    await act(async () => view.unmount());
  });

  it('não apresenta imóvel inativo mesmo se vier inesperadamente na resposta', async () => {
    enable();
    const list = vi.fn().mockResolvedValue({ items: [{ ...property, status: 'Inativo' }], page: 1, total: 1 });
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={{ list } as any} session={client} />); });
    expect(JSON.stringify(view.toJSON())).not.toContain('Ver imóvel Casa');
    expect(JSON.stringify(view.toJSON())).toContain('Nenhum imóvel ainda');
    await act(async () => view.unmount());
  });

  it('não consulta imóveis sem autorização de cliente', async () => {
    enable();
    const list = vi.fn();
    let view!: ReactTestRenderer;
    await act(async () => { view = create(<ImoveisScreen api={{ list } as any} session={{ userId: 'p', roles: ['Profissional'] } as any} />); });
    expect(list).not.toHaveBeenCalled();
    expect(JSON.stringify(view.toJSON())).toContain('perfil Cliente é necessário');
    await act(async () => view.unmount());
  });
});
