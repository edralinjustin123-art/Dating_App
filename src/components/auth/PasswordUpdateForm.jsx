import { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateMatePressable as Pressable } from '../ui/DateMatePressable';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../ui/DateMateText';
import { signIn, updatePassword } from '../../services/auth';
import { getPasswordRequirements, isValidEmail } from '../../lib/password-rules.mjs';

const CREDENTIAL_ERROR = 'Incorrect email or current password';

export default function PasswordUpdateForm({
  initialEmail = '',
  emailLocked = false,
  title,
  description,
  recoveryMode = false,
  recoveryEmail = '',
  onPasswordUpdated,
}) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState(initialEmail);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [confirmationError, setConfirmationError] = useState('');

  const clearCredentialErrors = () => {
    setFieldErrors((current) => ({ ...current, email: '', currentPassword: '' }));
    if (formError === CREDENTIAL_ERROR) setFormError('');
  };

  const clearValidationError = () => {
    setFormError((current) => current === 'Check the highlighted fields before continuing.' ? '' : current);
  };

  const submit = async () => {
    if (busy) return;
    setFormError('');
    const errors = {};
    if (!recoveryMode && !isValidEmail(email)) errors.email = 'Enter a valid email address.';
    if (!recoveryMode && !currentPassword) errors.currentPassword = 'Enter your current password.';
    if (getPasswordRequirements(newPassword).some((item) => !item.met)) {
      errors.newPassword = 'Use at least 8 characters, one uppercase letter, and one number.';
    }
    if (!confirmPassword) errors.confirmPassword = 'Confirm your new password.';
    else if (confirmPassword !== newPassword) errors.confirmPassword = 'Passwords do not match.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setFormError('Check the highlighted fields before continuing.');
      return;
    }

    setBusy(true);
    try {
      if (!recoveryMode) {
        let verified;
        try {
          verified = await signIn(email.trim(), currentPassword);
        } catch (requestError) {
          if (isCredentialError(requestError)) {
            setFormError(CREDENTIAL_ERROR);
            setFieldErrors({ email: CREDENTIAL_ERROR, currentPassword: CREDENTIAL_ERROR });
          } else {
            setFormError(requestError.message || 'We could not verify your account. Check your connection and try again.');
          }
          return;
        }

        if (!verified?.session) {
          setFormError('We could not verify your account. Please try again.');
          return;
        }
        if (newPassword === currentPassword) {
          setFieldErrors({ newPassword: 'Choose a password different from your current password.' });
          setFormError('Your new password must be different from your current password.');
          return;
        }
      }

      try {
        await updatePassword(newPassword);
      } catch (requestError) {
        setFormError(requestError.message || 'Your password could not be updated. Try again.');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      setConfirmationError('');
      setConfirmationOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const closeConfirmation = async () => {
    if (busy) return;
    if (!onPasswordUpdated) {
      setConfirmationOpen(false);
      return;
    }

    setBusy(true);
    setConfirmationError('');
    try {
      await onPasswordUpdated();
      setConfirmationOpen(false);
    } catch (requestError) {
      setConfirmationError(requestError.message || 'We could not return to sign in. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return <>
    <View style={recoveryMode ? styles.recoveryContent : styles.card}>
      {recoveryMode && recoveryEmail ? <View style={styles.verifiedEmailPill}>
        <View style={styles.verifiedDot} />
        <Text style={styles.verifiedEmailText}>{recoveryEmail}</Text>
      </View> : null}
      <Text style={[styles.title, recoveryMode && styles.recoveryTitle]}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}

      {formError ? <View accessibilityRole="alert" style={styles.errorBanner}>
        <Ionicons name="alert-circle-outline" size={18} color="#B31242" />
        <Text style={styles.errorBannerText}>{formError}</Text>
      </View> : null}

      <View style={recoveryMode ? styles.recoveryFieldsCard : undefined}>
      {!recoveryMode && <View style={styles.field}>
        <Text style={styles.label}>Email</Text>
        <View style={[styles.inputWrap, fieldErrors.email && styles.inputInvalid]}>
          <TextInput
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              clearCredentialErrors();
              if (fieldErrors.email !== CREDENTIAL_ERROR) setFieldErrors((current) => ({ ...current, email: '' }));
            }}
            editable={!emailLocked}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            placeholder="you@example.com"
            placeholderTextColor="#A899A0"
            style={styles.input}
          />
          {emailLocked ? <Ionicons name="lock-closed-outline" size={17} color="#8C747B" /> : null}
        </View>
        {fieldErrors.email ? <Text style={styles.fieldError}>{fieldErrors.email}</Text> : null}
      </View>}

      {!recoveryMode && <PasswordField
        label="Current Password"
        value={currentPassword}
        onChangeText={(value) => {
          setCurrentPassword(value);
          clearCredentialErrors();
          if (fieldErrors.currentPassword !== CREDENTIAL_ERROR) setFieldErrors((current) => ({ ...current, currentPassword: '' }));
        }}
        placeholder="Enter current password"
        autoComplete="current-password"
        textContentType="password"
        visible={visible.current}
        onToggle={() => setVisible((current) => ({ ...current, current: !current.current }))}
        error={fieldErrors.currentPassword}
      />}

      <PasswordField
        label="New Password"
        value={newPassword}
        onChangeText={(value) => {
          setNewPassword(value);
          setFieldErrors((current) => ({ ...current, newPassword: '' }));
          clearValidationError();
          if (formError === 'Your new password must be different from your current password.') setFormError('');
        }}
        placeholder="Create a new password"
        autoComplete="new-password"
        textContentType="newPassword"
        visible={visible.next}
        onToggle={() => setVisible((current) => ({ ...current, next: !current.next }))}
        error={fieldErrors.newPassword}
      />

      <PasswordField
        label="Confirm New Password"
        value={confirmPassword}
        onChangeText={(value) => {
          setConfirmPassword(value);
          setFieldErrors((current) => ({ ...current, confirmPassword: '' }));
          clearValidationError();
        }}
        placeholder="Enter new password again"
        autoComplete="new-password"
        textContentType="newPassword"
        visible={visible.confirm}
        onToggle={() => setVisible((current) => ({ ...current, confirm: !current.confirm }))}
        error={fieldErrors.confirmPassword}
      />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={submit}
        style={[styles.submitButton, recoveryMode && styles.recoverySubmitButton]}
      >
        {busy
          ? <ActivityIndicator color="#FFFFFF" />
          : <Text style={styles.submitText}>{recoveryMode ? 'Reset Password' : 'Update Password'}</Text>}
      </Pressable>
    </View>

    {confirmationOpen && <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={closeConfirmation}
    >
      <View style={styles.confirmationBackdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={closeConfirmation} accessibilityLabel="Dismiss password update confirmation" />
        <View style={[styles.confirmationSheet, { paddingBottom: Math.max(26, insets.bottom + 16) }]}>
          <View style={styles.handle} />
          <View style={styles.successIcon}><Ionicons name="checkmark" size={25} color="#FFFFFF" /></View>
          <Text style={styles.confirmationTitle}>Password updated!</Text>
          <Text style={styles.confirmationText}>
            {recoveryMode && recoveryEmail
              ? `Your password has been updated for ${recoveryEmail}. You can now sign in with your new password.`
              : recoveryMode
                ? 'Your password has been updated successfully. You can now sign in with your new password.'
                : 'Your password has been updated successfully.'}
          </Text>
          {confirmationError ? <Text accessibilityRole="alert" style={styles.confirmationError}>{confirmationError}</Text> : null}
          <Pressable accessibilityRole="button" onPress={closeConfirmation} style={styles.doneButton}>
            <Text style={styles.doneText}>{recoveryMode ? 'Back to Sign In' : 'Done'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>}
  </>;
}

function PasswordField({ label, value, onChangeText, placeholder, autoComplete, textContentType, visible, onToggle, error }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <View style={[styles.inputWrap, error && styles.inputInvalid]}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={!visible}
        autoComplete={autoComplete}
        textContentType={textContentType}
        placeholder={placeholder}
        placeholderTextColor="#A899A0"
        style={styles.input}
      />
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityLabel={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} style={styles.eyeButton}>
        <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={19} color="#806B73" />
      </Pressable>
    </View>
    {error ? <Text style={styles.fieldError}>{error}</Text> : null}
  </View>;
}

function isCredentialError(error) {
  return error?.code === 'invalid_credentials'
    || error?.code === 'user_not_found'
    || /invalid login credentials|invalid credentials/i.test(error?.message || '');
}

const styles = StyleSheet.create({
  card: { padding: 20, borderRadius: 26, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.07)', shadowColor: '#1F1216', shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 2 },
  recoveryContent: { width: '100%' },
  verifiedEmailPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 10, borderRadius: 99, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.07)' },
  verifiedDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#35B887' },
  verifiedEmailText: { color: '#1F1216', fontSize: 11, fontFamily: 'PlusJakartaSans_600SemiBold' },
  title: { color: '#1F1216', fontSize: 25, lineHeight: 32, fontFamily: 'PlayfairDisplay_700Bold', marginBottom: 5 },
  recoveryTitle: { fontSize: 28, lineHeight: 34, marginBottom: 4 },
  description: { color: '#7A6269', fontSize: 13, lineHeight: 19, fontFamily: 'PlusJakartaSans_400Regular', marginBottom: 17 },
  errorBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, marginBottom: 14, borderRadius: 14, backgroundColor: '#FFF0F2', borderWidth: 1, borderColor: '#F3CDD7' },
  errorBannerText: { flex: 1, color: '#9F2946', fontSize: 12, lineHeight: 18, fontFamily: 'PlusJakartaSans_600SemiBold' },
  recoveryFieldsCard: { padding: 16, marginTop: 16, borderRadius: 24, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(31,18,22,0.06)', shadowColor: '#1F1216', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.045, shadowRadius: 14, elevation: 2 },
  field: { marginBottom: 13 },
  label: { color: '#3A262C', fontSize: 12, fontFamily: 'PlusJakartaSans_700Bold', marginBottom: 6 },
  inputWrap: { minHeight: 50, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, borderRadius: 16, backgroundColor: '#FAF6F6', borderWidth: 1, borderColor: '#F0E7EA' },
  inputInvalid: { borderColor: '#D94C68' },
  input: { flex: 1, minHeight: 48, paddingVertical: 0, color: '#1F1216', fontSize: 13, fontFamily: 'PlusJakartaSans_400Regular' },
  eyeButton: { width: 34, height: 42, alignItems: 'center', justifyContent: 'center', marginRight: -5 },
  fieldError: { color: '#B31242', fontSize: 11, lineHeight: 16, fontFamily: 'PlusJakartaSans_500Medium', marginTop: 5 },
  submitButton: { minHeight: 51, alignItems: 'center', justifyContent: 'center', marginTop: 4, borderRadius: 999, backgroundColor: '#FF2465' },
  recoverySubmitButton: { marginTop: 16 },
  submitText: { color: '#FFFFFF', fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold' },
  confirmationBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.46)' },
  confirmationSheet: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 13, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: '#FFFFFF' },
  handle: { width: 38, height: 4, borderRadius: 99, backgroundColor: '#E8DDE1', marginBottom: 20 },
  successIcon: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: '#FF2465', marginBottom: 12 },
  confirmationTitle: { color: '#1F1216', fontSize: 23, fontFamily: 'PlayfairDisplay_700Bold', textAlign: 'center' },
  confirmationText: { color: '#7A6269', fontSize: 13, lineHeight: 19, fontFamily: 'PlusJakartaSans_400Regular', textAlign: 'center', marginTop: 6, marginBottom: 18 },
  confirmationError: { color: '#B31242', fontSize: 12, lineHeight: 18, fontFamily: 'PlusJakartaSans_600SemiBold', textAlign: 'center', marginBottom: 12 },
  doneButton: { width: '100%', minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: '#FF2465' },
  doneText: { color: '#FFFFFF', fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold' },
});
