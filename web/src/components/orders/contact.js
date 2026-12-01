// Contact links for a Pakistani mobile number (F33):
//   "03001234567" or "+923001234567" -> https://wa.me/923001234567 (WhatsApp click-to-chat)
//   and tel:+923001234567 for the phone's dialler.
const international = (phone) => {
  const digits = String(phone).replace(/\D/g, '');
  return digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
};

export const waLink = (phone) => `https://wa.me/${international(phone)}`;
export const telLink = (phone) => `tel:+${international(phone)}`;
