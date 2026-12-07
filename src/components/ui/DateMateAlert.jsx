import { useSyncExternalStore } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateMatePressable } from './DateMatePressable';
import { DateMateText as Text } from './DateMateText';

let activeAlert = null;
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return activeAlert;
}

function setActiveAlert(nextAlert) {
  activeAlert = nextAlert;
  listeners.forEach((listener) => listener());
}

function alert(title, message, buttons) {
  setActiveAlert({
    title: title || '',
    message: message || '',
    buttons: buttons?.length ? buttons : [{ text: 'OK' }],
  });
}

export const DateMateAlert = Object.freeze({ alert });

export function DateMateAlertHost() {
  const alertState = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const insets = useSafeAreaInsets();

  if (!alertState) return null;

  const dismiss = (button) => {
    setActiveAlert(null);
    button?.onPress?.();
  };

  return <Modal
    visible
    transparent
    animationType="slide"
    onRequestClose={() => dismiss()}
  >
    <View style={styles.backdrop}>
      <DateMatePressable
        style={StyleSheet.absoluteFillObject}
        onPress={() => dismiss()}
        accessibilityLabel="Dismiss message"
      />
      <View style={[styles.sheet, { paddingBottom: Math.max(24, insets.bottom + 16) }]}>
        <View style={styles.handle} />
        <ScrollView bounces={false} style={styles.content}>
          <Text style={styles.title}>{alertState?.title}</Text>
          {alertState?.message ? <Text style={styles.message}>{alertState.message}</Text> : null}
          <View style={styles.actions}>
            {alertState?.buttons.map((button, index) => {
              const destructive = button.style === 'destructive';
              const cancel = button.style === 'cancel';
              return <DateMatePressable
                key={`${button.text || 'action'}-${index}`}
                onPress={() => dismiss(button)}
                accessibilityRole="button"
                style={[
                  styles.button,
                  destructive && styles.destructiveButton,
                  cancel && styles.cancelButton,
                ]}
              >
                <Text style={[styles.buttonText, destructive && styles.destructiveText, cancel && styles.cancelText]}>
                  {button.text || 'OK'}
                </Text>
              </DateMatePressable>;
            })}
          </View>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22,27,38,0.48)' },
  sheet: { maxHeight: '82%', paddingHorizontal: 22, paddingTop: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#FFFFFF' },
  handle: { width: 38, height: 4, borderRadius: 99, alignSelf: 'center', backgroundColor: '#E8DDE1', marginBottom: 18 },
  content: { flexShrink: 1 },
  title: { color: '#161B26', fontSize: 22, lineHeight: 28, fontWeight: '700', fontFamily: 'PlayfairDisplay_700Bold' },
  message: { color: '#7A6269', fontSize: 14, lineHeight: 21, marginTop: 7 },
  actions: { gap: 9, marginTop: 20 },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#FF2465', paddingHorizontal: 18 },
  destructiveButton: { backgroundColor: '#B31242' },
  cancelButton: { backgroundColor: '#FAF6F6' },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  destructiveText: { color: '#FFFFFF' },
  cancelText: { color: '#7A6269' },
});
