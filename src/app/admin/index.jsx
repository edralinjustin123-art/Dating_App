import { CardSurface } from '../../constants/theme';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { DateMatePressable as Pressable } from '../../components/ui/DateMatePressable';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateMateText as Text, DateMateTextInput } from '../../components/ui/DateMateText';
import { DateMateMark } from '../../components/ui/DateMateBrand';
import {
  addAdminMemberNote,
  getAdminActivity,
  getAdminDashboard,
  getAdminImageUrl,
  getAdminMemberNotes,
  getAdminMembers,
  getAdminReports,
  getAdminVerifications,
  reviewAdminReport,
  reviewAdminVerification,
  setAccountStatus,
  verifyAdminMember,
} from '../../services/admin';
import { signOut } from '../../services/auth';

const tabs = [
  { id: 'overview', label: 'Overview', stat: 'active_members' },
  { id: 'members', label: 'Members', stat: 'total_members' },
  { id: 'reports', label: 'Reports', stat: 'pending_reports' },
  { id: 'verify', label: 'Verify', stat: 'selfie_queue' },
];

const filters = [
  { id: 'all', label: 'All' },
  { id: 'verified', label: 'Verified' },
  { id: 'flagged', label: 'Flagged' },
  { id: 'suspended', label: 'Suspended' },
];

