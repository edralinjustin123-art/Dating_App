import { ActivityIndicator, View } from 'react-native';

export default function Index() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF9FB' }}>
    <ActivityIndicator color="#E83E67" />
  </View>;
}
