import { ScrollView, StyleSheet, View } from 'react-native';
import { DateMateText as Text } from './ui/DateMateText';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScreenHeader from './ui/ScreenHeader';

export default function LegalArticle({ title, intro, sections }) {
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title={title} subtitle="DateMate · Last updated November 2026" showBack showBrand={false} />
      <Text style={styles.intro}>{intro}</Text>
      {sections.map((section) => <View key={section.title} style={styles.section}>
        <Text style={styles.heading}>{section.title}</Text>
        <Text style={styles.body}>{section.body}</Text>
      </View>)}
      <Text style={styles.note}>These product terms are a starting point and should be reviewed for the jurisdictions where DateMate is offered before launch.</Text>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { padding: 21, paddingTop: 12, paddingBottom: 35 },
  intro: { color: '#514A53', fontSize: 13, lineHeight: 21, padding: 15, backgroundColor: '#FCE8EF', borderRadius: 18 },
  section: { marginTop: 19 },
  heading: { color: '#302A32', fontSize: 14, fontWeight: '800', marginBottom: 6 },
  body: { color: '#746E77', fontSize: 12, lineHeight: 19 },
  note: { color: '#9B949D', fontSize: 10, lineHeight: 16, marginTop: 24 },
});