export default function AdminDashboardScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState([]);
  const [members, setMembers] = useState([]);
  const [reports, setReports] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [memberLoading, setMemberLoading] = useState(false);
  const [error, setError] = useState('');
  const [memberError, setMemberError] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [search, setSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState('all');
  const [notesMember, setNotesMember] = useState(null);
  const [notes, setNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [pendingAction, setPendingAction] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const [selectedDay, setSelectedDay] = useState('');
  const requestId = useRef(0);
  const onMediaError = useCallback((imageError) => {
    setMediaError(imageError?.message || String(imageError));
  }, []);

  const loadOverviewData = useCallback(async (isRefresh = false) => {
    const request = ++requestId.current;
    if (isRefresh) setRefreshing(true);
    else setDashboardLoading(true);
    try {
      const [nextStats, nextReports, nextVerifications, nextActivity] = await Promise.all([
        getAdminDashboard(),
        getAdminReports(),
        getAdminVerifications(),
        getAdminActivity(8),
      ]);
      if (request !== requestId.current) return;
      setStats(nextStats);
      setReports(nextReports.filter((item) => ['open', 'reviewing'].includes(item.status)));
      setVerifications(nextVerifications);
      setActivity(nextActivity);
      setError('');
    } catch (requestError) {
      if (request === requestId.current) setError(requestError.message || 'The dashboard could not be loaded.');
    } finally {
      if (request === requestId.current) {
        setDashboardLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => loadOverviewData());
  }, [loadOverviewData]);

  useEffect(() => {
    if (activeTab !== 'members') return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setMemberLoading(true);
      setMemberError('');
      getAdminMembers(search, memberFilter, 50).then((rows) => {
        if (active) setMembers(rows);
      }).catch((requestError) => {
        if (active) setMemberError(requestError.message || 'Members could not be loaded.');
      }).finally(() => {
        if (active) setMemberLoading(false);
      });
    }, search ? 220 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeTab, memberFilter, search]);

  const matchDays = useMemo(() => stats?.matches_by_day || [], [stats]);
  const selectedMatchDay = useMemo(
    () => matchDays.find((day) => day.date === selectedDay) || matchDays[matchDays.length - 1],
    [matchDays, selectedDay],
  );
  const maxMatches = Math.max(1, ...matchDays.map((day) => Number(day.count) || 0));

  const runMemberAction = async (member, action) => {
    setPendingAction(`${member.user_id}:${action}`);
    setMemberError('');
    try {
      if (action === 'verify') {
        await verifyAdminMember(member.user_id);
      } else {
        await setAccountStatus(member.user_id, 'suspended');
      }
      await Promise.all([
        loadOverviewData(true),
        getAdminMembers(search, memberFilter, 50).then(setMembers),
      ]);
    } catch (requestError) {
      setMemberError(requestError.message || 'The member action could not be completed.');
    } finally {
      setPendingAction('');
      setConfirmAction(null);
    }
  };

  const openNotes = async (member) => {
    setNotesMember(member);
    setNotes([]);
    setNoteDraft('');
    setNotesError('');
    setNotesLoading(true);
    try {
      setNotes(await getAdminMemberNotes(member.user_id));
    } catch (requestError) {
      setNotesError(requestError.message || 'Private moderator notes could not be loaded.');
    } finally {
      setNotesLoading(false);
    }
  };

  const saveNote = async () => {
    const value = noteDraft.trim();
    if (!notesMember || !value) return;
    setSavingNote(true);
    setNotesError('');
    try {
      await addAdminMemberNote(notesMember.user_id, value);
      setNotes(await getAdminMemberNotes(notesMember.user_id));
      setNoteDraft('');
    } catch (requestError) {
      setNotesError(requestError.message || 'The moderator note could not be saved.');
    } finally {
      setSavingNote(false);
    }
  };

  const runReportAction = async (report, action) => {
    setPendingAction(`report:${report.id}:${action}`);
    try {
      await reviewAdminReport(report.id, action);
      await loadOverviewData(true);
    } catch (requestError) {
      setError(requestError.message || 'The report action could not be completed.');
    } finally {
      setPendingAction('');
      setConfirmAction(null);
    }
  };

  const runVerificationAction = async (verification, decision) => {
    setPendingAction(`verification:${verification.id}:${decision}`);
    try {
      await reviewAdminVerification(verification.id, decision);
      await loadOverviewData(true);
    } catch (requestError) {
      setError(requestError.message || 'The verification decision could not be saved.');
    } finally {
      setPendingAction('');
      setConfirmAction(null);
    }
  };

  const renderBody = () => {
    if (dashboardLoading) return <LoadingState />;
    if (error) return <MessageState
      title="Dashboard unavailable"
      message={error}
      action="Try again"
      onAction={() => loadOverviewData()}
    />;

    if (activeTab === 'members') return <MembersPanel
      members={members}
      loading={memberLoading}
      error={memberError}
      search={search}
      setSearch={setSearch}
      filter={memberFilter}
      setFilter={setMemberFilter}
      pendingAction={pendingAction}
      mediaError={mediaError}
      onMediaError={onMediaError}
      onVerify={(member) => setConfirmAction({ kind: 'verify-member', member })}
      onSuspend={(member) => setConfirmAction({ kind: 'suspend-member', member })}
      onInspect={openNotes}
      onRetry={() => {
        setMemberLoading(true);
        getAdminMembers(search, memberFilter, 50).then(setMembers).catch((loadError) => {
          setMemberError(loadError.message || 'Members could not be loaded.');
        }).finally(() => setMemberLoading(false));
      }}
    />;

    if (activeTab === 'reports') return <ReportsPanel
      reports={reports}
      pendingAction={pendingAction}
      mediaError={mediaError}
      onMediaError={onMediaError}
      onAction={(report, action) => setConfirmAction({ kind: 'report', report, action })}
    />;

    if (activeTab === 'verify') return <VerifyPanel
      verifications={verifications}
      pendingAction={pendingAction}
      onAction={(verification, decision) => setConfirmAction({ kind: 'verification', verification, decision })}
      onMediaError={onMediaError}
      mediaError={mediaError}
    />;

    return <OverviewPanel
      stats={stats}
      reports={reports}
      verifications={verifications}
      activity={activity}
      matchDays={matchDays}
      maxMatches={maxMatches}
      selectedMatchDay={selectedMatchDay}
      selectedDay={selectedDay}
      setSelectedDay={setSelectedDay}
      onOpenTab={setActiveTab}
    />;
  };

  const confirm = async () => {
    if (!confirmAction) return;
    if (confirmAction.kind === 'verify-member') return runMemberAction(confirmAction.member, 'verify');
    if (confirmAction.kind === 'suspend-member') return runMemberAction(confirmAction.member, 'suspend');
    if (confirmAction.kind === 'report') return runReportAction(confirmAction.report, confirmAction.action);
    if (confirmAction.kind === 'verification') return runVerificationAction(confirmAction.verification, confirmAction.decision);
  };

  const logout = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await signOut();
    } catch (logoutRequestError) {
      setLogoutError(logoutRequestError.message || 'Could not log out.');
    } finally {
      setLoggingOut(false);
    }
  };

  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.shell}>
      <View style={styles.header}>
        <View style={styles.headerMain}>
          <View style={styles.markBadge}><DateMateMark size={26} /></View>
          <Text style={styles.headerTitle}>Trust &amp; Safety</Text>
        </View>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>Live</Text>
        </View>
      </View>
      <View style={styles.tabBar}>
        {tabs.map((tab) => <Pressable
          key={tab.id}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === tab.id }}
          onPress={() => setActiveTab(tab.id)}
          style={[styles.tab, activeTab === tab.id && styles.tabSelected]}
        >
          <Text numberOfLines={1} style={[styles.tabText, activeTab === tab.id && styles.tabTextSelected]}>{tab.label}</Text>
          {stats ? <View style={[styles.tabBadge, activeTab === tab.id && styles.tabBadgeSelected]}>
            <Text style={[styles.tabBadgeText, activeTab === tab.id && styles.tabBadgeTextSelected]}>
              {Number(stats[tab.stat] || 0).toLocaleString()}
            </Text>
          </View> : null}
        </Pressable>)}
      </View>
      <ScrollView
        key={activeTab}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadOverviewData(true)} tintColor={COLORS.accent} />}
      >
        {renderBody()}
        {logoutError ? <Text style={styles.logoutError}>{logoutError}</Text> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log out of admin"
          disabled={loggingOut}
          onPress={logout}
          style={styles.logoutAction}
        >
          {loggingOut
            ? <ActivityIndicator size="small" color={COLORS.danger} />
            : <Ionicons name="log-out-outline" size={16} color={COLORS.danger} />}
          <Text style={styles.logoutActionText}>{loggingOut ? 'Logging out…' : 'Log out'}</Text>
        </Pressable>
      </ScrollView>

      <MemberNotesSheet
        member={notesMember}
        notes={notes}
        loading={notesLoading}
        note={noteDraft}
        setNote={setNoteDraft}
        saving={savingNote}
        error={notesError}
        bottomInset={insets.bottom}
        onSave={saveNote}
        onClose={() => setNotesMember(null)}
      />
      <ConfirmSheet
        confirmation={confirmAction}
        pending={Boolean(pendingAction)}
        bottomInset={insets.bottom}
        onCancel={() => setConfirmAction(null)}
        onConfirm={confirm}
      />
    </View>
  </SafeAreaView>;
}

