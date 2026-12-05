import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';
import { DateMateAlert as Alert } from '../../components/ui/DateMateAlert';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { DateMateText as Text } from '../../components/ui/DateMateText';
import { SafeAreaView } from 'react-native-safe-area-context';
import EmptyState from '../../components/ui/EmptyState';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { getAdminReports, updateReportStatus } from '../../services/admin';
import { getChatImageUrl } from '../../services/messaging';

const statuses = ['reviewing', 'resolved', 'dismissed'];

export default function AdminReportsScreen() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [imageUrls, setImageUrls] = useState({});
  const [imageLoadingId, setImageLoadingId] = useState('');

  const load = useCallback(async () => {
    try {
      setReports(await getAdminReports());
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Could not load reports.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);

  const toggleReportContent = async (report) => {
    if (expandedId === report.id) {
      setExpandedId('');
      return;
    }
    setExpandedId(report.id);
    if (!report.message_image_path || imageUrls[report.id]) return;
    setImageLoadingId(report.id);
    try {
      const signedUrl = await getChatImageUrl(report.message_image_path);
      setImageUrls((current) => ({ ...current, [report.id]: signedUrl }));
    } catch (requestError) {
      Alert.alert('Reported image unavailable', requestError.message);
    } finally {
      setImageLoadingId('');
    }
  };

  const changeStatus = (report) => Alert.alert('Report status', 'Choose a status.', [
    { text: 'Cancel', style: 'cancel' },
    ...statuses.map((status) => ({ text: status.charAt(0).toUpperCase() + status.slice(1), onPress: async () => {
      setPending(report.id);
      try {
        await updateReportStatus(report.id, status);
        setReports((items) => items.map((item) => item.id === report.id ? { ...item, status } : item));
      } catch (requestError) {
        Alert.alert('Report not updated', requestError.message);
      } finally {
        setPending('');
      }
    } })),
  ]);

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Reports" showBack />
      {loading ? <ActivityIndicator color="#E83E67" style={styles.loader} />
        : error ? <EmptyState icon="lock-closed-outline" title="Reports unavailable" message={error} actionLabel="Retry" onAction={load} busy={loading} />
          : reports.length ? reports.map((report) => <View key={report.id} style={styles.report}>
            <View style={styles.reportHead}><Text style={styles.reason}>{report.reason.replace(/_/g, ' ')}</Text><Text style={styles.status}>{report.status}</Text></View>
          <Text style={styles.meta}>Reported member: {report.reported_name}</Text>
          <Text style={styles.meta}>Reported by: {report.reporter_name}</Text>
            {report.details ? <Text style={styles.details}>{report.details}</Text> : null}
            <Text style={styles.date}>{new Date(report.created_at).toLocaleString()}</Text>
          {report.message_id ? <>
            <Pressable onPress={() => toggleReportContent(report)} style={styles.reviewButton}>
              <Text style={styles.reviewText}>{expandedId === report.id ? 'Hide reported message' : 'View reported message'}</Text>
            </Pressable>
            {expandedId === report.id ? <View style={styles.messageContext}>
              <Text style={styles.contextLabel}>Reported message</Text>
              {report.message_content ? <Text style={styles.messageContent}>{report.message_content}</Text> : null}
              {report.message_image_path ? imageUrls[report.id]
                ? <Image source={{ uri: imageUrls[report.id] }} style={styles.messageImage} />
                : <Text style={styles.meta}>{imageLoadingId === report.id ? 'Loading reported image…' : 'Image attached'}</Text>
                : null}
              {!report.message_content && !report.message_image_path ? <Text style={styles.meta}>The original message is no longer available.</Text> : null}
            </View> : null}
          </> : null}
            {report.status === 'open' || report.status === 'reviewing' ? <Pressable disabled={pending === report.id} onPress={() => changeStatus(report)} style={styles.reviewButton}>
              <Text style={styles.reviewText}>{pending === report.id ? 'Saving…' : 'Update review status'}</Text>
            </Pressable> : null}
          </View>) : <EmptyState icon="shield-checkmark-outline" title="No reports" message="New reports will appear here for review." />}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF9FB' },
  content: { padding: 20, paddingTop: 12, paddingBottom: 34 },
  loader: { marginVertical: 28 },
  report: { padding: 15, borderRadius: 18, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#F2E9ED', marginBottom: 10 },
  reportHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reason: { color: '#302A32', fontSize: 13, fontWeight: '800', textTransform: 'capitalize' },
  status: { color: '#B54765', fontSize: 10, fontWeight: '800' },
  meta: { color: '#746E77', fontSize: 10, marginTop: 8 },
  details: { color: '#514A53', fontSize: 12, lineHeight: 18, marginTop: 9 },
  date: { color: '#9B949D', fontSize: 9, marginTop: 10 },
  reviewButton: { alignSelf: 'flex-start', borderRadius: 13, backgroundColor: '#FCE8EF', paddingHorizontal: 12, paddingVertical: 9, marginTop: 13 },
  reviewText: { color: '#B54765', fontSize: 10, fontWeight: '800' },
  messageContext: { borderRadius: 14, padding: 12, backgroundColor: '#FFF9FB', marginTop: 11 },
  contextLabel: { color: '#514A53', fontSize: 10, fontWeight: '800', marginBottom: 7 },
  messageContent: { color: '#514A53', fontSize: 12, lineHeight: 18 },
  messageImage: { width: '100%', height: 190, borderRadius: 12, marginTop: 8, resizeMode: 'contain', backgroundColor: '#F2E9ED' },
});
