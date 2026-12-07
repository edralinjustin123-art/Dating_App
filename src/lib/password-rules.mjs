export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function getPasswordRequirements(password = '') {
  return [
    { key: 'length', label: '8+ characters', met: password.length >= 8 },
    { key: 'uppercase', label: '1 uppercase letter', met: /[A-Z]/.test(password) },
    { key: 'number', label: '1 number', met: /\d/.test(password) },
  ];
}