function OverviewPanel({ stats, reports, verifications, activity, matchDays, maxMatches, selectedMatchDay, selectedDay, setSelectedDay, onOpenTab }) {
  const metrics = [
    { label: 'Active Members', value: stats?.active_members, icon: 'people-outline', tone: 'navy' },
    { label: 'Daily Matches', value: stats?.daily_matches, icon: 'heart-outline', tone: 'pink' },
    { label: 'Pending Reports', value: stats?.pending_reports, icon: 'flag-outline', tone: 'coral', onPress: () => onOpenTab('reports') },
    { label: 'Selfie Queue', value: stats?.selfie_queue, icon: 'scan-outline', tone: 'navy', onPress: () => onOpenTab('verify') },
  ];
  return <>
    <View style={styles.kpiGrid}>
      {metrics.map((metric) => <MetricCard key={metric.label} metric={metric} />)}
    </View>

    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>Match Velocity</Text>
      <Text style={styles.selectedChartValue}>{Number(selectedMatchDay?.count || 0).toLocaleString()}</Text>
    </View>
    <View style={styles.surfaceCard}>
      <View style={styles.chart} accessibilityRole="image" accessibilityLabel="Matches created during the last seven days">
        {matchDays.map((day) => {
          const chosen = (selectedDay || selectedMatchDay?.date) === day.date;
          const height = Math.max(5, Math.round((Number(day.count || 0) / maxMatches) * 112));
          return <Pressable
            key={day.date}
            accessibilityRole="button"
            accessibilityLabel={`${day.day}: ${day.count} matches`}
            accessibilityState={{ selected: chosen }}
            onPress={() => setSelectedDay(day.date)}
            style={styles.chartColumn}
          >
            <View style={styles.barTrack}>
              <View style={[styles.bar, { height }, chosen && styles.barSelected]} />
            </View>
            <Text style={[styles.chartLabel, chosen && styles.chartLabelSelected]}>{String(day.day).trim()}</Text>
          </Pressable>;
        })}
      </View>
    </View>

    <View style={[styles.sectionHeading, styles.feedHeading]}>
      <Text style={styles.sectionTitle}>Recent Activity</Text>
      <Pressable accessibilityRole="button" onPress={() => onOpenTab('reports')}>
        <Text style={styles.sectionLink}>Reports</Text>
      </Pressable>
    </View>
    <View style={styles.surfaceCard}>
      {activity.length ? activity.slice(0, 6).map((item, index) => <View key={`${item.event_type}-${item.occurred_at}-${index}`} style={[styles.activityRow, index < Math.min(activity.length, 6) - 1 && styles.divider]}>
        <View style={[styles.activityIcon, styles[`activity_${item.event_type}`]]}>
          <Ionicons name={iconForActivity(item.event_type)} size={15} color={item.event_type === 'report' ? COLORS.accent : COLORS.navy} />
        </View>
        <View style={styles.activityCopy}>
          <Text numberOfLines={2} style={styles.activitySummary}>{item.summary}</Text>
          <Text style={styles.activityTime}>{formatRelativeTime(item.occurred_at)}</Text>
        </View>
      </View>) : <EmptyInline text="No recent activity" />}
    </View>
    {Number(stats?.pending_reports || 0) > reports.length && <Pressable onPress={() => onOpenTab('reports')} style={styles.moreActivity}>
      <Text style={styles.sectionLink}>Review all pending reports</Text>
      <Ionicons name="chevron-forward" size={14} color={COLORS.accent} />
    </Pressable>}
    {Number(stats?.selfie_queue || 0) > verifications.length ? <Text style={styles.dataNotice}>Some verification requests could not be shown.</Text> : null}
  </>;
}

function MetricCard({ metric }) {
  const content = <>
    <View style={styles.metricIconRow}>
      <View style={[styles.metricIcon, styles[`metric_${metric.tone}`]]}>
        <Ionicons name={metric.icon} size={17} color={metric.tone === 'navy' ? COLORS.navy : COLORS.accent} />
      </View>
      {metric.onPress ? <Ionicons name="arrow-up-outline" size={14} color={COLORS.muted} /> : null}
    </View>
    <Text style={styles.metricValue}>{Number(metric.value || 0).toLocaleString()}</Text>
    <Text style={styles.metricLabel}>{metric.label}</Text>
  </>;
  if (metric.onPress) return <Pressable accessibilityRole="button" onPress={metric.onPress} style={styles.metricCard}>{content}</Pressable>;
  return <View style={styles.metricCard}>{content}</View>;
}

