import type { ProfissionalCompativel, ServicosApi } from '@/src/features/operations/contracts/servicos';

/** Evita oferecer uma seleção que silenciosamente omita profissionais compatíveis. */
export async function listAllCompatibleProfessionals(api: Pick<ServicosApi, 'listCompatibleProfessionals'>, servicoId: string): Promise<ProfissionalCompativel[]> {
  const items: ProfissionalCompativel[] = [];
  const seen = new Set<string>();
  let expectedTotal: number | undefined;
  for (let page = 1; page <= 100; page++) {
    const result = await api.listCompatibleProfessionals(servicoId, { page, pageSize: 20 });
    if (result.page !== page || !Number.isSafeInteger(result.total) || result.total < 0 ||
      (expectedTotal !== undefined && expectedTotal !== result.total)) throw new Error('A lista de profissionais está incompleta ou mudou durante a consulta.');
    expectedTotal = result.total;
    for (const item of result.items) {
      if (!item.profissionalId || seen.has(item.profissionalId)) throw new Error('A lista de profissionais está incompleta ou contém itens repetidos.');
      seen.add(item.profissionalId);
      items.push(item);
    }
    if (items.length > result.total) throw new Error('A lista de profissionais está incompleta ou inconsistente.');
    if (items.length === result.total) return items;
    if (result.items.length === 0) throw new Error('A lista de profissionais está incompleta.');
  }
  throw new Error('A lista de profissionais ultrapassou o limite de páginas.');
}
