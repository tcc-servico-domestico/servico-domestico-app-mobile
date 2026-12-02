import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Avaliacao, AvaliacoesApi, ResumoAvaliacoes } from '../contracts/avaliacoes';
import { HttpProblemError } from '@/src/shared/contracts/http';
import type { Page } from '../contracts/imoveis';

type Props = { api: AvaliacoesApi; onBack: () => void; reputacao?: { readonly media: number; readonly quantidade: number } } &
  ({ profissionalId: string; nomeExibicao?: string } | { profissionalId?: undefined; nomeExibicao?: undefined });

export function AvaliacoesScreen({ api, profissionalId, nomeExibicao, reputacao, onBack }: Props) {
  const [pagina, setPagina] = useState(1);
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<Page<Avaliacao> | ResumoAvaliacoes | null>(null);
  const [erro, setErro] = useState<'indisponivel' | 'transitorio' | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const consulta = profissionalId
      ? api.listar(profissionalId, pagina, controller.signal)
      : api.resumir(controller.signal);
    void consulta.then((resposta) => {
      if (!controller.signal.aborted) setResultado(resposta);
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setResultado(null);
      const indisponivel = cause instanceof HttpProblemError && cause.problem.status === 404 &&
        cause.problem.code === 'avaliacoes_nao_encontradas';
      setErro(indisponivel ? 'indisponivel' : 'transitorio');
    });
    return () => controller.abort();
  }, [api, profissionalId, pagina, tentativa]);

  const carregarPagina = (numero: number) => {
    setResultado(null);
    setPagina(numero);
  };

  return <ScrollView contentContainerStyle={styles.container}>
    <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack} style={styles.back}><Text style={styles.backText}>‹  Voltar</Text></Pressable>
    <Text accessibilityRole="header" style={styles.title}>
      {profissionalId ? 'Avaliações do profissional' : 'Minhas avaliações'}
    </Text>
    {nomeExibicao ? <Text style={styles.name}>{nomeExibicao}</Text> : null}
    {profissionalId && reputacao && reputacao.quantidade > 0 ? <View style={styles.summary}><Text style={styles.summaryText}>★ {reputacao.media.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ({reputacao.quantidade} {reputacao.quantidade === 1 ? 'avaliação' : 'avaliações'})</Text></View> : null}
    {profissionalId ? <Text style={styles.privacy}>Para proteger quem avaliou, não mostramos nomes, datas nem endereços dos atendimentos.</Text> : null}
    {erro === 'indisponivel' ? (
      <Text accessibilityRole="alert">As avaliações deste profissional estão indisponíveis.</Text>
    ) : erro ? <>
      <Text accessibilityRole="alert">Não foi possível consultar as avaliações.</Text>
      <Button title="Tentar novamente" onPress={() => { setErro(null); setTentativa((anterior) => anterior + 1); }} />
    </> : !resultado ? <ActivityIndicator accessibilityLabel="Carregando avaliações" /> : 'items' in resultado ? <>
      {resultado.total === 0 ? <Text>Ainda não há avaliações.</Text> : resultado.items.map((item, indice) => (
        <View key={indice} style={styles.card}>
          <Text accessibilityLabel={`Nota ${item.nota} de 5`} style={styles.nota}>{'★'.repeat(Math.max(0, Math.min(5, Math.floor(item.nota || 0))))}{'☆'.repeat(5 - Math.max(0, Math.min(5, Math.floor(item.nota || 0))))}</Text>
          <Text>{item.comentario}</Text>
        </View>
      ))}
      {pagina > 1 ? <Button title="Página anterior" onPress={() => carregarPagina(pagina - 1)} /> : null}
      {resultado.page * resultado.pageSize < resultado.total
        ? <Button title="Próxima página" onPress={() => carregarPagina(pagina + 1)} /> : null}
    </> : resultado.quantidadeAvaliacoes === 0 ? <Text>Ainda não há avaliações.</Text> : <>
      <Text>Média: {resultado.avaliacaoMedia.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}/5</Text>
      <Text>Quantidade de avaliações: {resultado.quantidadeAvaliacoes}</Text>
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 12, backgroundColor: '#F8F4EB' },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' }, backText: { color: '#005B44', fontWeight: '700' },
  name: { fontSize: 18, color: '#10251D', fontWeight: '700' }, summary: { padding: 18, alignItems: 'center', borderRadius: 16, borderWidth: 1, borderColor: '#DDDAD1', backgroundColor: '#FFFDFA' }, summaryText: { color: '#10251D', fontSize: 16, fontWeight: '700' }, privacy: { color: '#465550', marginVertical: 8 },
  title: { fontSize: 24, fontWeight: '700' },
  card: { borderColor: '#DDDAD1', backgroundColor: '#FFFDFA', borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  nota: { fontWeight: '700', color: '#A05A00', fontSize: 17 },
});