function MembersPanel({ members, loading, error, search, setSearch, filter, setFilter, pendingAction, mediaError, onMediaError, onVerify, onSuspend, onInspect, onRetry }) {
  return <>
    <View style={styles.searchBox}>
      <Ionicons name="search-outline" size={17} color={COLORS.muted} />
      <DateMateTextInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search members"
        placeholderTextColor="#A69BA1"
        autoCapitalize="none"
        returnKeyType="search"
        style={styles.searchInput}
        accessibilityLabel="Search members"
      />
      {search ? <Pressable onPress={() => setSearch('')} accessibilityLabel="Clear search"><Ionicons name="close-circle" size={17} color={COLORS.muted} /></Pressable> : null}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      {filters.map((item) => <Pressable
        key={item.id}
        onPress={() => setFilter(item.id)}
        accessibilityRole="button"
        accessibilityState={{ selected: filter === item.id }}
        style={[styles.filterChip, filter === item.id && styles.filterChipSelected]}
      >
        <Text style={[styles.filterText, filter === item.id && styles.filterTextSelected]}>{item.label}</Text>
      </Pressable>)}
    </ScrollView>
    {mediaError ? <Text style={styles.mediaError}>{mediaError}</Text> : null}
    {error ? <MessageState title="Members unavailable" message={error} action="Retry" onAction={onRetry} /> : null}
    {loading ? <LoadingState compact /> : members.length
      ? members.map((member) => <MemberCard
        key={member.user_id}
        member={member}
        pendingAction={pendingAction}
        onVerify={() => onVerify(member)}
        onSuspend={() => onSuspend(member)}
        onInspect={() => onInspect(member)}
      />)
      : !error ? <EmptyState title={search ? 'No matching members' : 'No members in this filter'} /> : null}
  </>;
}

function MemberCard({ member, pendingAction, onMediaError, onVerify, onSuspend, onInspect }) {
  return <View style={styles.memberCard}>
    <View style={styles.memberTop}>
      <SignedAvatar path={member.profile_photo_path} name={member.display_name} onError={onMediaError} />
      <View style={styles.memberInfo}>
        <Text numberOfLines={1} style={styles.memberName}>{member.display_name || 'DateMate member'}</Text>
        <Text numberOfLines={1} style={styles.memberHandle}>{member.username ? `@${member.username}` : `Joined ${formatDate(member.created_at)}`}</Text>
      </View>
      <StatusPill
        label={member.account_status === 'suspended' ? 'Suspended' : member.is_flagged ? 'Flagged' : member.is_verified ? 'Verified' : 'Standard'}
        tone={member.account_status === 'suspended' ? 'danger' : member.is_flagged ? 'warning' : member.is_verified ? 'success' : 'neutral'}
      />
    </View>
    <View style={styles.memberMeta}>
      <Text style={styles.memberMetaText}>{Number(member.report_count || 0)} open reports</Text>
      <Text style={styles.memberMetaText}>Joined {formatDate(member.created_at)}</Text>
    </View>
    <View style={styles.memberActions}>
      {member.is_verified
        ? <View style={[styles.actionButton, styles.actionMuted]}><Ionicons name="checkmark" size={14} color={COLORS.success} /><Text style={[styles.actionText, styles.successText]}>Verified</Text></View>
        : <Pressable disabled={Boolean(pendingAction)} onPress={onVerify} style={[styles.actionButton, styles.actionVerify]}>
          {pendingAction === `${member.user_id}:verify` ? <ActivityIndicator size="small" color={COLORS.accent} /> : <Ionicons name="checkmark-circle-outline" size={14} color={COLORS.accent} />}
          <Text style={[styles.actionText, styles.accentText]}>Verify</Text>
        </Pressable>}
      {member.account_status !== 'suspended' ? <Pressable disabled={Boolean(pendingAction)} onPress={onSuspend} style={[styles.actionButton, styles.actionMuted]}>
        {pendingAction === `${member.user_id}:suspend` ? <ActivityIndicator size="small" color={COLORS.danger} /> : <Ionicons name="ban-outline" size={14} color={COLORS.danger} />}
        <Text style={[styles.actionText, styles.dangerText]}>Suspend</Text>
      </Pressable> : <View style={[styles.actionButton, styles.actionMuted]}><Text style={[styles.actionText, styles.dangerText]}>Suspended</Text></View>}
      <Pressable onPress={onInspect} style={[styles.actionButton, styles.actionInspect]}>
        <Ionicons name="eye-outline" size={14} color={COLORS.navy} />
        <Text style={styles.actionText}>Inspect</Text>
      </Pressable>
    </View>
  </View>;
}

function ReportsPanel({ reports, pendingAction, mediaError, onMediaError, onAction }) {
  if (!reports.length) return <EmptyState title="No pending reports" />;
  return <>
    {mediaError ? <Text style={styles.mediaError}>{mediaError}</Text> : null}
    {reports.map((report) => <View key={report.id} style={styles.reportCard}>
    <View style={styles.reportHead}>
      <View style={styles.reportReasonWrap}>
        <Ionicons name="flag" size={15} color={COLORS.accent} />
        <Text style={styles.reportReason}>{formatReason(report.reason)}</Text>
      </View>
      <StatusPill label={priorityForReason(report.reason)} tone={priorityTone(report.reason)} />
    </View>
    <Text style={styles.reportTarget}>About {report.reported_name || 'DateMate member'}</Text>
    <Text style={styles.reportReporter}>Reported by {report.reporter_name || 'a member'} · {formatDate(report.created_at)}</Text>
    {report.details ? <Text style={styles.reportDetails}>{report.details}</Text> : null}
    {report.message_content ? <View style={styles.reportQuote}><Text style={styles.quoteText} numberOfLines={4}>{report.message_content}</Text></View> : null}
    {report.message_image_path ? <View style={styles.reportImageWrap}><SignedImage path={report.message_image_path} bucket="chat-photos" style={styles.reportImage} onError={onMediaError} /></View> : null}
    <View style={styles.reportActions}>
      <Pressable disabled={Boolean(pendingAction)} onPress={() => onAction(report, 'dismiss')} style={[styles.actionButton, styles.actionMuted]}>
        <Text style={styles.actionText}>Dismiss</Text>
      </Pressable>
      <Pressable disabled={Boolean(pendingAction)} onPress={() => onAction(report, 'ban')} style={[styles.actionButton, styles.banButton]}>
        <Ionicons name="ban-outline" size={14} color="#FFF" />
        <Text style={styles.banText}>Ban</Text>
      </Pressable>
    </View>
    </View>)}
  </>;
}

