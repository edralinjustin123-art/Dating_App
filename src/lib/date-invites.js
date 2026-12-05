const DATE_MESSAGE_PREFIX = 'DATEMATE_DATE_INVITE:';

export const DATE_IDEAS = [
  {
    title: 'Coffee & a stroll',
    description: 'A relaxed first hello in a public place.',
    suggestedTime: 'This weekend',
    icon: 'cafe-outline',
  },
  {
    title: 'Try a new spot',
    description: 'Pick a casual cafe or neighborhood restaurant together.',
    suggestedTime: 'Choose a day together',
    icon: 'restaurant-outline',
  },
  {
    title: 'Sunset walk',
    description: 'Meet somewhere busy and enjoy an easy walk.',
    suggestedTime: 'Early evening',
    icon: 'sunny-outline',
  },
];

export function serializeDateMessage(message) {
  return `${DATE_MESSAGE_PREFIX}${JSON.stringify(message)}`;
}

export function parseDateMessage(text) {
  if (typeof text !== 'string' || !text.startsWith(DATE_MESSAGE_PREFIX)) return null;
  try {
    const message = JSON.parse(text.slice(DATE_MESSAGE_PREFIX.length));
    return message && typeof message === 'object' && !Array.isArray(message) ? message : null;
  } catch {
    return null;
  }
}

export function dateMessagePreview(text) {
  const message = parseDateMessage(text);
  if (message?.type === 'date_invite') return `Date idea: ${message.title}`;
  if (message?.type === 'date_invite_response') {
    return message.status === 'accepted' ? 'Accepted the date idea' : 'Suggested a different time';
  }
  return text;
}
