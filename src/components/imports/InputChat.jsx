
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { DateMateText as Text, DateMateTextInput as TextInput } from '../ui/DateMateText';

export function InputChat({
  value,
  onChangeText,
  onSend,
}) {
  const text = value ?? '';

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        placeholder="Message..."
        placeholderTextColor="#999999"
        value={text}
        onChangeText={onChangeText}
        multiline
        maxLength={1000}
      />

      <TouchableOpacity
        style={[
          styles.sendButton,
          !text.trim() && styles.disabledButton,
        ]}
        onPress={onSend}
        disabled={!text.trim()}
        activeOpacity={0.85}
      >
        <Text style={styles.sendIcon}>➤</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    gap: 10,
  },

  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    backgroundColor: '#F5F5F7',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    fontSize: 15,
    color: '#222222',
  },

  sendButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E85D75',
    alignItems: 'center',
    justifyContent: 'center',
  },

  disabledButton: {
    backgroundColor: '#E8B9C2',
  },

  sendIcon: {
    fontSize: 22,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
});