function VerifyPanel({ verifications, pendingAction, onAction, onMediaError, mediaError }) {
  if (!verifications.length) return <EmptyState title="Selfie queue is clear" />;
  return <>
    {mediaError ? <Text style={styles.mediaError}>{mediaError}</Text> : null}
    {verifications.map((verification) => <View key={verification.id} style={styles.verifyCard}>
      <View style={styles.verifyMemberLine}>
        <Text style={styles.verifyName}>{verification.display_name || 'DateMate member'}</Text>
        <Text style={styles.verifyDate}>{formatDateTime(verification.submitted_at)}</Text>
      </View>
      <View style={styles.photoCompare}>
        <View style={styles.photoCompareCell}>
          <SignedImage
            path={verification.profile_photo_path}
            style={styles.compareImage}
            onError={(imageError) => onMediaError(imageError.message)}
          />
          <Text style={styles.compareLabel}>Profile Photo</Text>
        </View>
        <View style={styles.compareSeparator}><Ionicons name="arrow-forward" size={14} color={COLORS.muted} /></View>
        <View style={styles.photoCompareCell}>
          <SignedImage
            path={verification.selfie_path}
            bucket="verification-selfies"
            style={styles.compareImage}
            onError={(imageError) => onMediaError(imageError.message)}
          />
          <Text style={styles.compareLabel}>Live Selfie</Text>
        </View>
      </View>
      <View style={styles.verifyActions}>
        <Pressable disabled={Boolean(pendingAction)} onPress={() => onAction(verification, 'rejected')} style={[styles.actionButton, styles.rejectButton]}>
          <Ionicons name="close" size={15} color={COLORS.danger} />
          <Text style={[styles.actionText, styles.dangerText]}>Reject</Text>
        </Pressable>
        <Pressable disabled={Boolean(pendingAction)} onPress={() => onAction(verification, 'approved')} style={[styles.actionButton, styles.approveButton]}>
          <Ionicons name="checkmark" size={15} color="#FFF" />
          <Text style={styles.banText}>Approve</Text>
        </Pressable>
      </View>
    </View>)}
  </>;
}

function SignedAvatar({ path, name, onError }) {
  return <View style={styles.avatar}>
    <SignedImage path={path} style={styles.avatarImage} onError={onError} />
    {!path ? <Text style={styles.avatarInitial}>{(name || 'D').slice(0, 1).toUpperCase()}</Text> : null}
  </View>;
}

function SignedImage({ path, bucket = 'profile-photos', style, onError }) {
  const [signedImage, setSignedImage] = useState({ path: '', url: '' });
  const [failedPath, setFailedPath] = useState('');
  useEffect(() => {
    let active = true;
    if (!path || /^https?:\/\//i.test(path)) return () => { active = false; };
    getAdminImageUrl(path, bucket).then((signedUrl) => {
      if (active) setSignedImage({ path, url: signedUrl });
    }).catch((imageError) => {
      if (active) {
        setFailedPath(path);
        onError?.(imageError);
      }
    });
    return () => { active = false; };
  }, [bucket, onError, path]);
  const url = /^https?:\/\//i.test(path || '') ? path : signedImage.path === path ? signedImage.url : null;
  const failed = failedPath === path;
  return <View style={[styles.imageFrame, style]}>
    {url && !failed ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => {
      setFailedPath(path);
      onError?.(new Error('A private review image could not be displayed.'));
    }} /> : <View style={styles.imagePlaceholder}><Ionicons name="image-outline" size={23} color="#B5A7AE" /></View>}
  </View>;
}

function MemberNotesSheet({ member, notes, loading, note, setNote, saving, error, bottomInset, onSave, onClose }) {
  return <Modal visible={Boolean(member)} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.modalRoot}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close member notes" />
      <KeyboardAvoidingView style={styles.sheetKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { paddingBottom: Math.max(24, bottomInset + 16) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleGroup}>
              <Text style={styles.sheetTitle}>Moderator notes</Text>
              <Text style={styles.privateLabel}><Ionicons name="lock-closed" size={11} color={COLORS.muted} /> Private to moderators</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeButton} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={COLORS.navy} />
            </Pressable>
          </View>
          {member ? <Text style={styles.sheetMember}>{member.display_name || 'DateMate member'}</Text> : null}
          <ScrollView style={styles.notesList} keyboardShouldPersistTaps="handled">
            {loading ? <ActivityIndicator color={COLORS.accent} style={styles.notesLoading} />
              : notes.length ? notes.map((item) => <View key={item.id} style={styles.noteItem}>
                <Text style={styles.noteBody}>{item.note}</Text>
                <Text style={styles.noteTime}>{formatDateTime(item.created_at)}</Text>
              </View>)
                : <Text style={styles.noNotes}>No moderator notes yet.</Text>}
          </ScrollView>
          {error ? <Text style={styles.notesError}>{error}</Text> : null}
          <DateMateTextInput
            value={note}
            onChangeText={setNote}
            placeholder="Add a private note"
            placeholderTextColor="#A69BA1"
            multiline
            maxLength={2000}
            textAlignVertical="top"
            style={styles.noteInput}
          />
          <Pressable disabled={saving || !note.trim()} onPress={onSave} style={[styles.primaryButton, (!note.trim() || saving) && styles.buttonDisabled]}>
            {saving ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.primaryButtonText}>Save note</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  </Modal>;
}

