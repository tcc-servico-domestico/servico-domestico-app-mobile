import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { ImoveisScreen } from '@/src/features/operations/imoveis/ImoveisScreen';
import { useAuth } from '@/src/context/AuthContext';
import { imoveisApi } from '@/src/shared/runtime';

export default function ImoveisRoute() {
  const { session, status } = useAuth();
  const router = useRouter();
  const { novo, retorno } = useLocalSearchParams<{ novo?: string; retorno?: string }>();
  if (status === 'loading' || !session) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator accessibilityLabel="Carregando sessão" /></View>;
  return <ImoveisScreen api={imoveisApi} session={session} openCreateToken={novo} onCreateOpened={() => router.setParams({ novo: undefined })} onCreateCancelled={retorno === 'servico' ? () => { router.setParams({ retorno: undefined }); router.navigate('/(tabs)/servicos'); } : undefined} onCreated={retorno === 'servico' ? (imovel) => { router.setParams({ retorno: undefined }); router.navigate({ pathname: '/(tabs)/servicos', params: { imovelCriado: imovel.id } }); } : undefined} />;
}