function ConfirmSheet({ confirmation, pending, bottomInset, onCancel, onConfirm }) {
  if (!confirmation) return null;
  const message = confirmation.kind === 'verify-member'
    ? `Mark ${confirmation.member.display_name || 'this member'} as verified?`
    : confirmation.kind === 'suspend-member'
      ? `Suspend ${confirmation.member.display_name || 'this member'}? Their active matches will end.`
      : confirmation.kind === 'report'
        ? confirmation.action === 'ban'
          ? `Ban ${confirmation.report.reported_name || 'this member'} and resolve this report?`
          : 'Dismiss this report?'
        : confirmation.decision === 'approved'
          ? `Approve ${confirmation.verification.display_name || 'this member'}’s selfie verification?`
          : `Reject ${confirmation.verification.display_name || 'this member'}’s selfie verification?`;
  const destructive = confirmation.kind === 'suspend-member'
    || (confirmation.kind === 'report' && confirmation.action === 'ban')
    || (confirmation.kind === 'verification' && confirmation.decision === 'rejected');
  return <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
    <View style={styles.confirmRoot}>
      <Pressable style={styles.confirmScrim} onPress={onCancel} accessibilityLabel="Cancel action" />
      <View style={[styles.confirmCard, { paddingBottom: Math.max(24, bottomInset + 16) }]}>
        <View style={styles.sheetHandle} />
        <Text style={styles.confirmTitle}>Confirm action</Text>
        <Text style={styles.confirmMessage}>{message}</Text>
        <View style={styles.confirmActions}>
          <Pressable disabled={pending} onPress={onCancel} style={[styles.confirmButton, styles.cancelButton]}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable disabled={pending} onPress={onConfirm} style={[styles.confirmButton, destructive ? styles.destructiveButton : styles.primaryButton]}>
            {pending ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.primaryButtonText}>Confirm</Text>}
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

function StatusPill({ label, tone }) {
  return <View style={[styles.statusPill, styles[`status_${tone}`]]}>
    <Text style={[styles.statusText, styles[`statusText_${tone}`]]}>{label}</Text>
  </View>;
}

function EmptyState({ title }) {
  return <View style={styles.emptyState}>
    <View style={styles.emptyIcon}><Ionicons name="checkmark-done-outline" size={20} color={COLORS.success} /></View>
    <Text style={styles.emptyTitle}>{title}</Text>
  </View>;
}

function EmptyInline({ text }) {
  return <View style={styles.emptyInline}><Text style={styles.emptyInlineText}>{text}</Text></View>;
}

function LoadingState({ compact = false }) {
  return <View style={[styles.loadingState, compact && styles.loadingCompact]}><ActivityIndicator color={COLORS.accent} /></View>;
}

function MessageState({ title, message, action, onAction }) {
  return <View style={styles.messageState}>
    <Ionicons name="cloud-offline-outline" size={22} color={COLORS.muted} />
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.messageText}>{message}</Text>
    {action ? <Pressable onPress={onAction} style={styles.retryButton}><Text style={styles.sectionLink}>{action}</Text></Pressable> : null}
  </View>;
}

function iconForActivity(type) {
  if (type === 'report') return 'flag-outline';
  if (type === 'verification') return 'scan-outline';
  return 'person-add-outline';
}

function priorityForReason(reason = '') {
  if (reason === 'underage') return 'Urgent';
  if (reason === 'harassment' || reason === 'inappropriate_content') return 'High';
  return 'Standard';
}

function priorityTone(reason = '') {
  if (reason === 'underage') return 'danger';
  if (reason === 'harassment' || reason === 'inappropriate_content') return 'warning';
  return 'neutral';
}

function formatReason(reason = '') {
  return reason.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently' : date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function formatRelativeTime(value) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return 'Recently';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const COLORS = {
  canvas: '#FAF6F6',
  surface: '#FFFFFF',
  navy: '#161B26',
  accent: '#FF2465',
  muted: '#7A6269',
  success: '#318064',
  danger: '#C8445E',
  line: 'rgba(31,18,22,0.07)',
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.canvas },
  shell: { flex: 1, backgroundColor: COLORS.canvas },
  header: { minHeight: 65, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 19, paddingVertical: 11, backgroundColor: COLORS.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  headerMain: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  markBadge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#FFE3EC' },
  headerTitle: { color: COLORS.navy, fontSize: 21, fontWeight: '700', fontFamily: 'PlusJakartaSans_700Bold' },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: '#ECF8F1', borderWidth: 1, borderColor: '#D5EDDF' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.success },
  liveText: { color: COLORS.success, fontSize: 10, fontWeight: '800' },
  logoutAction: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 8, borderRadius: 14, backgroundColor: '#FDEDEF' },
  logoutActionText: { color: COLORS.danger, fontSize: 11, fontWeight: '700' },
  logoutError: { color: COLORS.danger, paddingTop: 6, fontSize: 10, textAlign: 'center' },
  tabBar: { flexDirection: 'row', gap: 3, marginHorizontal: 18, marginTop: 12, marginBottom: 3, padding: 4, borderRadius: 16, backgroundColor: '#F0E9EA' },
  tab: { flex: 1, minHeight: 37, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, borderRadius: 12 },
  tabSelected: { backgroundColor: COLORS.navy },
  tabText: { color: COLORS.muted, fontSize: 9, fontWeight: '700' },
  tabTextSelected: { color: COLORS.surface },
  tabBadge: { minWidth: 17, height: 17, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: 'rgba(22,27,38,0.08)' },
  tabBadgeSelected: { backgroundColor: 'rgba(255,255,255,0.16)' },
  tabBadgeText: { color: COLORS.muted, fontSize: 8, fontWeight: '800' },
  tabBadgeTextSelected: { color: COLORS.surface },
  content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  metricCard: { ...CardSurface, width: '48.5%', minHeight: 113, justifyContent: 'space-between', padding: 13, borderRadius: 22 },
  metricIconRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metricIcon: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  metric_navy: { backgroundColor: '#E8ECF2' },
  metric_pink: { backgroundColor: '#FFE3EC' },
  metric_coral: { backgroundColor: '#FBE9E5' },
  metricValue: { color: COLORS.navy, fontSize: 25, lineHeight: 30, fontWeight: '800', marginTop: 9 },
  metricLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '700', marginTop: 1 },
  sectionHeading: { minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 },
  sectionTitle: { color: COLORS.navy, fontSize: 15, fontWeight: '800' },
  selectedChartValue: { color: COLORS.accent, fontSize: 12, fontWeight: '800' },
  surfaceCard: { ...CardSurface, paddingHorizontal: 13, paddingVertical: 5, borderRadius: 22 },
  chart: { height: 145, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', paddingTop: 10, paddingBottom: 3 },
  chartColumn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  barTrack: { height: 116, width: '55%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', maxWidth: 25, borderTopLeftRadius: 7, borderTopRightRadius: 7, backgroundColor: '#F8B7C9' },
  barSelected: { backgroundColor: COLORS.accent },
  chartLabel: { color: '#A69BA1', fontSize: 9, fontWeight: '600' },
  chartLabelSelected: { color: COLORS.navy, fontWeight: '800' },
  feedHeading: { marginTop: 2 },
  sectionLink: { color: COLORS.accent, fontSize: 10, fontWeight: '800' },
  activityRow: { minHeight: 57, flexDirection: 'row', alignItems: 'center', gap: 10 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  activityIcon: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  activity_report: { backgroundColor: '#FFE3EC' },
  activity_verification: { backgroundColor: '#E9EDF3' },
  activity_member: { backgroundColor: '#ECF8F1' },
  activityCopy: { flex: 1, gap: 3 },
  activitySummary: { color: '#302A32', fontSize: 10, fontWeight: '700' },
  activityTime: { color: '#A69BA1', fontSize: 9 },
  emptyInline: { minHeight: 60, justifyContent: 'center' },
  emptyInlineText: { color: COLORS.muted, fontSize: 11, textAlign: 'center' },
  moreActivity: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 2, paddingVertical: 4 },
  dataNotice: { color: COLORS.muted, fontSize: 10 },
  searchBox: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: '#EEE5E8' },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 9, color: COLORS.navy, fontSize: 11 },
  filters: { gap: 7, paddingVertical: 2, paddingRight: 8 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: '#E9DFE2', backgroundColor: 'rgba(255,255,255,0.72)' },
  filterChipSelected: { borderColor: COLORS.navy, backgroundColor: COLORS.navy },
  filterText: { color: COLORS.muted, fontSize: 9, fontWeight: '700' },
  filterTextSelected: { color: COLORS.surface },
  memberCard: { ...CardSurface, padding: 12, borderRadius: 22 },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  memberInfo: { flex: 1, minWidth: 0, gap: 3 },
  memberName: { color: COLORS.navy, fontSize: 11, fontWeight: '800' },
  memberHandle: { color: COLORS.muted, fontSize: 9 },
  avatar: { width: 40, height: 40, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#F5E9EC' },
  avatarImage: { ...StyleSheet.absoluteFillObject },
  avatarInitial: { color: COLORS.navy, fontSize: 14, fontWeight: '800' },
  memberMeta: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 9, paddingBottom: 8, marginTop: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.line },
  memberMetaText: { color: '#8E8188', fontSize: 9 },
  memberActions: { flexDirection: 'row', gap: 6 },
  actionButton: { minHeight: 33, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6, borderRadius: 11 },
  actionVerify: { backgroundColor: '#FFF0F4' },
  actionMuted: { backgroundColor: '#F6F2F3' },
  actionInspect: { backgroundColor: '#EEF0F4' },
  actionText: { color: COLORS.navy, fontSize: 9, fontWeight: '800' },
  accentText: { color: COLORS.accent },
  successText: { color: COLORS.success },
  dangerText: { color: COLORS.danger },
  statusPill: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 99 },
  status_success: { backgroundColor: '#EAF6EF' },
  status_warning: { backgroundColor: '#FFF3E7' },
  status_danger: { backgroundColor: '#FDE9EC' },
  status_neutral: { backgroundColor: '#F1ECEE' },
  statusText: { fontSize: 8, fontWeight: '800' },
  statusText_success: { color: COLORS.success },
  statusText_warning: { color: '#A76C22' },
  statusText_danger: { color: COLORS.danger },
  statusText_neutral: { color: COLORS.muted },
  reportCard: { ...CardSurface, padding: 13, borderRadius: 22 },
  reportHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  reportReasonWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportReason: { color: COLORS.navy, fontSize: 11, fontWeight: '800' },
  reportTarget: { color: '#302A32', fontSize: 10, fontWeight: '700', marginTop: 11 },
  reportReporter: { color: COLORS.muted, fontSize: 9, marginTop: 4 },
  reportDetails: { color: '#574B51', fontSize: 10, lineHeight: 15, marginTop: 9 },
  reportQuote: { padding: 9, borderRadius: 11, backgroundColor: '#F8F4F5', marginTop: 9 },
  quoteText: { color: '#64565D', fontSize: 9, lineHeight: 14 },
  reportImageWrap: { marginTop: 8, overflow: 'hidden', borderRadius: 12 },
  reportImage: { height: 160, width: '100%' },
  reportActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  notesError: { color: COLORS.danger, fontSize: 9, lineHeight: 14, marginBottom: 7 },
  banButton: { backgroundColor: COLORS.accent },
  banText: { color: COLORS.surface, fontSize: 9, fontWeight: '800' },
  verifyCard: { ...CardSurface, padding: 12, borderRadius: 22 },
  verifyMemberLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7, marginBottom: 10 },
  verifyName: { flex: 1, color: COLORS.navy, fontSize: 11, fontWeight: '800' },
  verifyDate: { color: COLORS.muted, fontSize: 8 },
  photoCompare: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  photoCompareCell: { flex: 1, alignItems: 'center', gap: 6 },
  compareImage: { width: '100%', height: 142, borderRadius: 13, backgroundColor: '#F3ECEE' },
  compareSeparator: { width: 20, alignItems: 'center' },
  compareLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '700' },
  verifyActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  rejectButton: { backgroundColor: '#FDEDEF' },
  approveButton: { backgroundColor: COLORS.accent },
  imageFrame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3ECEE' },
  imagePlaceholder: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  mediaError: { color: COLORS.danger, fontSize: 10, lineHeight: 15 },
  emptyState: { minHeight: 170, alignItems: 'center', justifyContent: 'center', padding: 20, borderRadius: 18, backgroundColor: COLORS.surface },
  emptyIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#EAF6EF', marginBottom: 10 },
  emptyTitle: { color: COLORS.navy, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  loadingState: { minHeight: 260, alignItems: 'center', justifyContent: 'center' },
  loadingCompact: { minHeight: 130 },
  messageState: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20, borderRadius: 18, backgroundColor: COLORS.surface },
  messageText: { color: COLORS.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' },
  retryButton: { paddingHorizontal: 16, paddingVertical: 9 },
  modalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.34)' },
  scrim: { ...StyleSheet.absoluteFillObject },
  sheetKeyboard: { justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', paddingHorizontal: 18, paddingTop: 9, paddingBottom: 24, borderTopLeftRadius: 27, borderTopRightRadius: 27, backgroundColor: COLORS.surface },
  sheetHandle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 3, backgroundColor: '#E1D8DB', marginBottom: 13 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitleGroup: { gap: 5 },
  sheetTitle: { color: COLORS.navy, fontSize: 18, fontWeight: '700', fontFamily: 'PlayfairDisplay_700Bold' },
  privateLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '600' },
  closeButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#F5F1F2' },
  sheetMember: { color: COLORS.muted, fontSize: 10, fontWeight: '700', marginTop: 11 },
  notesList: { maxHeight: 220, marginTop: 10 },
  notesLoading: { marginVertical: 24 },
  noteItem: { padding: 10, marginBottom: 7, borderRadius: 12, backgroundColor: '#F8F4F5' },
  noteBody: { color: '#43383E', fontSize: 10, lineHeight: 15 },
  noteTime: { color: '#968A91', fontSize: 8, marginTop: 5 },
  noNotes: { color: COLORS.muted, fontSize: 10, textAlign: 'center', paddingVertical: 20 },
  noteInput: { minHeight: 76, maxHeight: 130, padding: 11, borderRadius: 13, borderWidth: 1, borderColor: '#E9E0E3', backgroundColor: '#FBF9FA', color: COLORS.navy, fontSize: 10 },
  primaryButton: { minHeight: 42, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: COLORS.accent },
  buttonDisabled: { opacity: 0.55 },
  primaryButtonText: { color: COLORS.surface, fontSize: 10, fontWeight: '800' },
  confirmRoot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  confirmScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(22,27,38,0.5)' },
  confirmCard: { width: '100%', maxWidth: 420, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: COLORS.surface },
  confirmTitle: { color: COLORS.navy, fontSize: 16, fontWeight: '800' },
  confirmMessage: { color: COLORS.muted, fontSize: 11, lineHeight: 17, marginTop: 7 },
  confirmActions: { flexDirection: 'row', gap: 8, marginTop: 17 },
  confirmButton: { minHeight: 40, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  cancelButton: { backgroundColor: '#F3EEF0' },
  cancelText: { color: COLORS.muted, fontSize: 10, fontWeight: '800' },
  destructiveButton: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: COLORS.danger },
});

